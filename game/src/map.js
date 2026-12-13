// map.js — the board itself: terrain lookup, sight lines and who stands where.

import { TERRAIN, VIEW } from './config.js';
import { manhattan } from './random.js';

export function makeBoard(mapDef) {
  return {
    name: mapDef.name,
    subtitle: mapDef.subtitle,
    grid: mapDef.grid.map((row) => row.split('')),
    cols: VIEW.cols,
    rows: VIEW.rows,
  };
}

export function inBoard(board, x, y) {
  return x >= 0 && y >= 0 && x < board.cols && y < board.rows;
}

export function terrainAt(board, x, y) {
  if (!inBoard(board, x, y)) return TERRAIN['#'];
  return TERRAIN[board.grid[y][x]] || TERRAIN['.'];
}

export function terrainChar(board, x, y) {
  if (!inBoard(board, x, y)) return '#';
  return board.grid[y][x];
}

export function isWalkable(board, x, y) {
  return inBoard(board, x, y) && terrainAt(board, x, y).cost < 90;
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function livingUnits(units, team) {
  return units.filter((u) => u.alive && (!team || u.team === team));
}

// Bresenham line between tile centres. Walls and pinewood between the two
// ends block the shot; the tiles the shooter and target stand on never do.
export function lineOfSight(board, ax, ay, bx, by) {
  let x = ax;
  let y = ay;
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const stepX = ax < bx ? 1 : -1;
  const stepY = ay < by ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (guard++ < 64) {
    if (x === bx && y === by) return true;
    const twice = err * 2;
    if (twice > -dy) {
      err -= dy;
      x += stepX;
    }
    if (twice < dx) {
      err += dx;
      y += stepY;
    }
    if (x === bx && y === by) return true;
    if (terrainAt(board, x, y).blocksSight) return false;
  }
  return true;
}

export function neighbours(x, y) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

export function adjacentUnits(units, unit) {
  return livingUnits(units).filter(
    (u) => u.id !== unit.id && manhattan(u.x, u.y, unit.x, unit.y) === 1,
  );
}

export function beaconTile(board) {
  for (let y = 0; y < board.rows; y++) {
    for (let x = 0; x < board.cols; x++) {
      if (board.grid[y][x] === 'B') return { x, y };
    }
  }
  return null;
}
