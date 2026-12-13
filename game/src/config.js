// config.js — every tuning table for Lanternfall Tactics in one place:
// canvas layout, terrain rules, unit classes, abilities and the two maps.
// Nothing here runs the game; the other modules read these tables.

export const VIEW = {
  width: 1280,
  height: 800,
  tile: 64,
  boardX: 24,
  boardY: 96,
  cols: 12,
  rows: 9,
  panelX: 812,
  panelW: 444,
  topH: 84,
  bottomY: 688,
};

// Terrain rules. cost = movement points to enter. cover = hit chance taken
// off a shot at a unit standing here. blocksSight stops ranged lines.
export const TERRAIN = {
  '.': { key: 'plain', name: 'Meadow', cost: 1, cover: 0, blocksSight: false, blurb: 'Open ground.' },
  'F': { key: 'forest', name: 'Pinewood', cost: 2, cover: 20, blocksSight: true, blurb: 'Cover: shots at you lose 20 hit. Blocks sight through it.' },
  'H': { key: 'high', name: 'High ground', cost: 2, cover: 0, blocksSight: false, blurb: 'Attacking downhill: +10 hit, +2 damage, +1 range.' },
  'W': { key: 'marsh', name: 'Marsh', cost: 3, cover: 0, blocksSight: false, blurb: 'Slow going. Pushed in, you take 3 damage and lose 5 hit.' },
  '#': { key: 'ruin', name: 'Ruined wall', cost: 99, cover: 0, blocksSight: true, blurb: 'Blocks movement and sight.' },
  'B': { key: 'beacon', name: 'Lantern beacon', cost: 1, cover: 10, blocksSight: false, blurb: 'End a hero activation here to charge the lantern. 3 charges win.' },
  'S': { key: 'stones', name: 'Standing stones', cost: 2, cover: 15, blocksSight: false, blurb: 'Cover: shots at you lose 15 hit.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. spd sets initiative.
export const CLASSES = {
  warden: {
    name: 'Warden', role: 'Shield tank', hp: 34, atk: 9, def: 4, acc: 88, eva: 0,
    move: 4, range: [1, 1], spd: 5, crit: 5, weapon: 'Tower shield',
    ability: 'bulwark',
    blurb: 'Adjacent allies take 2 less damage. Hits shove the target back.',
  },
  archer: {
    name: 'Longbow', role: 'Marksman', hp: 22, atk: 10, def: 1, acc: 92, eva: 6,
    move: 5, range: [2, 4], spd: 8, crit: 15, weapon: 'Yew longbow',
    ability: 'mark',
    blurb: 'Cannot shoot point blank. Loves high ground and marked prey.',
  },
  sage: {
    name: 'Ember Sage', role: 'Area mage', hp: 20, atk: 11, def: 0, acc: 90, eva: 4,
    move: 4, range: [1, 3], spd: 6, crit: 10, weapon: 'Ember staff',
    ability: 'nova',
    blurb: 'Ember Nova scorches a whole patch and leaves foes burning.',
  },
  scout: {
    name: 'Shade Scout', role: 'Flanker', hp: 24, atk: 9, def: 2, acc: 94, eva: 14,
    move: 6, range: [1, 1], spd: 11, crit: 20, weapon: 'Twin knives',
    ability: 'shadowstep',
    blurb: 'Flanking hits gain +15 hit and +3 damage. Very hard to pin down.',
  },
  brute: {
    name: 'Brute', role: 'Ogre mauler', hp: 38, atk: 11, def: 3, acc: 84, eva: 0,
    move: 4, range: [1, 1], spd: 4, crit: 5, weapon: 'Tree trunk',
    ability: null, blurb: 'Slow, huge, hits like a falling gate.',
  },
  skirmisher: {
    name: 'Skirmisher', role: 'Spear raider', hp: 24, atk: 9, def: 2, acc: 90, eva: 8,
    move: 5, range: [1, 2], spd: 9, crit: 10, weapon: 'Long spear',
    ability: null, blurb: 'Strikes from two tiles away, then slips off.',
  },
  hexer: {
    name: 'Hexer', role: 'Curse caster', hp: 19, atk: 10, def: 0, acc: 90, eva: 6,
    move: 4, range: [2, 3], spd: 7, crit: 10, weapon: 'Antler hex',
    ability: null, blurb: 'Curses from the treeline. Fragile up close.',
  },
  stinger: {
    name: 'Stinger', role: 'Wasp rider', hp: 18, atk: 8, def: 1, acc: 95, eva: 16,
    move: 7, range: [1, 1], spd: 12, crit: 20, weapon: 'Venom lance',
    ability: null, blurb: 'Fastest thing on the field. Hunts wounded heroes.',
  },
  captain: {
    name: 'Gloom Captain', role: 'Enemy leader', hp: 42, atk: 12, def: 4, acc: 90, eva: 4,
    move: 5, range: [1, 2], spd: 8, crit: 12, weapon: 'Black glaive',
    ability: null, blurb: 'Nearby raiders gain +2 damage while he stands.',
  },
};

export const ABILITIES = {
  bulwark: {
    name: 'Bulwark', cooldown: 3, target: 'self',
    blurb: 'Shield yourself and adjacent allies for 7. Cooldown 3.',
  },
  mark: {
    name: 'Hunter Mark', cooldown: 2, target: 'enemy', range: [1, 5],
    blurb: 'Mark a foe: everyone hits it +20 for +3 damage, 2 rounds. Cooldown 2.',
  },
  nova: {
    name: 'Ember Nova', cooldown: 3, target: 'tile', range: [1, 3], radius: 1,
    blurb: 'Scorch a 3 by 3 patch for 7 and set foes burning. Cooldown 3.',
  },
  shadowstep: {
    name: 'Shadowstep', cooldown: 2, target: 'tile', range: [1, 4],
    blurb: 'Slip up to 4 tiles through anything. Next hit crits. Cooldown 2.',
  },
};

export const DIFFICULTIES = {
  story: { name: 'Story', enemyHp: 0.8, enemyAtk: -2, blurb: 'A gentle first lantern.' },
  normal: { name: 'Normal', enemyHp: 1, enemyAtk: 0, blurb: 'The intended fight.' },
  hard: { name: 'Hard', enemyHp: 1.25, enemyAtk: 2, blurb: 'The gloom pushes back.' },
};

// Maps are 12 by 9 character grids. heroes / foes list class + start tile.
export const MAPS = [
  {
    name: 'Lantern Hollow',
    subtitle: 'Relight the beacon or rout the raiders',
    grid: [
      '....FF...HH.',
      '.F......F.H.',
      '.F..##......',
      '...W....S...',
      '..WW..B...#.',
      '...W....S...',
      '.F..##......',
      '.F......F.H.',
      '....FF...HH.',
    ],
    heroes: [
      { cls: 'warden', x: 1, y: 4, name: 'Bram' },
      { cls: 'archer', x: 0, y: 2, name: 'Sella' },
      { cls: 'sage', x: 0, y: 6, name: 'Odile' },
      { cls: 'scout', x: 1, y: 7, name: 'Fen' },
    ],
    foes: [
      { cls: 'brute', x: 9, y: 4, name: 'Mog' },
      { cls: 'skirmisher', x: 8, y: 2, name: 'Rask' },
      { cls: 'hexer', x: 10, y: 1, name: 'Vex' },
      { cls: 'stinger', x: 8, y: 6, name: 'Pik' },
      { cls: 'skirmisher', x: 9, y: 7, name: 'Tarn' },
      { cls: 'captain', x: 10, y: 4, name: 'Captain Morvain' },
    ],
  },
  {
    name: 'Ember Ford',
    subtitle: 'Cross the marsh and break the second warband',
    grid: [
      '..F..WW..F..',
      '.....WW..H..',
      '.##..WW.....',
      '.....W..S.F.',
      '.H...B......',
      '.....W..S.F.',
      '.##..WW.....',
      '.....WW..H..',
      '..F..WW..F..',
    ],
    heroes: [
      { cls: 'warden', x: 1, y: 4, name: 'Bram' },
      { cls: 'archer', x: 0, y: 1, name: 'Sella' },
      { cls: 'sage', x: 0, y: 7, name: 'Odile' },
      { cls: 'scout', x: 2, y: 6, name: 'Fen' },
    ],
    foes: [
      { cls: 'brute', x: 8, y: 3, name: 'Ugga' },
      { cls: 'brute', x: 8, y: 5, name: 'Bolg' },
      { cls: 'hexer', x: 10, y: 2, name: 'Sister Wane' },
      { cls: 'stinger', x: 9, y: 7, name: 'Zik' },
      { cls: 'stinger', x: 9, y: 1, name: 'Tik' },
      { cls: 'captain', x: 10, y: 4, name: 'Captain Morvain' },
    ],
  },
];

export const TEAM = {
  hero: { main: '#3fa7ff', dark: '#14508c', light: '#bfe3ff', name: 'Lantern wardens' },
  foe: { main: '#ff5a4e', dark: '#8c2118', light: '#ffc4bd', name: 'Gloom raiders' },
};

export function tileCenter(x, y) {
  return {
    px: VIEW.boardX + x * VIEW.tile + VIEW.tile / 2,
    py: VIEW.boardY + y * VIEW.tile + VIEW.tile / 2,
  };
}

export function tileRect(x, y) {
  return {
    px: VIEW.boardX + x * VIEW.tile,
    py: VIEW.boardY + y * VIEW.tile,
    size: VIEW.tile,
  };
}

export function pixelToTile(px, py) {
  const x = Math.floor((px - VIEW.boardX) / VIEW.tile);
  const y = Math.floor((py - VIEW.boardY) / VIEW.tile);
  if (x < 0 || y < 0 || x >= VIEW.cols || y >= VIEW.rows) return null;
  return { x, y };
}
