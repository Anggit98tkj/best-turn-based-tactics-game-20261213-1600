// render.js — everything the player sees: the board and its terrain, move and
// attack overlays that never hide the tiles, the turn order chips, the unit
// card, the damage forecast panel, the battle log and every screen overlay.

import { ABILITIES, CLASSES, DIFFICULTIES, MAPS, TEAM, TERRAIN, VIEW, tileCenter, tileRect } from './config.js';
import { terrainAt, terrainChar, unitAt, livingUnits, beaconTile } from './map.js';
import { classOf, displayName, statusIcons } from './units.js';
import { attackFootprint, attackableFoes, pathTo, tilesWithin } from './pathfinding.js';
import { tileHash, manhattan } from './random.js';
import { drawUnitFigure, drawPortraitChip } from './render-units.js';
import { isMuted } from './audio.js';

const ABILITY_SUBS = {
  bulwark: 'shield self + allies',
  mark: 'mark a foe for the squad',
  nova: 'scorch 3x3 and burn',
  shadowstep: 'slip 4 tiles, crit next',
};
const INK = '#eef5ff';
const DIM = '#9fb8d8';
const PANEL = 'rgba(13,22,38,0.94)';
const PANEL_EDGE = 'rgba(127,180,255,0.35)';

function font(size, weight) {
  return (weight || 'bold') + ' ' + size + 'px system-ui, sans-serif';
}

function text(ctx, value, x, y, size, color, align, weight) {
  ctx.font = font(size, weight);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || INK;
  ctx.fillText(value, x, y);
}

function panel(ctx, x, y, w, h, radius) {
  const r = radius || 14;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
}

function wrapLines(ctx, value, maxWidth, size) {
  ctx.font = font(size, 'normal');
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawGame(ctx, G) {
  G.buttons = [];
  drawBackdrop(ctx, G);
  if (!G.board) return;
  drawTopBar(ctx, G);
  drawBoard(ctx, G);
  drawSidePanel(ctx, G);
  drawBottomBar(ctx, G);
  drawFloaters(ctx, G);
  if (G.banner && G.time < G.banner.until && G.screen === 'battle') drawBanner(ctx, G);
  if (G.screen === 'title') drawTitle(ctx, G);
  if (G.screen === 'over') drawGameOver(ctx, G);
  if (G.showHelp) drawHelp(ctx, G);
}

function drawBackdrop(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#101c30');
  grad.addColorStop(0.55, '#0b1424');
  grad.addColorStop(1, '#070d18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let i = 0; i < 70; i++) {
    const x = tileHash(i, 3, 9) * VIEW.width;
    const y = tileHash(i, 7, 4) * VIEW.height;
    ctx.globalAlpha = 0.12 + tileHash(i, 1, 2) * 0.25;
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}

// ---------- top bar: title, round, turn order chips, beacon ----------

function drawTopBar(ctx, G) {
  panel(ctx, 16, 10, VIEW.width - 32, 74, 14);
  text(ctx, 'LANTERNFALL TACTICS', 34, 32, 23, '#ffd94e');
  text(ctx, G.board.name + '  ·  Round ' + G.round + '  ·  ' + DIFFICULTIES[G.difficulty].name, 34, 60, 15, DIM, 'left', 'normal');
  text(ctx, 'TURN ORDER', 330, 24, 13, DIM);
  const order = [];
  for (let i = G.turnIndex; i < G.queue.length && order.length < 10; i++) {
    const unit = G.units.find((u) => u.id === G.queue[i]);
    if (unit && unit.alive) order.push(unit);
  }
  order.forEach((unit, i) => {
    const x = 458 + i * 58;
    const isActive = unit.id === G.activeId;
    if (isActive) {
      ctx.beginPath();
      ctx.roundRect(x - 29, 14, 58, 58, 12);
      ctx.fillStyle = unit.team === 'hero' ? 'rgba(63,167,255,0.28)' : 'rgba(255,90,78,0.28)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = unit.team === 'hero' ? '#3fa7ff' : '#ff5a4e';
      ctx.stroke();
    }
    drawPortraitChip(ctx, unit, x, 38, isActive ? 19 : 16);
    const label = unit.name.replace('Captain ', '');
    text(ctx, label, x, 64, isActive ? 14 : 12, isActive ? INK : DIM, 'center');
    if (i < order.length - 1) text(ctx, '›', x + 29, 38, 18, DIM, 'center');
  });
  // Beacon charges as three lanterns.
  const bx = VIEW.width - 150;
  text(ctx, 'LANTERN', bx + 42, 24, 13, DIM, 'center');
  for (let i = 0; i < 3; i++) {
    drawLanternIcon(ctx, bx + i * 42, 52, G.beaconCharges > i, G.time);
  }
}

function drawLanternIcon(ctx, x, y, lit, time) {
  if (lit) {
    const glow = 16 + Math.sin(time * 4 + x) * 3;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, glow);
    grad.addColorStop(0, 'rgba(255,200,80,0.75)');
    grad.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, glow, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = lit ? '#ffd94e' : '#31445f';
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 11, 16, 22, 5);
  ctx.fill();
  ctx.fillStyle = lit ? '#fff3c9' : '#22334d';
  ctx.beginPath();
  ctx.roundRect(x - 4.5, y - 7, 9, 14, 3);
  ctx.fill();
  ctx.strokeStyle = '#0b1424';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 11);
  ctx.lineTo(x + 8, y - 11);
  ctx.moveTo(x - 8, y + 11);
  ctx.lineTo(x + 8, y + 11);
  ctx.stroke();
}

// ---------- board ----------

function drawBoard(ctx, G) {
  const boardW = VIEW.cols * VIEW.tile;
  const boardH = VIEW.rows * VIEW.tile;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(VIEW.boardX - 6, VIEW.boardY - 6, boardW + 12, boardH + 12, 16);
  ctx.fillStyle = '#0a1220';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  ctx.restore();

  for (let y = 0; y < VIEW.rows; y++) {
    for (let x = 0; x < VIEW.cols; x++) drawTerrainTile(ctx, G, x, y);
  }
  drawOverlays(ctx, G);
  drawCursor(ctx, G);

  const sorted = livingUnits(G.units).slice().sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) {
    const { px, py } = tileCenter(unit.drawX, unit.drawY);
    if (unit.id === G.activeId && G.screen === 'battle') drawActiveMarker(ctx, G, px, py, unit);
    if (unit.acted && unit.id !== G.activeId) ctx.globalAlpha = 0.62;
    drawUnitFigure(ctx, unit, px, py, VIEW.tile, G.time);
    ctx.globalAlpha = 1;
    if (unit.id === G.activeId) {
      text(ctx, unit.name.replace('Captain ', ''), px, py + 40, 14, '#ffffff', 'center');
    }
  }
  drawProjectiles(ctx, G);
  drawParticles(ctx, G);
}

function drawActiveMarker(ctx, G, px, py, unit) {
  const pulse = 1 + Math.sin(G.time * 5) * 0.06;
  ctx.beginPath();
  ctx.ellipse(px, py + 26, 30 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = unit.team === 'hero' ? '#ffd94e' : '#ff5a4e';
  ctx.stroke();
  const bounce = Math.sin(G.time * 5) * 4;
  ctx.beginPath();
  ctx.moveTo(px - 10, py - 58 + bounce);
  ctx.lineTo(px + 10, py - 58 + bounce);
  ctx.lineTo(px, py - 44 + bounce);
  ctx.closePath();
  ctx.fillStyle = unit.team === 'hero' ? '#ffd94e' : '#ff5a4e';
  ctx.fill();
}

const TILE_COLORS = {
  '.': ['#7fae5a', '#74a352'],
  'F': ['#4d7a44', '#446e3c'],
  'H': ['#b8a06a', '#ab945e'],
  'W': ['#4a7d8f', '#417184'],
  '#': ['#5a5f6b', '#4e535e'],
  'B': ['#8a7a4a', '#7d6f42'],
  'S': ['#7d9a62', '#71905a'],
};

function drawTerrainTile(ctx, G, x, y) {
  const ch = terrainChar(G.board, x, y);
  const { px, py, size } = tileRect(x, y);
  const colors = TILE_COLORS[ch] || TILE_COLORS['.'];
  ctx.fillStyle = (x + y) % 2 === 0 ? colors[0] : colors[1];
  ctx.fillRect(px, py, size, size);
  // Deterministic speckle so flat tiles still feel hand made.
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (size - 12);
    const sy = py + 6 + tileHash(y, x, i + 9) * (size - 12);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = i % 2 ? '#ffffff' : '#10240f';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 3.2, 1.8, tileHash(x, y, i + 3) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(10,20,14,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);

  if (ch === 'F') drawPines(ctx, px, py, size, x, y);
  else if (ch === 'H') drawHighGround(ctx, px, py, size);
  else if (ch === 'W') drawMarsh(ctx, px, py, size, x, y, G.time);
  else if (ch === '#') drawRuin(ctx, px, py, size, x, y);
  else if (ch === 'S') drawStones(ctx, px, py, size);
  else if (ch === 'B') drawBeacon(ctx, px, py, size, G);
}

function drawPines(ctx, px, py, size, x, y) {
  const spots = [[0.3, 0.62, 1], [0.68, 0.5, 0.82], [0.5, 0.8, 0.7]];
  for (const [fx, fy, scale] of spots) {
    const cx = px + size * fx + (tileHash(x, y, 21) - 0.5) * 6;
    const base = py + size * fy + 12 * scale;
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(cx - 2.5 * scale, base - 8 * scale, 5 * scale, 9 * scale);
    for (let tier = 0; tier < 3; tier++) {
      const w = (22 - tier * 5) * scale;
      const top = base - 10 * scale - tier * 11 * scale;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, top);
      ctx.lineTo(cx + w / 2, top);
      ctx.lineTo(cx, top - 15 * scale);
      ctx.closePath();
      ctx.fillStyle = tier % 2 ? '#2e5c33' : '#356b3a';
      ctx.fill();
    }
  }
}

function drawHighGround(ctx, px, py, size) {
  ctx.strokeStyle = 'rgba(90,70,35,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    const inset = 8 + i * 9;
    ctx.beginPath();
    ctx.moveTo(px + inset, py + size - inset - 6);
    ctx.lineTo(px + size / 2, py + inset + 4);
    ctx.lineTo(px + size - inset, py + size - inset - 6);
    ctx.stroke();
  }
  ctx.fillStyle = '#8d7a4e';
  ctx.beginPath();
  ctx.ellipse(px + size * 0.72, py + size * 0.78, 9, 5.5, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a38d5c';
  ctx.beginPath();
  ctx.ellipse(px + size * 0.28, py + size * 0.84, 7, 4.5, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawMarsh(ctx, px, py, size, x, y, time) {
  ctx.strokeStyle = 'rgba(220,245,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const ry = py + 14 + i * 17 + Math.sin(time * 1.6 + x + i) * 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 8 + tileHash(x, y, i) * 12, ry);
    ctx.quadraticCurveTo(px + size / 2, ry - 5, px + size - 10 - tileHash(y, x, i) * 10, ry);
    ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const rx = px + 10 + tileHash(x, y, i + 30) * (size - 20);
    const ry = py + size - 8 - tileHash(y, x, i + 40) * 10;
    ctx.strokeStyle = '#5d8a4e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + (tileHash(x, y, i) - 0.5) * 6, ry - 15);
    ctx.stroke();
    ctx.fillStyle = '#7a5a33';
    ctx.fillRect(rx - 2, ry - 20, 4, 7);
  }
}

function drawRuin(ctx, px, py, size, x, y) {
  const heights = [0.78, 0.55, 0.92];
  for (let i = 0; i < 3; i++) {
    const w = size / 3;
    const h = size * heights[(i + x + y) % 3];
    ctx.fillStyle = i % 2 ? '#6b707c' : '#7a808c';
    ctx.fillRect(px + i * w + 1, py + size - h, w - 2, h);
    ctx.fillStyle = '#8b919e';
    ctx.fillRect(px + i * w + 1, py + size - h, w - 2, 6);
    ctx.strokeStyle = 'rgba(20,24,32,0.5)';
    ctx.lineWidth = 1.4;
    for (let row = 1; row < 4; row++) {
      const ly = py + size - h + row * (h / 4);
      ctx.beginPath();
      ctx.moveTo(px + i * w + 2, ly);
      ctx.lineTo(px + (i + 1) * w - 2, ly);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(90,140,80,0.8)';
  ctx.beginPath();
  ctx.ellipse(px + size * 0.3, py + size * 0.2, 10, 5, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawStones(ctx, px, py, size) {
  const stones = [[0.3, 0.72, 13, 30], [0.62, 0.66, 16, 38], [0.82, 0.78, 11, 24]];
  for (const [fx, fy, w, h] of stones) {
    const cx = px + size * fx;
    const base = py + size * fy + 10;
    ctx.fillStyle = '#8d949e';
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, base);
    ctx.lineTo(cx - w / 2 + 2, base - h + 6);
    ctx.quadraticCurveTo(cx, base - h - 4, cx + w / 2 - 2, base - h + 6);
    ctx.lineTo(cx + w / 2, base);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(cx - w / 2 + 2, base - h + 6, 4, h - 8);
  }
}

function drawBeacon(ctx, px, py, size, G) {
  const cx = px + size / 2;
  const cy = py + size / 2;
  const lit = G.beaconCharges;
  const glowR = 30 + lit * 8 + Math.sin(G.time * 3.4) * 4;
  const grad = ctx.createRadialGradient(cx, cy - 8, 3, cx, cy - 8, glowR);
  grad.addColorStop(0, 'rgba(255,205,90,0.8)');
  grad.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy - 8, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3d28';
  ctx.fillRect(cx - 4, cy - 2, 8, 26);
  ctx.fillRect(cx - 13, cy + 22, 26, 6);
  ctx.strokeStyle = '#2e2517';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - 13, cy - 34, 26, 34, 7);
  ctx.fillStyle = lit >= 3 ? '#ffe9a8' : '#ffd94e';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath();
  ctx.roundRect(cx - 7, cy - 28, 14, 22, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy - 34);
  ctx.lineTo(cx + 16, cy - 34);
  ctx.lineTo(cx, cy - 46);
  ctx.closePath();
  ctx.fillStyle = '#6e5a33';
  ctx.fill();
  text(ctx, 'BEACON', cx, py + size - 7, 11, '#fff3c9', 'center');
}

// ---------- overlays ----------

function tileFill(ctx, x, y, fill, stroke, lineWidth) {
  const { px, py, size } = tileRect(x, y);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 2.5;
    ctx.strokeRect(px + 2, py + 2, size - 4, size - 4);
  }
}

function drawOverlays(ctx, G) {
  if (G.screen !== 'battle') return;
  const unit = G.units.find((u) => u.id === G.activeId);
  if (!unit) return;
  const heroTurn = unit.team === 'hero' && !G.anim;

  if (heroTurn && G.mode === 'select' && G.reach && !unit.moved) {
    for (const tile of G.reach.tiles) {
      if (tile.x === unit.x && tile.y === unit.y) continue;
      tileFill(ctx, tile.x, tile.y, 'rgba(63,167,255,0.30)', 'rgba(160,215,255,0.75)', 2);
      const { px, py } = tileCenter(tile.x, tile.y);
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220,242,255,0.9)';
      ctx.fill();
    }
  }

  if (heroTurn && !unit.actedAction && (G.mode === 'attack' || G.mode === 'select')) {
    if (G.mode === 'attack') {
      for (const tile of attackFootprint(G.board, unit, unit.x, unit.y)) {
        tileFill(ctx, tile.x, tile.y, 'rgba(255,90,78,0.16)', null);
      }
    }
    for (const foe of attackableFoes(G.board, G.units, unit)) {
      tileFill(ctx, foe.x, foe.y, 'rgba(255,90,78,0.22)', '#ff5a4e', 4);
      const { px, py } = tileCenter(foe.x, foe.y);
      text(ctx, '!', px + 22, py - 22, 24, '#ff5a4e', 'center');
    }
  }

  if (heroTurn && G.mode === 'ability') drawAbilityOverlay(ctx, G, unit);

  // Path preview to the hovered reachable tile.
  if (heroTurn && G.mode === 'select' && G.reach && G.hover && !unit.moved) {
    const path = pathTo(G.reach, unit, G.hover.x, G.hover.y);
    if (path && path.length > 1) {
      ctx.beginPath();
      path.forEach((step, i) => {
        const { px, py } = tileCenter(step.x, step.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,217,78,0.9)';
      ctx.stroke();
      const end = tileCenter(G.hover.x, G.hover.y);
      ctx.beginPath();
      ctx.arc(end.px, end.py, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd94e';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#7a5a00';
      ctx.stroke();
    }
  }

  // Threat preview: hovering any raider paints the tiles it can strike from
  // where it stands, so stepping into danger is a choice, never a surprise.
  const hovered = G.hover ? unitAt(G.units, G.hover.x, G.hover.y) : null;
  if (hovered && hovered.team === 'foe' && hovered.id !== unit.id) {
    for (const tile of attackFootprint(G.board, hovered, hovered.x, hovered.y)) {
      tileFill(ctx, tile.x, tile.y, 'rgba(255,176,61,0.13)', 'rgba(255,176,61,0.35)', 1.4);
    }
    const { px, py } = tileCenter(hovered.x, hovered.y);
    text(ctx, 'THREAT', px, py - 52, 12, '#ffb03d', 'center');
  }

  // Enemy intent footprint while a raider acts.
  if (unit.team === 'foe' && G.forecast) {
    tileFill(ctx, G.forecast.defender.x, G.forecast.defender.y, 'rgba(255,90,78,0.25)', '#ff5a4e', 4);
  }
}

function drawAbilityOverlay(ctx, G, unit) {
  const abilityKey = classOf(unit).ability;
  const ability = ABILITIES[abilityKey];
  if (!ability) return;
  if (abilityKey === 'mark') {
    for (const foe of livingUnits(G.units, 'foe')) {
      if (manhattan(unit.x, unit.y, foe.x, foe.y) <= ability.range[1]) {
        tileFill(ctx, foe.x, foe.y, 'rgba(255,217,78,0.25)', '#ffd94e', 4);
      }
    }
  } else if (abilityKey === 'shadowstep') {
    for (let y = 0; y < VIEW.rows; y++) {
      for (let x = 0; x < VIEW.cols; x++) {
        const dist = manhattan(unit.x, unit.y, x, y);
        if (dist >= 1 && dist <= ability.range[1] && !unitAt(G.units, x, y) &&
            terrainAt(G.board, x, y).cost < 90) {
          tileFill(ctx, x, y, 'rgba(201,154,255,0.30)', 'rgba(226,204,255,0.8)', 2);
        }
      }
    }
  } else if (abilityKey === 'nova') {
    for (let y = 0; y < VIEW.rows; y++) {
      for (let x = 0; x < VIEW.cols; x++) {
        const dist = manhattan(unit.x, unit.y, x, y);
        if (dist >= ability.range[0] && dist <= ability.range[1]) {
          tileFill(ctx, x, y, 'rgba(255,150,50,0.14)', null);
        }
      }
    }
    const hover = G.hover || G.cursor;
    if (hover && manhattan(unit.x, unit.y, hover.x, hover.y) <= ability.range[1]) {
      for (const tile of tilesWithin(G.board, hover.x, hover.y, 1)) {
        tileFill(ctx, tile.x, tile.y, 'rgba(255,120,40,0.42)', '#ffb03d', 3);
        const occupant = unitAt(G.units, tile.x, tile.y);
        if (occupant) {
          const { px, py } = tileCenter(tile.x, tile.y);
          text(ctx, '-7', px + 20, py - 24, 18, '#ffb03d', 'center');
        }
      }
    }
  }
}

function drawCursor(ctx, G) {
  if (G.screen !== 'battle') return;
  const tile = G.hover || G.cursor;
  if (!tile) return;
  const { px, py, size } = tileRect(tile.x, tile.y);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  const corner = 14;
  const corners = [
    [px + 2, py + 2, 1, 1], [px + size - 2, py + 2, -1, 1],
    [px + 2, py + size - 2, 1, -1], [px + size - 2, py + size - 2, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * corner, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * corner);
    ctx.stroke();
  }
}

function drawProjectiles(ctx, G) {
  for (const shot of G.projectiles) {
    const t = Math.min(1, (G.time - shot.born) / shot.life);
    const x = shot.fromX + (shot.toX - shot.fromX) * t;
    const y = shot.fromY + (shot.toY - shot.fromY) * t - Math.sin(t * Math.PI) * 0.5;
    const { px, py } = tileCenter(x, y);
    const glow = ctx.createRadialGradient(px, py, 1, px, py, 16);
    glow.addColorStop(0, shot.color);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, G) {
  for (const particle of G.particles) {
    const age = G.time - particle.born;
    const t = age / particle.life;
    if (t > 1) continue;
    const x = particle.x + particle.vx * age;
    const y = particle.y + particle.vy * age + age * age * 2.2;
    const { px, py } = tileCenter(x, y);
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(px, py, particle.size * (1 - t * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, G) {
  for (const floater of G.floaters) {
    const age = G.time - floater.born;
    const t = age / floater.life;
    if (t > 1) continue;
    const { px, py } = tileCenter(floater.x, floater.y - t * 0.7);
    ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
    ctx.font = font(floater.big ? 30 : 21);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(5,10,18,0.9)';
    ctx.strokeText(floater.text, px, py);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, px, py);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, G) {
  const w = 520;
  const x = VIEW.boardX + (VIEW.cols * VIEW.tile - w) / 2;
  const y = VIEW.boardY + VIEW.rows * VIEW.tile - 80;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 66, 14);
  ctx.fillStyle = 'rgba(10,18,32,0.88)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = G.banner.color;
  ctx.stroke();
  text(ctx, G.banner.text, x + w / 2, y + 24, 27, G.banner.color, 'center');
  if (G.banner.sub) text(ctx, G.banner.sub, x + w / 2, y + 50, 15, DIM, 'center', 'normal');
}

// ---------- side panel ----------

function drawSidePanel(ctx, G) {
  const x = VIEW.panelX;
  const y = VIEW.boardY;
  const w = VIEW.panelW;
  const h = VIEW.rows * VIEW.tile;
  panel(ctx, x, y, w, h, 16);
  let cy = y + 14;
  cy = drawObjective(ctx, G, x + 18, cy, w - 36);
  cy = drawUnitCard(ctx, G, x + 18, cy + 8, w - 36);
  cy = drawForecastOrTerrain(ctx, G, x + 18, cy + 8, w - 36);
  drawLog(ctx, G, x + 18, cy + 8, w - 36, y + h - cy - 22);
}

function drawObjective(ctx, G, x, y, w) {
  const foesLeft = livingUnits(G.units, 'foe').length;
  const heroesLeft = livingUnits(G.units, 'hero').length;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 52, 10);
  ctx.fillStyle = 'rgba(255,217,78,0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,78,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, 'OBJECTIVE', x + 12, y + 15, 12, '#ffd94e');
  text(ctx, 'Rout ' + foesLeft + ' raiders or lantern ' + G.beaconCharges + '/3', x + 12, y + 36, 17, INK);
  text(ctx, heroesLeft + ' heroes up', x + w - 12, y + 36, 14, DIM, 'right', 'normal');
  return y + 52;
}

function inspectedUnit(G) {
  const hover = G.hover || G.cursor;
  if (hover) {
    const occupant = unitAt(G.units, hover.x, hover.y);
    if (occupant) return occupant;
  }
  return G.units.find((u) => u.id === G.activeId) || null;
}

function drawUnitCard(ctx, G, x, y, w) {
  const unit = inspectedUnit(G);
  if (!unit) return y;
  const cls = classOf(unit);
  const team = TEAM[unit.team];
  const isActive = unit.id === G.activeId;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 142, 12);
  ctx.fillStyle = isActive ? 'rgba(63,167,255,0.13)' : 'rgba(255,255,255,0.045)';
  ctx.fill();
  ctx.strokeStyle = isActive ? '#ffd94e' : team.main;
  ctx.lineWidth = isActive ? 3 : 2;
  ctx.stroke();
  drawUnitFigure(ctx, { ...unit, flash: 0, lunge: 0 }, x + 50, y + 70, 84, G.time);
  text(ctx, displayName(unit), x + 104, y + 24, 21, INK);
  text(ctx, cls.role + '  ·  ' + team.name + (isActive ? '  ·  ACTING' : unit.acted ? '  ·  acted' : ''),
    x + 104, y + 48, 14, team.light, 'left', 'normal');
  text(ctx, 'HP ' + unit.hp + '/' + unit.maxHp + '    ATK ' + unit.atk + '    DEF ' + unit.def,
    x + 104, y + 70, 16, INK);
  text(ctx, 'MOVE ' + unit.move + '    RANGE ' + unit.range[0] + '-' + unit.range[1] + '    SPEED ' + unit.spd,
    x + 104, y + 90, 15, DIM, 'left', 'normal');
  const abilityKey = cls.ability;
  let abilityLine = cls.weapon + '  ·  crit ' + unit.crit + '%';
  if (abilityKey) {
    abilityLine = ABILITIES[abilityKey].name +
      (unit.cooldown > 0 ? ' (ready in ' + unit.cooldown + ')' : ' READY') +
      '  ·  ' + cls.weapon;
  }
  text(ctx, abilityLine, x + 104, y + 112, 15, abilityKey && unit.cooldown === 0 ? '#8dff9a' : DIM, 'left', 'normal');
  const icons = statusIcons(unit);
  if (icons.length) {
    text(ctx, icons.map((icon) => icon.label).join('  ·  '), x + 104, y + 131, 14, '#ffd94e', 'left', 'normal');
  } else {
    const blurb = wrapLines(ctx, cls.blurb, w - 116, 13)[0];
    text(ctx, blurb, x + 104, y + 131, 13, DIM, 'left', 'normal');
  }
  return y + 142;
}

function drawForecastOrTerrain(ctx, G, x, y, w) {
  if (G.forecast) return drawForecast(ctx, G, x, y, w);
  const unit = G.units.find((u) => u.id === G.activeId);
  const hover = G.hover || G.cursor;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 132, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (unit && unit.team === 'hero' && !unit.actedAction) {
    const foes = attackableFoes(G.board, G.units, unit);
    text(ctx, 'DAMAGE FORECAST', x + 14, y + 20, 13, '#ffd94e');
    if (foes.length) {
      text(ctx, foes.length + (foes.length === 1 ? ' raider' : ' raiders') + ' in range — hover one', x + 14, y + 46, 18, INK);
      text(ctx, 'to preview hit, damage and counter.', x + 14, y + 70, 16, DIM, 'left', 'normal');
    } else {
      text(ctx, 'No raider in range yet.', x + 14, y + 46, 18, INK);
      text(ctx, 'Blue tiles are your move. Red outlines mark', x + 14, y + 70, 16, DIM, 'left', 'normal');
      text(ctx, 'raiders you can strike after moving.', x + 14, y + 92, 16, DIM, 'left', 'normal');
    }
  } else if (unit && unit.team === 'foe') {
    text(ctx, 'RAIDER TURN', x + 14, y + 20, 13, '#ff8a7a');
    text(ctx, unit.name + ' is moving…', x + 14, y + 48, 19, INK);
    text(ctx, 'Watch the forecast: it shows exactly', x + 14, y + 74, 16, DIM, 'left', 'normal');
    text(ctx, 'what the raider is about to attempt.', x + 14, y + 96, 16, DIM, 'left', 'normal');
  }
  if (hover) {
    const terrain = terrainAt(G.board, hover.x, hover.y);
    text(ctx, terrain.name + ': ' + terrain.blurb, x + 14, y + 116, 13, '#9fe8c9', 'left', 'normal');
  }
  return y + 132;
}

function drawForecast(ctx, G, x, y, w) {
  const f = G.forecast;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 214, 12);
  ctx.fillStyle = 'rgba(255,90,78,0.10)';
  ctx.fill();
  ctx.strokeStyle = '#ff5a4e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, 'FORECAST', x + 14, y + 20, 13, '#ff8a7a');
  text(ctx, f.attacker.name + '  →  ' + f.defender.name, x + 14, y + 46, 21, INK);
  const columns = [
    ['HIT', f.hit + '%', f.hit >= 75 ? '#8dff9a' : f.hit >= 55 ? '#ffd94e' : '#ff8a7a'],
    ['DAMAGE', String(f.damage), '#ffffff'],
    ['CRIT', f.crit + '% · ' + f.critDamage, '#ffd94e'],
  ];
  columns.forEach(([label, value, color], i) => {
    const cx = x + 14 + i * (w / 3);
    text(ctx, label, cx, y + 76, 12, DIM);
    text(ctx, value, cx, y + 104, 27, color);
  });
  let ly = y + 132;
  if (f.lethal) {
    text(ctx, 'LETHAL — this strike downs ' + f.defender.name + '.', x + 14, ly, 16, '#8dff9a');
    ly += 22;
  }
  for (const reason of f.reasons.slice(0, 3)) {
    text(ctx, '· ' + reason, x + 14, ly, 14.5, '#cfe6ff', 'left', 'normal');
    ly += 20;
  }
  if (f.counter) {
    text(ctx, 'Counter: ' + f.counter.hit + '% for ' + f.counter.damage + ' back at ' + f.attacker.name + '.',
      x + 14, ly, 14.5, '#ffb03d', 'left', 'normal');
    ly += 20;
  } else {
    text(ctx, 'No counterattack possible.', x + 14, ly, 14.5, '#8dff9a', 'left', 'normal');
    ly += 20;
  }
  if (f.attacker.team === 'hero') {
    text(ctx, 'Click the raider to strike.', x + 14, y + 198, 15, '#ffd94e');
  }
  return y + 214;
}

function drawLog(ctx, G, x, y, w, maxH) {
  text(ctx, 'BATTLE LOG', x + 2, y + 8, 12, DIM);
  let ly = y + 30;
  for (const entry of G.log) {
    const lines = wrapLines(ctx, entry.text, w - 8, 14.5);
    for (const line of lines) {
      if (ly > y + maxH) return;
      text(ctx, line, x + 2, ly, 14.5, entry.color, 'left', 'normal');
      ly += 19;
    }
  }
}

// ---------- bottom bar ----------

function addButton(ctx, G, id, x, y, w, h, label, options) {
  const opts = options || {};
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = opts.active ? '#ffd94e' : opts.enabled === false ? 'rgba(255,255,255,0.05)' : 'rgba(63,167,255,0.20)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = opts.active ? '#fff3c9' : opts.enabled === false ? 'rgba(255,255,255,0.14)' : '#3fa7ff';
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 - (opts.sub ? 9 : 0), opts.size || 18,
    opts.active ? '#3a2c00' : opts.enabled === false ? '#5f748f' : INK, 'center');
  if (opts.sub) {
    text(ctx, opts.sub, x + w / 2, y + h / 2 + 14, 12.5,
      opts.active ? '#6e5a00' : DIM, 'center', 'normal');
  }
  if (opts.enabled !== false) G.buttons.push({ id, x, y, w, h });
}

function drawBottomBar(ctx, G) {
  const y = VIEW.bottomY + 8;
  panel(ctx, 16, VIEW.bottomY, VIEW.width - 32, 100, 14);
  const unit = G.units.find((u) => u.id === G.activeId);
  const heroTurn = G.screen === 'battle' && unit && unit.team === 'hero' && !G.anim;
  let x = 32;
  if (unit && unit.team === 'hero') {
    const abilityKey = classOf(unit).ability;
    const ability = abilityKey ? ABILITIES[abilityKey] : null;
    addButton(ctx, G, 'attack', x, y, 190, 52, '⚔ Attack',
      { active: G.mode === 'attack', enabled: heroTurn && !unit.actedAction, sub: 'click a red raider' });
    x += 202;
    addButton(ctx, G, 'ability', x, y, 230, 52,
      ability ? '✦ ' + ability.name : '✦ Ability',
      {
        active: G.mode === 'ability',
        enabled: heroTurn && !unit.actedAction && ability && unit.cooldown === 0,
        sub: ability ? (unit.cooldown > 0 ? 'ready in ' + unit.cooldown : ABILITY_SUBS[abilityKey]) : '',
      });
    x += 242;
    addButton(ctx, G, 'end', x, y, 190, 52, 'End activation',
      { enabled: heroTurn, sub: 'Space' });
    x += 202;
    const state = unit.moved && unit.actedAction ? 'done'
      : unit.moved ? 'moved · may strike'
      : unit.actedAction ? 'struck · may move'
      : 'move + strike, any order';
    text(ctx, unit.name + ': ' + state, x + 6, y + 18, 17, INK);
    text(ctx, 'Blue = move · Red = strike', x + 6, y + 42, 14, DIM, 'left', 'normal');
  } else if (G.screen === 'battle') {
    text(ctx, 'Raider activation — the forecast panel shows their plan.', x + 6, y + 26, 19, '#ff8a7a');
  }
  addButton(ctx, G, 'help', VIEW.width - 300, y, 128, 52, '? Help', { sub: 'H key' });
  addButton(ctx, G, 'sound', VIEW.width - 160, y, 128, 52, isMuted() ? '♪ Muted' : '♪ Sound', { sub: 'M key' });
  text(ctx, 'Mouse: click move / strike · Arrows or WASD: cursor · Enter: confirm · Tab: next target · Esc: cancel · R: restart',
    32, VIEW.bottomY + 82, 14.5, DIM, 'left', 'normal');
}

// ---------- overlays ----------

function dimScreen(ctx) {
  ctx.fillStyle = 'rgba(4,8,16,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, G) {
  dimScreen(ctx);
  const w = 860;
  const h = 620;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, 22);
  text(ctx, 'LANTERNFALL TACTICS', VIEW.width / 2, y + 62, 54, '#ffd94e', 'center');
  text(ctx, 'Four wardens. One lantern. A map full of gloom raiders.', VIEW.width / 2, y + 104, 20, DIM, 'center', 'normal');
  const heroClasses = ['warden', 'archer', 'sage', 'scout'];
  heroClasses.forEach((cls, i) => {
    const cx = x + 130 + i * 205;
    const fake = {
      id: 90 + i, cls, name: MAPS[0].heroes[i].name, team: 'hero',
      hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp, shield: 0, marked: 0,
      burning: 0, shadowCrit: false, facing: 1, flash: 0, lunge: 0,
    };
    drawUnitFigure(ctx, fake, cx, y + 190, 96, G.time + i);
    text(ctx, fake.name + ' · ' + CLASSES[cls].name, cx, y + 252, 17, INK, 'center');
    const lines = wrapLines(ctx, CLASSES[cls].blurb, 190, 13.5);
    lines.slice(0, 3).forEach((line, li) => {
      text(ctx, line, cx, y + 276 + li * 18, 13.5, DIM, 'center', 'normal');
    });
  });
  text(ctx, 'Take turns by initiative. Move on blue, strike the red, read the forecast first.', VIEW.width / 2, y + 356, 18, INK, 'center');
  text(ctx, 'Forest and stones give cover · high ground stretches bows · marsh slows and punishes shoves.', VIEW.width / 2, y + 384, 16, DIM, 'center', 'normal');
  text(ctx, 'Rout every raider, or end 3 hero activations on the beacon to relight it.', VIEW.width / 2, y + 410, 16, DIM, 'center', 'normal');
  Object.keys(DIFFICULTIES).forEach((key, i) => {
    addButton(ctx, G, 'diff:' + key, x + 190 + i * 170, y + 438, 156, 52,
      DIFFICULTIES[key].name, { active: G.difficulty === key, sub: DIFFICULTIES[key].blurb });
  });
  addButton(ctx, G, 'start', VIEW.width / 2 - 170, y + 516, 340, 66, '▶  Begin Lantern Hollow', { size: 24 });
  text(ctx, 'Keyboard and mouse · H for help at any time · two maps', VIEW.width / 2, y + 600, 14, DIM, 'center', 'normal');
}

function drawGameOver(ctx, G) {
  dimScreen(ctx);
  const result = G.result;
  if (!result) return;
  const w = 760;
  const h = 540;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, 22);
  text(ctx, result.won ? 'VICTORY' : 'DEFEAT', VIEW.width / 2, y + 70, 62,
    result.won ? '#8dff9a' : '#ff8a7a', 'center');
  text(ctx, result.reason, VIEW.width / 2, y + 118, 20, INK, 'center', 'normal');
  text(ctx, result.mapName + '  ·  ' + DIFFICULTIES[G.difficulty].name, VIEW.width / 2, y + 148, 16, DIM, 'center', 'normal');
  if (result.won) {
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, y + 226, 46, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,217,78,0.16)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffd94e';
    ctx.stroke();
    text(ctx, result.grade, VIEW.width / 2, y + 228, 56, '#ffd94e', 'center');
    text(ctx, 'GRADE', VIEW.width / 2, y + 292, 13, DIM, 'center');
  }
  const rows = [
    ['Rounds taken', String(result.rounds)],
    ['Heroes standing', result.heroesStanding + ' of 4'],
    ['Raiders down', String(G.stats.foesDown)],
    ['Damage dealt / taken', G.stats.damageDealt + ' / ' + G.stats.damageTaken],
    ['Lantern charges', G.beaconCharges + ' of 3'],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 326 + i * 30;
    text(ctx, label, x + 190, ry, 17, DIM, 'left', 'normal');
    text(ctx, value, x + w - 190, ry, 17, INK, 'right');
  });
  let bx = VIEW.width / 2 - 330;
  if (result.hasNext) {
    addButton(ctx, G, 'next', bx, y + 468, 300, 56, '▶  Next: Ember Ford', { size: 20 });
    bx += 320;
  }
  addButton(ctx, G, 'restart', bx, y + 468, 200, 56, '↻ Replay map', { size: 19 });
  addButton(ctx, G, 'title', bx + 220, y + 468, 170, 56, 'Title', { size: 19 });
}

function drawHelp(ctx, G) {
  dimScreen(ctx);
  const w = 920;
  const h = 640;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, 22);
  text(ctx, 'HOW TO PLAY', VIEW.width / 2, y + 46, 38, '#ffd94e', 'center');
  const left = [
    ['Turn order', 'Units act one at a time by initiative (top chips). Each activation: move once and strike or use an ability once, in any order.'],
    ['Move and strike', 'Blue tiles are movement. Red outlines are raiders in weapon range. Hover a raider to preview hit, damage, crit and counter before you commit.'],
    ['Abilities combine', 'Mark a foe, then everyone hits it harder. Shove raiders into marsh. Shield the front line. Shadowstep behind a flank for a guaranteed crit. Ember Nova burns a whole patch.'],
    ['Winning', 'Rout every raider, or end 3 hero activations standing on the lantern beacon. If all four heroes fall, the lantern goes out.'],
  ];
  let ly = y + 96;
  for (const [title, body] of left) {
    text(ctx, title, x + 44, ly, 19, '#7fd4ff');
    ly += 26;
    for (const line of wrapLines(ctx, body, w - 88, 16)) {
      text(ctx, line, x + 44, ly, 16, INK, 'left', 'normal');
      ly += 22;
    }
    ly += 12;
  }
  text(ctx, 'TERRAIN', x + 44, ly + 4, 16, '#ffd94e');
  ly += 32;
  for (const ch of ['F', 'H', 'W', '#', 'S', 'B']) {
    text(ctx, TERRAIN[ch].name + ' — ' + TERRAIN[ch].blurb, x + 44, ly, 15, DIM, 'left', 'normal');
    ly += 23;
  }
  text(ctx, 'Controls: click move / strike · arrows or WASD cursor · Enter confirm · Tab next target · Space end · Esc cancel · H help · M mute · R restart',
    VIEW.width / 2, y + h - 58, 15, INK, 'center', 'normal');
  addButton(ctx, G, 'help', VIEW.width / 2 - 110, y + h - 44, 220, 36, 'Close (H)', { size: 16 });
}

export { beaconTile };
