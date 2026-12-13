// pathfinding.js — Dijkstra over terrain costs for movement range and paths,
// plus the attack footprint a unit threatens from any tile it could stand on.

import { inBoard, isWalkable, lineOfSight, neighbours, terrainAt, terrainChar, unitAt } from './map.js';
import { manhattan } from './random.js';

function tileKey(x, y) {
  return x + ',' + y;
}

// Every tile the unit can end its move on, with the cheapest cost to reach it.
// Allies may be passed through but not stopped on; enemies block outright.
export function reachableTiles(board, units, unit) {
  const best = new Map();
  const cameFrom = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, 0);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    let pick = 0;
    for (let i = 1; i < frontier.length; i++) {
      if (frontier[i].cost < frontier[pick].cost) pick = i;
    }
    const current = frontier.splice(pick, 1)[0];
    if (current.cost > best.get(tileKey(current.x, current.y))) continue;
    for (const next of neighbours(current.x, current.y)) {
      if (!isWalkable(board, next.x, next.y)) continue;
      const occupant = unitAt(units, next.x, next.y);
      if (occupant && occupant.team !== unit.team) continue;
      const step = terrainAt(board, next.x, next.y).cost;
      const total = current.cost + step;
      if (total > unit.move) continue;
      const key = tileKey(next.x, next.y);
      if (best.has(key) && best.get(key) <= total) continue;
      best.set(key, total);
      cameFrom.set(key, tileKey(current.x, current.y));
      frontier.push({ x: next.x, y: next.y, cost: total });
    }
  }
  const tiles = [];
  for (const [key, cost] of best.entries()) {
    const [x, y] = key.split(',').map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant.id !== unit.id) continue;
    tiles.push({ x, y, cost });
  }
  return { tiles, best, cameFrom };
}

export function pathTo(reach, unit, targetX, targetY) {
  const path = [];
  let key = tileKey(targetX, targetY);
  const startKey = tileKey(unit.x, unit.y);
  if (!reach.best.has(key)) return null;
  let guard = 0;
  while (key && guard++ < 64) {
    const [x, y] = key.split(',').map(Number);
    path.unshift({ x, y });
    if (key === startKey) break;
    key = reach.cameFrom.get(key);
  }
  return path;
}

// Effective weapon reach from a tile: high ground stretches ranged weapons.
export function rangeFrom(board, unit, x, y) {
  const bonus = terrainChar(board, x, y) === 'H' && unit.range[1] > 1 ? 1 : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function canAttackFrom(board, unit, fromX, fromY, target) {
  const dist = manhattan(fromX, fromY, target.x, target.y);
  const reach = rangeFrom(board, unit, fromX, fromY);
  if (dist < reach[0] || dist > reach[1]) return false;
  if (dist > 1 && !lineOfSight(board, fromX, fromY, target.x, target.y)) return false;
  return true;
}

export function attackableFoes(board, units, unit, fromX, fromY) {
  const fx = fromX === undefined ? unit.x : fromX;
  const fy = fromY === undefined ? unit.y : fromY;
  return units.filter(
    (u) => u.alive && u.team !== unit.team && canAttackFrom(board, unit, fx, fy, u),
  );
}

// Tiles inside weapon range (for the red footprint), sight permitting.
export function attackFootprint(board, unit, fromX, fromY) {
  const reach = rangeFrom(board, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < board.rows; y++) {
    for (let x = 0; x < board.cols; x++) {
      const dist = manhattan(fromX, fromY, x, y);
      if (dist < reach[0] || dist > reach[1]) continue;
      if (dist > 1 && !lineOfSight(board, fromX, fromY, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

// Any tile the unit could move to and then strike the target from?
export function bestStrikeTile(board, units, unit, target) {
  const reach = reachableTiles(board, units, unit);
  let best = null;
  for (const tile of reach.tiles) {
    if (!canAttackFrom(board, unit, tile.x, tile.y, target)) continue;
    const terrain = terrainAt(board, tile.x, tile.y);
    const score = terrain.cover + (terrainChar(board, tile.x, tile.y) === 'H' ? 18 : 0) - tile.cost;
    if (!best || score > best.score) best = { x: tile.x, y: tile.y, cost: tile.cost, score };
  }
  return best;
}

export function tilesWithin(board, cx, cy, radius) {
  const tiles = [];
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (inBoard(board, x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}
