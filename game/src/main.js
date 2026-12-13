// main.js — Lanternfall Tactics: game state, the initiative queue, activation
// flow for heroes and raiders, animation timing and win or lose checks.
// Rendering lives in render.js, input in input.js, rules in combat.js.

import { ABILITIES, DIFFICULTIES, MAPS, VIEW } from './config.js';
import { makeRandom, manhattan } from './random.js';
import { makeBoard, terrainChar, unitAt, livingUnits } from './map.js';
import { makeSquads, classOf, displayName, healUnit, tickActivationStart, tickRoundEnd } from './units.js';
import { reachableTiles, pathTo, attackableFoes, canAttackFrom, tilesWithin } from './pathfinding.js';
import { forecastAttack, resolveAttack, resolveNova, resolveBulwark } from './combat.js';
import { planEnemyActivation, describeIntent } from './ai.js';
import { sound, unlockAudio, toggleMute, isMuted } from './audio.js';
import { drawGame } from './render.js';
import { attachInput } from './input.js';
import { stageShotScene } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const G = {
  screen: 'title',
  difficulty: 'normal',
  mapIndex: 0,
  board: null,
  units: [],
  rng: makeRandom(1),
  seed: 1,
  round: 1,
  queue: [],
  turnIndex: 0,
  activeId: null,
  mode: 'select',
  hover: null,
  cursor: { x: 1, y: 4 },
  reach: null,
  forecast: null,
  beaconCharges: 0,
  log: [],
  banner: null,
  floaters: [],
  particles: [],
  projectiles: [],
  anim: null,
  enemyTimer: 0,
  time: 0,
  showHelp: false,
  shotMode: params.get('shot') || null,
  stats: { damageDealt: 0, damageTaken: 0, heroesDown: 0, foesDown: 0 },
  result: null,
  buttons: [],
  muted: false,
};

export function activeUnit() {
  return G.units.find((u) => u.id === G.activeId) || null;
}

export function logLine(text, color) {
  G.log.unshift({ text, color: color || '#d8e6f5' });
  G.log = G.log.slice(0, 30);
}

export function showBanner(text, sub, color) {
  G.banner = { text, sub: sub || '', color: color || '#ffd94e', until: G.time + 1.6 };
}

function addFloater(unit, text, color, big) {
  G.floaters.push({
    x: unit.drawX, y: unit.drawY - 0.55, text, color,
    born: G.time, life: 1.25, big: !!big,
  });
}

function burst(unit, color, count) {
  for (let i = 0; i < (count || 14); i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 1.8;
    G.particles.push({
      x: unit.drawX, y: unit.drawY - 0.2,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
      born: G.time, life: 0.55 + Math.random() * 0.4, color,
      size: 2 + Math.random() * 3,
    });
  }
}

// ---------- battle setup ----------

export function startBattle(mapIndex, difficulty, seed) {
  G.mapIndex = mapIndex;
  G.difficulty = difficulty;
  G.seed = seed;
  G.rng = makeRandom(seed);
  const mapDef = MAPS[mapIndex];
  G.board = makeBoard(mapDef);
  G.units = makeSquads(mapDef, difficulty);
  G.round = 1;
  G.beaconCharges = 0;
  G.log = [];
  G.floaters = [];
  G.particles = [];
  G.projectiles = [];
  G.anim = null;
  G.result = null;
  G.stats = { damageDealt: 0, damageTaken: 0, heroesDown: 0, foesDown: 0 };
  G.screen = 'battle';
  G.showHelp = false;
  logLine(mapDef.name + ': ' + mapDef.subtitle + '.', '#ffd94e');
  logLine('Defeat every raider, or charge the lantern beacon 3 times.', '#9fd0ff');
  buildQueue();
  beginActivation();
}

function buildQueue() {
  const order = livingUnits(G.units).map((unit) => ({
    id: unit.id,
    initiative: unit.spd + G.rng.range(0, 4),
  }));
  order.sort((a, b) => b.initiative - a.initiative);
  G.queue = order.map((entry) => entry.id);
  G.turnIndex = 0;
  for (const unit of G.units) unit.acted = false;
}

function beginActivation() {
  if (checkBattleEnd()) return;
  let unit = null;
  while (G.turnIndex < G.queue.length) {
    const candidate = G.units.find((u) => u.id === G.queue[G.turnIndex]);
    if (candidate && candidate.alive) {
      unit = candidate;
      break;
    }
    G.turnIndex++;
  }
  if (!unit) {
    tickRoundEnd(G.units);
    G.round++;
    logLine('Round ' + G.round + ' begins. Initiative rolled again.', '#ffd94e');
    buildQueue();
    beginActivation();
    return;
  }
  G.activeId = unit.id;
  G.mode = 'select';
  G.forecast = null;
  G.cursor = { x: unit.x, y: unit.y };
  const events = tickActivationStart(unit);
  for (const event of events) {
    addFloater(unit, '-' + event.amount + ' burn', '#ff8a3d');
    logLine(unit.name + ' burns for ' + event.amount + '.', '#ff8a3d');
    if (unit.team === 'hero') G.stats.damageTaken += event.amount;
  }
  if (!unit.alive) {
    logLine(displayName(unit) + ' burns down before acting.', '#ff8a3d');
    finishActivation();
    return;
  }
  refreshReach();
  if (unit.team === 'hero') {
    showBanner(unit.name + ' acts', classOf(unit).name + ' — move, then strike. Space ends.', '#7fd4ff');
    sound.select();
    // Open with the juiciest strike already previewed: the weakest raider in
    // range, so the first thing a player sees is a real decision.
    const inRange = attackableFoes(G.board, G.units, unit);
    if (inRange.length) {
      inRange.sort((a, b) => a.hp - b.hp);
      G.cursor = { x: inRange[0].x, y: inRange[0].y };
      G.hover = { x: inRange[0].x, y: inRange[0].y };
      updateForecast();
    }
  } else {
    showBanner(unit.name + ' acts', classOf(unit).name + ' of the gloom raiders', '#ff8a7a');
    G.enemyTimer = G.shotMode ? 9999 : 0.85;
  }
}

function refreshReach() {
  const unit = activeUnit();
  G.reach = unit && !unit.moved ? reachableTiles(G.board, G.units, unit) : null;
}

function finishActivation() {
  const unit = activeUnit();
  if (unit) {
    unit.acted = true;
    if (unit.alive && unit.team === 'hero' && terrainChar(G.board, unit.x, unit.y) === 'B') {
      G.beaconCharges++;
      sound.beacon();
      burst(unit, '#ffd94e', 22);
      addFloater(unit, 'Lantern ' + G.beaconCharges + ' / 3', '#ffd94e', true);
      logLine(unit.name + ' charges the lantern beacon (' + G.beaconCharges + ' of 3).', '#ffd94e');
      // Standing in lantern light mends wounds, so holding the beacon is a
      // real alternative to chasing the last raider across the map.
      const mended = healUnit(unit, 3);
      if (mended > 0) {
        addFloater(unit, '+' + mended + ' lantern light', '#8dff9a');
        logLine('Lantern light mends ' + unit.name + ' for ' + mended + '.', '#8dff9a');
      }
    }
  }
  G.turnIndex++;
  G.forecast = null;
  G.mode = 'select';
  if (checkBattleEnd()) return;
  beginActivation();
}

function checkBattleEnd() {
  if (G.screen !== 'battle') return true;
  const heroes = livingUnits(G.units, 'hero');
  const foes = livingUnits(G.units, 'foe');
  if (foes.length === 0 || G.beaconCharges >= 3) {
    endBattle(true, foes.length === 0 ? 'Every raider is routed.' : 'The lantern blazes and the gloom breaks.');
    return true;
  }
  if (heroes.length === 0) {
    endBattle(false, 'The last lantern warden falls.');
    return true;
  }
  return false;
}

function endBattle(won, reason) {
  G.screen = 'over';
  const heroesStanding = livingUnits(G.units, 'hero').length;
  let grade = 'C';
  if (won && heroesStanding === 4 && G.round <= 6) grade = 'S';
  else if (won && heroesStanding >= 3) grade = 'A';
  else if (won && heroesStanding >= 2) grade = 'B';
  G.result = {
    won, reason, grade,
    rounds: G.round,
    heroesStanding,
    mapName: G.board.name,
    hasNext: won && G.mapIndex + 1 < MAPS.length,
  };
  if (won) sound.victory(); else sound.defeat();
  logLine(reason, won ? '#8dff9a' : '#ff8a7a');
}

// ---------- hero actions ----------

export function heroCanAct() {
  const unit = activeUnit();
  return G.screen === 'battle' && unit && unit.team === 'hero' && !G.anim && !G.showHelp;
}

export function tryMoveTo(x, y) {
  const unit = activeUnit();
  if (!heroCanAct() || unit.moved || !G.reach) return false;
  const tile = G.reach.tiles.find((t) => t.x === x && t.y === y);
  if (!tile || (x === unit.x && y === unit.y)) return false;
  const path = pathTo(G.reach, unit, x, y);
  if (!path) return false;
  startMoveAnimation(unit, path, () => {
    unit.moved = true;
    G.reach = null;
    G.cursor = { x: unit.x, y: unit.y };
    updateForecast();
    maybeAutoEnd();
  });
  return true;
}

function startMoveAnimation(unit, path, onDone) {
  G.anim = {
    kind: 'move', unit, path, step: 0, t: 0, stepTime: 0.13,
    from: { x: unit.x, y: unit.y },
    onDone,
  };
  const last = path[path.length - 1];
  unit.facing = last.x >= unit.x ? 1 : -1;
  unit.x = last.x;
  unit.y = last.y;
}

export function tryAttack(target) {
  const unit = activeUnit();
  if (!heroCanAct() || unit.actedAction) return false;
  if (!canAttackFrom(G.board, unit, unit.x, unit.y, target)) return false;
  performAttack(unit, target, () => {
    unit.actedAction = true;
    G.forecast = null;
    maybeAutoEnd();
  });
  return true;
}

function performAttack(attacker, defender, onDone) {
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  attacker.lunge = 1;
  attacker.lungeDx = Math.sign(defender.x - attacker.x);
  attacker.lungeDy = Math.sign(defender.y - attacker.y);
  sound.swing();
  const ranged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  const finish = () => {
    const { events } = resolveAttack(G.board, G.units, attacker, defender, G.rng);
    playCombatEvents(events);
    G.anim = { kind: 'pause', t: 0, duration: 0.55, onDone };
  };
  if (ranged) {
    G.projectiles.push({
      fromX: attacker.drawX, fromY: attacker.drawY - 0.25,
      toX: defender.drawX, toY: defender.drawY - 0.25,
      born: G.time, life: 0.34,
      color: attacker.cls === 'sage' || attacker.cls === 'hexer' ? '#ffb03d' : '#e8f4ff',
    });
    G.anim = { kind: 'pause', t: 0, duration: 0.36, onDone: finish };
  } else {
    G.anim = { kind: 'pause', t: 0, duration: 0.22, onDone: finish };
  }
}

function playCombatEvents(events) {
  for (const event of events) {
    if (event.text) logLine(event.text, eventColor(event));
    if (event.kind === 'hit' || event.kind === 'counter' || event.kind === 'novaHit') {
      addFloater(event.defender, '-' + event.amount, '#ff6b5e');
      burst(event.defender, '#ff8a7a', 12);
      sound.hit();
      tallyDamage(event);
    } else if (event.kind === 'crit') {
      addFloater(event.defender, 'CRIT -' + event.amount, '#ffd94e', true);
      burst(event.defender, '#ffd94e', 22);
      sound.crit();
      tallyDamage(event);
    } else if (event.kind === 'miss') {
      addFloater(event.defender, 'MISS', '#cfe6ff', true);
      sound.miss();
    } else if (event.kind === 'death') {
      burst(event.unit, event.unit.team === 'hero' ? '#7fd4ff' : '#ff8a7a', 26);
      addFloater(event.unit, 'DOWN', '#ffffff', true);
      sound.death();
      if (event.unit.team === 'hero') G.stats.heroesDown++;
      else G.stats.foesDown++;
    } else if (event.kind === 'shove') {
      if (event.amount) addFloater(event.unit, '-' + event.amount, '#9fe8c9');
      event.unit.drawX = event.unit.x;
      event.unit.drawY = event.unit.y;
    } else if (event.kind === 'shield') {
      addFloater(event.unit, '+' + event.amount + ' shield', '#7fd4ff');
      burst(event.unit, '#7fd4ff', 10);
    }
    if (event.defender) warnIfHeroFading(event.defender);
  }
}

// A hero dropping under a third of their health gets a clear warning in the
// log and over their head, so a death never feels like it came from nowhere.
function warnIfHeroFading(unit) {
  if (!unit || unit.team !== 'hero' || !unit.alive) return;
  if (unit.hp > unit.maxHp / 3) return;
  addFloater(unit, 'FADING ' + unit.hp + ' HP', '#ffb03d', true);
  logLine(unit.name + ' is fading at ' + unit.hp + ' HP. Shield, cover or the beacon, quickly.', '#ffb03d');
}

function tallyDamage(event) {
  if (event.attacker && event.attacker.team === 'hero') G.stats.damageDealt += event.amount;
  if (event.defender && event.defender.team === 'hero') G.stats.damageTaken += event.amount;
}

function eventColor(event) {
  if (event.kind === 'miss') return '#9fb8d8';
  if (event.kind === 'crit') return '#ffd94e';
  if (event.kind === 'death') return '#ffffff';
  return '#d8e6f5';
}

export function tryAbilityAt(x, y) {
  const unit = activeUnit();
  if (!heroCanAct() || unit.actedAction) return false;
  const abilityKey = classOf(unit).ability;
  if (!abilityKey || unit.cooldown > 0) return false;
  const ability = ABILITIES[abilityKey];
  const dist = manhattan(unit.x, unit.y, x, y);

  if (abilityKey === 'bulwark') {
    const events = resolveBulwark(G.units, unit);
    playCombatEvents(events);
    sound.shield();
    spendAbility(unit, ability);
    return true;
  }
  if (abilityKey === 'mark') {
    const target = unitAt(G.units, x, y);
    if (!target || target.team === unit.team) return false;
    if (dist < ability.range[0] || dist > ability.range[1]) return false;
    target.marked = 2;
    addFloater(target, 'MARKED', '#ffd94e', true);
    burst(target, '#ffd94e', 14);
    logLine(unit.name + ' marks ' + target.name + ': +20 hit and +3 damage against them.', '#ffd94e');
    sound.mark();
    spendAbility(unit, ability);
    return true;
  }
  if (abilityKey === 'nova') {
    if (dist < ability.range[0] || dist > ability.range[1]) return false;
    G.projectiles.push({
      fromX: unit.drawX, fromY: unit.drawY - 0.3, toX: x, toY: y,
      born: G.time, life: 0.36, color: '#ffb03d',
    });
    sound.nova();
    G.anim = {
      kind: 'pause', t: 0, duration: 0.4,
      onDone: () => {
        for (const tile of tilesWithin(G.board, x, y, 1)) {
          G.particles.push({
            x: tile.x, y: tile.y, vx: 0, vy: -1.4,
            born: G.time, life: 0.7, color: '#ffb03d', size: 7,
          });
        }
        playCombatEvents(resolveNova(G.board, G.units, unit, x, y));
        spendAbility(unit, ability);
      },
    };
    return true;
  }
  if (abilityKey === 'shadowstep') {
    if (dist < ability.range[0] || dist > ability.range[1]) return false;
    if (unitAt(G.units, x, y)) return false;
    burst(unit, '#c99aff', 18);
    unit.x = x;
    unit.y = y;
    unit.drawX = x;
    unit.drawY = y;
    unit.shadowCrit = true;
    unit.moved = true;
    G.reach = null;
    burst(unit, '#c99aff', 18);
    addFloater(unit, 'CRIT READY', '#c99aff', true);
    logLine(unit.name + ' shadowsteps. The next hit will crit.', '#c99aff');
    sound.shadow();
    // Shadowstep is movement, not the action: the scout may still strike.
    unit.cooldown = ability.cooldown;
    G.mode = 'select';
    updateForecast();
    return true;
  }
  return false;
}

function spendAbility(unit, ability) {
  unit.actedAction = true;
  unit.cooldown = ability.cooldown;
  G.mode = 'select';
  G.forecast = null;
  G.anim = { kind: 'pause', t: 0, duration: 0.45, onDone: () => maybeAutoEnd() };
}

export function endActivationNow() {
  if (!heroCanAct()) return;
  const unit = activeUnit();
  logLine(unit.name + ' ends their activation.', '#9fb8d8');
  finishActivation();
}

function maybeAutoEnd() {
  const unit = activeUnit();
  if (!unit || unit.team !== 'hero') return;
  if (checkBattleEnd()) return;
  const foesInReach = attackableFoes(G.board, G.units, unit).length > 0;
  if (unit.moved && unit.actedAction) {
    finishActivation();
  } else if (unit.actedAction && !unit.moved && G.reach && G.reach.tiles.length <= 1) {
    finishActivation();
  } else if (unit.actedAction && foesInReach === false && unit.moved) {
    finishActivation();
  }
  refreshReach();
  updateForecast();
}

// ---------- raider activations ----------

function runEnemyActivation() {
  const unit = activeUnit();
  if (!unit || unit.team !== 'foe') return;
  const plan = planEnemyActivation(G.board, G.units, unit, G.rng);
  logLine(describeIntent(unit, plan), '#ff8a7a');
  const afterMove = () => {
    if (plan.target && plan.target.alive && canAttackFrom(G.board, unit, unit.x, unit.y, plan.target)) {
      G.forecast = forecastAttack(G.board, G.units, unit, plan.target);
      G.anim = {
        kind: 'pause', t: 0, duration: 0.6,
        onDone: () => {
          performAttack(unit, plan.target, () => {
            G.forecast = null;
            finishActivation();
          });
        },
      };
    } else {
      G.anim = { kind: 'pause', t: 0, duration: 0.35, onDone: () => finishActivation() };
    }
  };
  if (plan.moveTo) {
    const reach = reachableTiles(G.board, G.units, unit);
    const path = pathTo(reach, unit, plan.moveTo.x, plan.moveTo.y);
    if (path && path.length > 1) {
      startMoveAnimation(unit, path, afterMove);
      return;
    }
  }
  afterMove();
}

// ---------- hover forecast ----------

export function updateForecast() {
  const unit = activeUnit();
  G.forecast = null;
  if (!unit || G.screen !== 'battle') return;
  const hoverTile = G.hover || G.cursor;
  if (!hoverTile) return;
  const target = unitAt(G.units, hoverTile.x, hoverTile.y);
  if (unit.team === 'hero' && target && target.team === 'foe' && !unit.actedAction) {
    if (canAttackFrom(G.board, unit, unit.x, unit.y, target)) {
      G.forecast = forecastAttack(G.board, G.units, unit, target);
      return;
    }
    // Preview from the hovered move tile is handled in input via cursor foe.
  }
  if (unit.team === 'foe' && G.forecast) return;
}

export function forecastFromTile(fromX, fromY, target) {
  const unit = activeUnit();
  if (!unit || !target) return null;
  if (!canAttackFrom(G.board, unit, fromX, fromY, target)) return null;
  return forecastAttack(G.board, G.units, unit, target, fromX, fromY);
}

// ---------- buttons and screens ----------

export function handleButton(id) {
  unlockAudio();
  const unit = activeUnit();
  if (id === 'sound') {
    G.muted = toggleMute();
    return;
  }
  if (id === 'help') {
    G.showHelp = !G.showHelp;
    return;
  }
  if (id.startsWith('diff:')) {
    G.difficulty = id.slice(5);
    sound.select();
    return;
  }
  if (id === 'start') {
    startBattle(0, G.difficulty, Number(params.get('seed')) || 7);
    return;
  }
  if (id === 'next') {
    startBattle(G.mapIndex + 1, G.difficulty, G.seed + 13);
    return;
  }
  if (id === 'restart') {
    startBattle(G.mapIndex, G.difficulty, G.seed);
    return;
  }
  if (id === 'title') {
    G.screen = 'title';
    return;
  }
  if (!heroCanAct() || !unit) return;
  if (id === 'attack') {
    G.mode = G.mode === 'attack' ? 'select' : 'attack';
    sound.select();
  } else if (id === 'ability') {
    const abilityKey = classOf(unit).ability;
    if (abilityKey && ABILITIES[abilityKey].target === 'self') {
      tryAbilityAt(unit.x, unit.y);
    } else {
      G.mode = G.mode === 'ability' ? 'select' : 'ability';
      sound.select();
    }
  } else if (id === 'wait' || id === 'end') {
    endActivationNow();
  }
}

export function cycleHeroTarget() {
  const unit = activeUnit();
  if (!unit) return;
  const foes = attackableFoes(G.board, G.units, unit);
  if (!foes.length) return;
  const current = G.cursor;
  let index = foes.findIndex((f) => f.x === current.x && f.y === current.y);
  index = (index + 1) % foes.length;
  G.cursor = { x: foes[index].x, y: foes[index].y };
  G.hover = { x: foes[index].x, y: foes[index].y };
  updateForecast();
}

// ---------- main loop ----------

let lastStamp = 0;
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000 || 0.016);
  lastStamp = stamp;
  if (!G.shotMode) {
    G.time += dt;
    stepAnimations(dt);
    if (G.screen === 'battle' && activeUnit() && activeUnit().team === 'foe' && !G.anim) {
      G.enemyTimer -= dt;
      if (G.enemyTimer <= 0) runEnemyActivation();
    }
  }
  drawGame(ctx, G);
  requestAnimationFrame(frame);
}

function stepAnimations(dt) {
  for (const unit of G.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 3);
    if (unit.lunge > 0) unit.lunge = Math.max(0, unit.lunge - dt * 4);
    if (!G.anim || G.anim.unit !== unit) {
      unit.drawX += (unit.x - unit.drawX) * Math.min(1, dt * 10);
      unit.drawY += (unit.y - unit.drawY) * Math.min(1, dt * 10);
    }
  }
  G.floaters = G.floaters.filter((f) => G.time - f.born < f.life);
  G.particles = G.particles.filter((p) => G.time - p.born < p.life);
  G.projectiles = G.projectiles.filter((p) => G.time - p.born < p.life);
  if (!G.anim) return;
  const anim = G.anim;
  anim.t += dt;
  if (anim.kind === 'move') {
    const unit = anim.unit;
    const total = (anim.path.length - 1) * anim.stepTime;
    const progress = Math.min(1, anim.t / Math.max(0.01, total));
    const along = progress * (anim.path.length - 1);
    const index = Math.min(anim.path.length - 2, Math.floor(along));
    const frac = along - index;
    const a = anim.path[Math.max(0, index)];
    const b = anim.path[Math.min(anim.path.length - 1, index + 1)];
    unit.drawX = a.x + (b.x - a.x) * frac;
    unit.drawY = a.y + (b.y - a.y) * frac;
    if (Math.floor(along) !== anim.step) {
      anim.step = Math.floor(along);
      sound.step();
    }
    if (progress >= 1) {
      unit.drawX = unit.x;
      unit.drawY = unit.y;
      G.anim = null;
      anim.onDone();
    }
  } else if (anim.kind === 'pause') {
    if (anim.t >= anim.duration) {
      G.anim = null;
      anim.onDone();
    }
  }
}

// ---------- boot ----------

canvas.width = VIEW.width;
canvas.height = VIEW.height;
G.seed = Number(params.get('seed')) || 7;
G.difficulty = DIFFICULTIES[params.get('diff')] ? params.get('diff') : 'normal';
attachInput(canvas, G, {
  tryMoveTo, tryAttack, tryAbilityAt, endActivationNow,
  handleButton, updateForecast, cycleHeroTarget, heroCanAct,
});
if (G.shotMode) {
  stageShotScene(G, G.shotMode, {
    startBattle, logLine, showBanner, forecastAttack,
  });
  G.time = 12.4;
  drawGame(ctx, G);
} else {
  // A living backdrop behind the title: the first map, mid skirmish.
  startBattle(0, G.difficulty, G.seed);
  G.screen = 'title';
}
requestAnimationFrame(frame);
