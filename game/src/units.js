// units.js — building fighters from the class table and tracking their state:
// wounds, shields, marks, burning, cooldowns and whose activation is spent.

import { CLASSES, DIFFICULTIES } from './config.js';

let nextUnitId = 1;

export function makeUnit(def, team, difficultyKey) {
  const cls = CLASSES[def.cls];
  const diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.normal;
  const hpScale = team === 'foe' ? diff.enemyHp : 1;
  const atkBonus = team === 'foe' ? diff.enemyAtk : 0;
  const maxHp = Math.round(cls.hp * hpScale);
  return {
    id: nextUnitId++,
    cls: def.cls,
    name: def.name,
    team,
    x: def.x,
    y: def.y,
    drawX: def.x,
    drawY: def.y,
    maxHp,
    hp: maxHp,
    atk: cls.atk + atkBonus,
    def: cls.def,
    acc: cls.acc,
    eva: cls.eva,
    move: cls.move,
    range: cls.range.slice(),
    spd: cls.spd,
    crit: cls.crit,
    alive: true,
    acted: false,
    moved: false,
    actedAction: false,
    shield: 0,
    marked: 0,
    burning: 0,
    cooldown: 0,
    shadowCrit: false,
    facing: team === 'hero' ? 1 : -1,
    flash: 0,
    lunge: 0,
    lungeDx: 0,
    lungeDy: 0,
  };
}

export function makeSquads(mapDef, difficultyKey) {
  nextUnitId = 1;
  const heroes = mapDef.heroes.map((def) => makeUnit(def, 'hero', difficultyKey));
  const foes = mapDef.foes.map((def) => makeUnit(def, 'foe', difficultyKey));
  return heroes.concat(foes);
}

export function classOf(unit) {
  return CLASSES[unit.cls];
}

export function displayName(unit) {
  return unit.name + ' the ' + CLASSES[unit.cls].name;
}

export function shortName(unit) {
  return unit.name.split(' ').pop();
}

// Damage lands on shield first. Returns what actually got through.
export function applyDamage(unit, amount) {
  let left = amount;
  if (unit.shield > 0) {
    const soaked = Math.min(unit.shield, left);
    unit.shield -= soaked;
    left -= soaked;
  }
  unit.hp = Math.max(0, unit.hp - left);
  if (unit.hp <= 0) unit.alive = false;
  unit.flash = 1;
  return left;
}

export function healUnit(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}

// Start of a unit activation: burning ticks, cooldowns count down.
export function tickActivationStart(unit) {
  const events = [];
  if (unit.burning > 0 && unit.alive) {
    unit.burning -= 1;
    const dealt = applyDamage(unit, 3);
    events.push({ kind: 'burn', unit, amount: dealt });
  }
  if (unit.cooldown > 0) unit.cooldown -= 1;
  unit.moved = false;
  unit.actedAction = false;
  return events;
}

export function tickRoundEnd(units) {
  for (const unit of units) {
    if (unit.marked > 0) unit.marked -= 1;
  }
}

export function statusIcons(unit) {
  const icons = [];
  if (unit.shield > 0) icons.push({ glyph: 'S', label: 'Shield ' + unit.shield, color: '#7fd4ff' });
  if (unit.marked > 0) icons.push({ glyph: 'M', label: 'Marked', color: '#ffd94e' });
  if (unit.burning > 0) icons.push({ glyph: 'B', label: 'Burning', color: '#ff8a3d' });
  if (unit.shadowCrit) icons.push({ glyph: 'C', label: 'Crit ready', color: '#c99aff' });
  return icons;
}
