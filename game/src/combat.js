// combat.js — the forecast every attack shows before it lands, and the
// resolution that follows it: cover, high ground, flanks, marks, counters,
// shoves into the marsh and the reasons a shot missed.

import { terrainAt, terrainChar, unitAt, adjacentUnits, isWalkable } from './map.js';
import { applyDamage, displayName } from './units.js';
import { canAttackFrom } from './pathfinding.js';
import { clamp, manhattan } from './random.js';

// Why the numbers are what they are, as short readable lines for the panel.
export function forecastAttack(board, units, attacker, defender, fromX, fromY) {
  const fx = fromX === undefined ? attacker.x : fromX;
  const fy = fromY === undefined ? attacker.y : fromY;
  const dist = manhattan(fx, fy, defender.x, defender.y);
  const reasons = [];
  let hit = attacker.acc - defender.eva;
  let damage = attacker.atk - defender.def;
  let crit = attacker.crit;

  const defenderTerrain = terrainAt(board, defender.x, defender.y);
  if (defenderTerrain.cover > 0 && dist > 1) {
    hit -= defenderTerrain.cover;
    reasons.push(defenderTerrain.name + ' cover: -' + defenderTerrain.cover + ' hit');
  }
  if (terrainChar(board, fx, fy) === 'H' && terrainChar(board, defender.x, defender.y) !== 'H') {
    hit += 10;
    damage += 2;
    reasons.push('High ground: +10 hit, +2 damage');
  }
  if (terrainChar(board, defender.x, defender.y) === 'H' && terrainChar(board, fx, fy) !== 'H') {
    hit -= 10;
    reasons.push('Target holds high ground: -10 hit');
  }
  if (terrainChar(board, defender.x, defender.y) === 'W') {
    hit += 5;
    reasons.push('Target mired in marsh: +5 hit');
  }
  // Flank: another attacker-side unit already touches the defender.
  const flankers = adjacentUnits(units, defender).filter(
    (u) => u.team === attacker.team && u.id !== attacker.id,
  );
  const flanking = dist === 1 && flankers.length > 0;
  if (flanking) {
    hit += 15;
    damage += 3;
    reasons.push('Flanked by ' + flankers[0].name + ': +15 hit, +3 damage');
  }
  if (defender.marked > 0) {
    hit += 20;
    damage += 3;
    reasons.push('Hunter Mark: +20 hit, +3 damage');
  }
  if (attacker.shadowCrit) {
    crit = 100;
    reasons.push('Shadowstep: this hit crits');
  }
  // The captain stiffens nearby raiders; the warden shields nearby heroes.
  const captainNear = units.some(
    (u) => u.alive && u.cls === 'captain' && u.team === attacker.team && u.id !== attacker.id &&
      manhattan(u.x, u.y, attacker.x, attacker.y) <= 2,
  );
  if (captainNear) {
    damage += 2;
    reasons.push('Captain aura: +2 damage');
  }
  const wardenNear = units.some(
    (u) => u.alive && u.cls === 'warden' && u.team === defender.team && u.id !== defender.id &&
      manhattan(u.x, u.y, defender.x, defender.y) === 1,
  );
  if (wardenNear) {
    damage -= 2;
    reasons.push('Warden guard: -2 damage');
  }
  if (attacker.cls === 'archer' && dist >= 4) {
    hit -= 10;
    reasons.push('Long shot: -10 hit');
  }
  hit = clamp(hit, 5, 100);
  damage = Math.max(1, damage);
  const critDamage = Math.max(damage + 1, Math.round(damage * 1.6));

  // Counterattack: defender still standing and attacker inside its reach.
  let counter = null;
  if (canAttackFrom(board, defender, defender.x, defender.y, { x: fx, y: fy })) {
    const counterHit = clamp(defender.acc - attacker.eva - (terrainAt(board, fx, fy).cover || 0), 5, 100);
    counter = {
      hit: counterHit,
      damage: Math.max(1, Math.round((defender.atk - attacker.def) * 0.7)),
    };
  }
  return {
    attacker, defender, dist, hit, damage, crit, critDamage,
    flanking, reasons, counter,
    lethal: damage >= defender.hp + defender.shield,
    expected: (hit / 100) * damage,
  };
}

// Roll one attack. Returns an event list the main loop animates and logs.
export function resolveAttack(board, units, attacker, defender, rng) {
  const forecast = forecastAttack(board, units, attacker, defender);
  const events = [];
  const roll = rng.int(1, 100);
  attacker.shadowCrit = false;
  if (roll > forecast.hit) {
    const why = forecast.reasons.find((r) => r.includes('cover') || r.includes('high ground')) ||
      defender.name + ' slipped aside';
    events.push({
      kind: 'miss', attacker, defender, roll, hit: forecast.hit,
      text: attacker.name + ' missed ' + defender.name + ' (' + roll + ' vs ' + forecast.hit + '): ' + why + '.',
    });
    return { forecast, events };
  }
  const crit = rng.chance(forecast.crit);
  const amount = crit ? forecast.critDamage : forecast.damage;
  const dealt = applyDamage(defender, amount);
  events.push({
    kind: crit ? 'crit' : 'hit', attacker, defender, amount: dealt, shown: amount,
    text: attacker.name + (crit ? ' crits ' : ' hits ') + defender.name + ' for ' + dealt +
      (forecast.flanking ? ' (flank)' : '') + '.',
  });
  if (!defender.alive) {
    events.push({ kind: 'death', unit: defender, text: displayName(defender) + ' is down.' });
    return { forecast, events };
  }
  // The warden shoves: one tile straight back, marsh and walls punish it.
  if (attacker.cls === 'warden') {
    const push = shoveTarget(board, units, attacker, defender);
    if (push) events.push(push);
  }
  if (forecast.counter && defender.alive) {
    const counterRoll = rng.int(1, 100);
    if (counterRoll <= forecast.counter.hit) {
      const counterDealt = applyDamage(attacker, forecast.counter.damage);
      events.push({
        kind: 'counter', attacker: defender, defender: attacker, amount: counterDealt,
        text: defender.name + ' counters ' + attacker.name + ' for ' + counterDealt + '.',
      });
      if (!attacker.alive) {
        events.push({ kind: 'death', unit: attacker, text: displayName(attacker) + ' is down.' });
      }
    } else {
      events.push({
        kind: 'miss', attacker: defender, defender: attacker, roll: counterRoll,
        hit: forecast.counter.hit,
        text: defender.name + ' counter missed (' + counterRoll + ' vs ' + forecast.counter.hit + ').',
      });
    }
  }
  return { forecast, events };
}

function shoveTarget(board, units, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x);
  const dy = Math.sign(defender.y - attacker.y);
  const nx = defender.x + dx;
  const ny = defender.y + dy;
  if (!isWalkable(board, nx, ny) || unitAt(units, nx, ny)) {
    const dealt = applyDamage(defender, 2);
    return {
      kind: 'hit', attacker, defender, amount: dealt, shown: 2,
      text: defender.name + ' is slammed into the ruin for ' + dealt + ' more.',
    };
  }
  defender.x = nx;
  defender.y = ny;
  if (terrainChar(board, nx, ny) === 'W') {
    const dealt = applyDamage(defender, 3);
    return {
      kind: 'shove', unit: defender, amount: dealt,
      text: defender.name + ' is shoved into the marsh for ' + dealt + ' more.',
    };
  }
  return { kind: 'shove', unit: defender, amount: 0, text: defender.name + ' is shoved back.' };
}

// Ember Nova: flat scorch over a patch, heroes caught in it are not spared.
export function resolveNova(board, units, caster, cx, cy) {
  const events = [];
  for (const unit of units) {
    if (!unit.alive) continue;
    if (Math.abs(unit.x - cx) > 1 || Math.abs(unit.y - cy) > 1) continue;
    if (unit.id === caster.id) continue;
    const dealt = applyDamage(unit, 7);
    if (unit.alive && unit.team !== caster.team) unit.burning = 2;
    events.push({
      kind: 'novaHit', attacker: caster, defender: unit, amount: dealt, shown: 7,
      text: 'Ember Nova scorches ' + unit.name + ' for ' + dealt +
        (unit.alive && unit.team !== caster.team ? ' and sets them burning.' : '.'),
    });
    if (!unit.alive) {
      events.push({ kind: 'death', unit, text: displayName(unit) + ' is down.' });
    }
  }
  if (!events.length) {
    events.push({ kind: 'info', text: 'Ember Nova scorches empty ground.' });
  }
  return events;
}

export function resolveBulwark(units, warden) {
  const events = [];
  const guarded = [warden].concat(
    adjacentUnits(units, warden).filter((u) => u.team === warden.team),
  );
  for (const unit of guarded) {
    unit.shield += 7;
    events.push({ kind: 'shield', unit, amount: 7, text: unit.name + ' gains a 7 point shield.' });
  }
  return events;
}
