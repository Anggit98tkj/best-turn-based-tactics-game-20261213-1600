// ai.js — how the gloom raiders think. Each raider scores every tile it can
// reach against every hero it could strike from there, then picks the plan
// with the best expected damage, a kill bonus, cover and a taste for the
// wounded. Ranged raiders keep their distance; nobody stands in the marsh
// on purpose.

import { reachableTiles, canAttackFrom } from './pathfinding.js';
import { forecastAttack } from './combat.js';
import { terrainAt, terrainChar, livingUnits } from './map.js';
import { manhattan } from './random.js';

export function planEnemyActivation(board, units, unit, rng) {
  const heroes = livingUnits(units, 'hero');
  if (!heroes.length) return { moveTo: null, target: null };
  const reach = reachableTiles(board, units, unit);
  let best = null;

  for (const tile of reach.tiles) {
    for (const hero of heroes) {
      if (!canAttackFrom(board, unit, tile.x, tile.y, hero)) continue;
      const forecast = forecastAttack(board, units, unit, hero, tile.x, tile.y);
      let score = forecast.expected * 10;
      if (forecast.lethal) score += 90;
      score += (1 - hero.hp / hero.maxHp) * 26;
      if (hero.cls === 'sage' || hero.cls === 'archer') score += 7;
      score += terrainAt(board, tile.x, tile.y).cover * 0.35;
      if (terrainChar(board, tile.x, tile.y) === 'H') score += 6;
      if (terrainChar(board, tile.x, tile.y) === 'W') score -= 14;
      if (forecast.counter) score -= forecast.counter.damage * 2.2;
      // Ranged raiders hate standing next to a hero who can counter.
      if (unit.range[0] > 1 && manhattan(tile.x, tile.y, hero.x, hero.y) === 1) score -= 30;
      score += rng.range(0, 3);
      if (!best || score > best.score) {
        best = { score, moveTo: { x: tile.x, y: tile.y }, target: hero, forecast };
      }
    }
  }
  if (best) {
    const stays = best.moveTo.x === unit.x && best.moveTo.y === unit.y;
    return { moveTo: stays ? null : best.moveTo, target: best.target };
  }

  // Nobody in reach: advance on the nearest hero, favouring cover and
  // high ground, and stop short of a hero counterattack ring when ranged.
  let advance = null;
  for (const tile of reach.tiles) {
    let nearest = 99;
    for (const hero of heroes) {
      nearest = Math.min(nearest, manhattan(tile.x, tile.y, hero.x, hero.y));
    }
    let score = -nearest * 10;
    score += terrainAt(board, tile.x, tile.y).cover * 0.4;
    if (terrainChar(board, tile.x, tile.y) === 'H') score += 7;
    if (terrainChar(board, tile.x, tile.y) === 'W') score -= 16;
    if (terrainChar(board, tile.x, tile.y) === 'B') score -= 8;
    score += rng.range(0, 2);
    if (!advance || score > advance.score) {
      advance = { score, moveTo: { x: tile.x, y: tile.y } };
    }
  }
  if (advance && (advance.moveTo.x !== unit.x || advance.moveTo.y !== unit.y)) {
    return { moveTo: advance.moveTo, target: null };
  }
  return { moveTo: null, target: null };
}

// One line of intent shown over the raider while it acts, so the enemy turn
// reads as a plan rather than a jump cut.
export function describeIntent(unit, plan) {
  if (plan.target) return unit.name + ' goes for ' + plan.target.name + '!';
  if (plan.moveTo) return unit.name + ' advances.';
  return unit.name + ' holds ground.';
}
