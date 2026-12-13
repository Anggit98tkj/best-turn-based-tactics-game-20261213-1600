// render-units.js — every fighter drawn from shapes on the canvas, each class
// with its own silhouette: tower shield, hood and bow, tall ember hat, cloak
// and knives against horns, spear, antlers, wasp wings and a crowned cape.

import { TEAM } from './config.js';
import { statusIcons } from './units.js';

const SKIN = '#f2c79b';
const SKIN_FOE = '#c98a6b';

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function limb(ctx, x1, y1, x2, y2, width, color) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

// Draws one unit centred on (px, py) where py is the tile centre.
// scale is pixels per tile so figures grow with the board.
export function drawUnitFigure(ctx, unit, px, py, scale, time) {
  const s = scale / 64;
  const team = TEAM[unit.team];
  const bob = Math.sin(time * 2.4 + unit.id * 1.7) * 1.6 * s;
  const lungeX = unit.lunge > 0 ? Math.sin(unit.lunge * Math.PI) * unit.lungeDx * 12 * s : 0;
  const lungeY = unit.lunge > 0 ? Math.sin(unit.lunge * Math.PI) * unit.lungeDy * 8 * s : 0;
  const x = px + lungeX;
  const ground = py + 24 * s;
  const y = py + bob + lungeY;
  const f = unit.facing;

  // Shadow and team ring.
  ctx.beginPath();
  ctx.ellipse(px, ground + 2 * s, 20 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(px, ground + 2 * s, 21 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = team.main;
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f * s, s);
  if (unit.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(unit.flash * 18));
  const skin = unit.team === 'hero' ? SKIN : SKIN_FOE;

  if (unit.cls === 'warden') drawWarden(ctx, team, skin);
  else if (unit.cls === 'archer') drawArcher(ctx, team, skin);
  else if (unit.cls === 'sage') drawSage(ctx, team, skin, time);
  else if (unit.cls === 'scout') drawScout(ctx, team, skin);
  else if (unit.cls === 'brute') drawBrute(ctx, team, skin);
  else if (unit.cls === 'skirmisher') drawSkirmisher(ctx, team, skin);
  else if (unit.cls === 'hexer') drawHexer(ctx, team, skin, time);
  else if (unit.cls === 'stinger') drawStinger(ctx, team, skin, time);
  else if (unit.cls === 'captain') drawCaptain(ctx, team, skin);

  if (unit.flash > 0.4) {
    ctx.globalAlpha = (unit.flash - 0.4) * 0.9;
    circle(ctx, 0, -6, 24, '#ffffff');
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawHealthBar(ctx, unit, px, py - 34 * s, s);
  drawStatusPips(ctx, unit, px, py - 46 * s, s);
}

function drawWarden(ctx, team, skin) {
  limb(ctx, -6, 8, -8, 24, 8, '#2c3e57');
  limb(ctx, 6, 8, 9, 24, 8, '#2c3e57');
  poly(ctx, [[-13, 12], [13, 12], [10, -12], [-10, -12]], '#46688f');
  poly(ctx, [[-13, 12], [13, 12], [12, 2], [-12, 2]], team.dark);
  circle(ctx, 0, -20, 9, skin);
  poly(ctx, [[-10, -20], [10, -20], [8, -30], [-8, -30]], '#8fb6d9');
  poly(ctx, [[-2, -30], [3, -30], [10, -40], [2, -38]], team.main);
  // The tower shield, big enough to read across the room.
  poly(ctx, [[8, -16], [24, -12], [24, 14], [16, 24], [8, 14]], '#5d84ad');
  poly(ctx, [[11, -12], [21, -9], [21, 12], [16, 19], [11, 12]], team.main);
  circle(ctx, 16, 0, 4.5, '#ffd94e');
  limb(ctx, -12, -8, -20, 4, 7, '#46688f');
  limb(ctx, -20, 4, -24, -12, 4, '#dfe9f5');
}

function drawArcher(ctx, team, skin) {
  limb(ctx, -5, 10, -9, 24, 7, '#3d4a35');
  limb(ctx, 5, 10, 10, 24, 7, '#3d4a35');
  poly(ctx, [[-10, 14], [11, 14], [7, -10], [-7, -10]], '#5c7a4a');
  poly(ctx, [[-10, 14], [11, 14], [9, 4], [-8, 4]], team.dark);
  circle(ctx, 1, -18, 8.5, skin);
  poly(ctx, [[-9, -14], [0, -30], [11, -15], [8, -8], [-6, -8]], '#44603a');
  // Bow: a tall arc with a string and a nocked arrow.
  ctx.beginPath();
  ctx.arc(16, -6, 20, -1.25, 1.25);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8a5a33';
  ctx.stroke();
  const topX = 16 + Math.cos(-1.25) * 20;
  const topY = -6 + Math.sin(-1.25) * 20;
  const botX = 16 + Math.cos(1.25) * 20;
  const botY = -6 + Math.sin(1.25) * 20;
  limb(ctx, topX, topY, 12, -6, 1.6, '#f5f0dc');
  limb(ctx, botX, botY, 12, -6, 1.6, '#f5f0dc');
  limb(ctx, 4, -6, 30, -6, 2.4, '#e8d9ae');
  poly(ctx, [[30, -9], [37, -6], [30, -3]], '#dfe9f5');
  limb(ctx, 8, -8, 16, -6, 6, '#5c7a4a');
  limb(ctx, -8, -8, 4, -6, 6, '#5c7a4a');
}

function drawSage(ctx, team, skin, time) {
  poly(ctx, [[-13, 24], [13, 24], [7, -10], [-7, -10]], '#6b4a8f');
  poly(ctx, [[-13, 24], [13, 24], [11, 12], [-11, 12]], team.dark);
  circle(ctx, 0, -17, 8.5, skin);
  poly(ctx, [[-14, -20], [14, -20], [3, -46], [-4, -24]], '#4a3170');
  poly(ctx, [[-14, -20], [14, -20], [12, -15], [-12, -15]], '#ffb03d');
  limb(ctx, 12, 22, 16, -26, 4.5, '#7a4a2b');
  const glow = 0.7 + Math.sin(time * 5) * 0.3;
  circle(ctx, 16, -31, 8 * glow + 3, 'rgba(255,150,50,0.35)');
  circle(ctx, 16, -31, 5.5, '#ffb03d');
  circle(ctx, 16, -31, 2.6, '#fff3c9');
  limb(ctx, 8, -8, 15, -14, 6, '#6b4a8f');
  limb(ctx, -8, -8, -16, 2, 6, '#6b4a8f');
  circle(ctx, -17, 4, 3.5, '#ffb03d');
}

function drawScout(ctx, team, skin) {
  limb(ctx, -5, 8, -12, 24, 7, '#2e3440');
  limb(ctx, 5, 8, 12, 22, 7, '#2e3440');
  poly(ctx, [[-16, 20], [-4, -14], [8, -12], [2, 16]], '#39424f');
  poly(ctx, [[-8, 12], [10, 12], [7, -10], [-5, -10]], '#4d5a6b');
  poly(ctx, [[-8, 12], [10, 12], [9, 3], [-7, 3]], team.dark);
  circle(ctx, 2, -18, 8.5, skin);
  poly(ctx, [[-7, -16], [3, -29], [12, -17], [9, -10], [-4, -10]], '#2e3440');
  poly(ctx, [[-4, -13], [10, -13], [10, -9], [-4, -9]], team.main);
  limb(ctx, 8, -6, 19, 2, 6, '#4d5a6b');
  limb(ctx, 19, 2, 28, -6, 3.4, '#e8f4ff');
  limb(ctx, -7, -6, -17, 4, 6, '#4d5a6b');
  limb(ctx, -17, 4, -25, -3, 3.4, '#e8f4ff');
}

function drawBrute(ctx, team, skin) {
  limb(ctx, -10, 10, -13, 24, 11, '#4a3a2e');
  limb(ctx, 10, 10, 14, 24, 11, '#4a3a2e');
  poly(ctx, [[-19, 14], [19, 14], [15, -14], [-15, -14]], '#6e5540');
  poly(ctx, [[-19, 14], [19, 14], [17, 2], [-17, 2]], team.dark);
  circle(ctx, 0, -22, 11, skin);
  poly(ctx, [[-12, -18], [-22, -30], [-9, -28]], '#e8dcc0');
  poly(ctx, [[12, -18], [22, -30], [9, -28]], '#e8dcc0');
  poly(ctx, [[-11, -28], [11, -28], [9, -34], [-9, -34]], '#3a2c20');
  circle(ctx, -4, -23, 1.8, '#201409');
  circle(ctx, 4, -23, 1.8, '#201409');
  limb(ctx, 15, -10, 26, 2, 10, '#6e5540');
  limb(ctx, 26, 2, 34, -26, 9, '#7a5a38');
  circle(ctx, 34, -28, 7, '#8a6a42');
  limb(ctx, -15, -10, -25, 6, 10, '#6e5540');
}

function drawSkirmisher(ctx, team, skin) {
  limb(ctx, -5, 10, -11, 24, 7, '#4a3430');
  limb(ctx, 5, 10, 12, 24, 7, '#4a3430');
  poly(ctx, [[-10, 13], [11, 13], [7, -11], [-7, -11]], '#7a4a3a');
  poly(ctx, [[-10, 13], [11, 13], [9, 3], [-8, 3]], team.dark);
  circle(ctx, 0, -19, 8.5, skin);
  poly(ctx, [[-9, -22], [9, -22], [6, -30], [-6, -30]], '#5a3428');
  poly(ctx, [[0, -30], [4, -30], [12, -38], [3, -36]], team.main);
  limb(ctx, 6, -8, 15, -2, 6, '#7a4a3a');
  limb(ctx, -12, 14, 30, -22, 3.6, '#8a6a42');
  poly(ctx, [[30, -22], [39, -29], [35, -18]], '#dfe9f5');
  circle(ctx, -13, -2, 9, '#5a4034');
  circle(ctx, -13, -2, 5.5, team.main);
}

function drawHexer(ctx, team, skin, time) {
  poly(ctx, [[-13, 24], [13, 24], [7, -10], [-7, -10]], '#4a2e3d');
  poly(ctx, [[-13, 24], [13, 24], [11, 12], [-11, 12]], team.dark);
  circle(ctx, 0, -17, 8.5, skin);
  poly(ctx, [[-10, -14], [0, -28], [10, -14], [7, -8], [-7, -8]], '#33202b');
  // Antlers.
  limb(ctx, -6, -24, -16, -40, 3.4, '#d8c9a8');
  limb(ctx, -11, -33, -20, -36, 2.6, '#d8c9a8');
  limb(ctx, 6, -24, 16, -40, 3.4, '#d8c9a8');
  limb(ctx, 11, -33, 20, -36, 2.6, '#d8c9a8');
  const pulse = 0.7 + Math.sin(time * 4.2) * 0.3;
  limb(ctx, 9, -8, 18, -16, 6, '#4a2e3d');
  circle(ctx, 20, -19, 8 * pulse + 3, 'rgba(190,90,255,0.32)');
  circle(ctx, 20, -19, 5, '#be5aff');
  limb(ctx, -9, -8, -17, 3, 6, '#4a2e3d');
}

function drawStinger(ctx, team, skin, time) {
  const flap = Math.sin(time * 16) * 8;
  ctx.beginPath();
  ctx.ellipse(-14, -18 - flap * 0.4, 17, 6, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(220,240,255,0.75)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(12, -20 - flap * 0.4, 15, 5.5, 0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(220,240,255,0.6)';
  ctx.fill();
  // Wasp body the rider sits on.
  ctx.beginPath();
  ctx.ellipse(-4, 12, 17, 10, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#d9a52b';
  ctx.fill();
  poly(ctx, [[-14, 4], [-8, 4], [-9, 20], [-15, 18]], '#33270e');
  poly(ctx, [[-2, 3], [4, 4], [3, 21], [-3, 20]], '#33270e');
  poly(ctx, [[-22, 8], [-34, 14], [-21, 17]], '#33270e');
  limb(ctx, -3, 2, -7, 14, 6, '#4a3430');
  limb(ctx, 5, 2, 10, 13, 6, '#4a3430');
  poly(ctx, [[-8, 4], [9, 4], [6, -13], [-5, -13]], '#8f5a2b');
  poly(ctx, [[-8, 4], [9, 4], [8, -3], [-7, -3]], team.dark);
  circle(ctx, 1, -20, 8, skin);
  poly(ctx, [[-7, -23], [9, -23], [5, -31], [-4, -31]], '#6e451f');
  limb(ctx, 7, -9, 16, -4, 6, '#8f5a2b');
  limb(ctx, 8, 8, 34, -10, 3.2, '#5a4034');
  poly(ctx, [[34, -10], [43, -15], [37, -4]], '#b8ff9e');
}

function drawCaptain(ctx, team, skin) {
  poly(ctx, [[-20, 24], [-8, -14], [4, -12], [-2, 24]], '#2b1d33');
  limb(ctx, -6, 10, -9, 24, 8, '#33283d');
  limb(ctx, 6, 10, 10, 24, 8, '#33283d');
  poly(ctx, [[-12, 13], [13, 13], [9, -13], [-9, -13]], '#4a3554');
  poly(ctx, [[-12, 13], [13, 13], [11, 2], [-11, 2]], team.dark);
  circle(ctx, -9, -13, 7, '#6b4d7a');
  circle(ctx, 10, -13, 7, '#6b4d7a');
  circle(ctx, 0, -21, 9, skin);
  // Crown with three points.
  poly(ctx, [[-10, -26], [-10, -38], [-4, -30], [0, -41], [4, -30], [10, -38], [10, -26]], '#ffd94e');
  circle(ctx, 0, -29, 2.6, team.main);
  limb(ctx, 10, -9, 19, -2, 7, '#4a3554');
  limb(ctx, 19, 8, 30, -26, 4, '#3a2c20');
  poly(ctx, [[30, -26], [40, -34], [36, -18], [29, -16]], '#cfd8e8');
  limb(ctx, -11, -9, -19, 3, 7, '#4a3554');
}

export function drawHealthBar(ctx, unit, px, py, s) {
  const width = 46 * s;
  const height = 8 * s;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(8,12,20,0.82)';
  ctx.fillRect(px - width / 2 - 1.5, py - 1.5, width + 3, height + 3);
  ctx.fillStyle = '#3a1420';
  ctx.fillRect(px - width / 2, py, width, height);
  ctx.fillStyle = unit.team === 'hero' ? '#4ade80' : '#ff5a4e';
  if (frac < 0.3) ctx.fillStyle = '#ffb03d';
  ctx.fillRect(px - width / 2, py, width * frac, height);
  if (unit.shield > 0) {
    ctx.fillStyle = '#7fd4ff';
    const shieldW = Math.min(width, (unit.shield / unit.maxHp) * width);
    ctx.fillRect(px - width / 2, py - 4 * s, shieldW, 3 * s);
  }
  ctx.font = 'bold ' + Math.round(11 * s) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 3;
  const label = unit.hp + '/' + unit.maxHp;
  ctx.strokeText(label, px, py + height / 2 + 0.5);
  ctx.fillText(label, px, py + height / 2 + 0.5);
}

function drawStatusPips(ctx, unit, px, py, s) {
  const icons = statusIcons(unit);
  icons.forEach((icon, i) => {
    const x = px + (i - (icons.length - 1) / 2) * 16 * s;
    circle(ctx, x, py, 7.5 * s, 'rgba(8,12,20,0.85)');
    ctx.font = 'bold ' + Math.round(10 * s) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = icon.color;
    ctx.fillText(icon.glyph, x, py + 0.5);
  });
}

// Mini portrait for the turn order chips: a coloured disc with initials.
export function drawPortraitChip(ctx, unit, px, py, radius) {
  const team = TEAM[unit.team];
  circle(ctx, px, py, radius, team.dark);
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = team.main;
  ctx.stroke();
  ctx.font = 'bold ' + Math.round(radius * 0.95) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  const initials = unit.name.replace('Captain ', '').slice(0, 1);
  ctx.fillText(initials, px, py + 1);
}
