// shots.js — staged mid battle scenes for screenshots, reached with
// ?shot=cover, ?shot=ability, ?shot=enemy or ?shot=victory. Each scene sets
// real units, real overlays and a real forecast, then freezes the clock.

import { reachableTiles } from './pathfinding.js';

function byName(G, name) {
  return G.units.find((u) => u.name === name);
}

function place(G, name, x, y, changes) {
  const unit = byName(G, name);
  unit.x = x;
  unit.y = y;
  unit.drawX = x;
  unit.drawY = y;
  Object.assign(unit, changes || {});
  return unit;
}

function setQueue(G, names) {
  G.queue = names.map((name) => byName(G, name).id);
  G.turnIndex = 0;
  G.activeId = G.queue[0];
  for (const unit of G.units) unit.acted = false;
}

function floater(G, unit, text, color, big) {
  G.floaters.push({
    x: unit.x, y: unit.y - 0.55, text, color,
    born: G.time - 0.25, life: 1.4, big: !!big,
  });
}

// A shared mid battle: heroes pushed to the beacon, raiders closing in.
function stageMidBattle(G, helpers) {
  helpers.startBattle(0, 'normal', 7);
  G.time = 12.4;
  G.round = 3;
  G.beaconCharges = 1;
  place(G, 'Bram', 5, 4, { hp: 29, shield: 7 });
  place(G, 'Sella', 5, 1, { hp: 22 });
  place(G, 'Odile', 4, 6, { hp: 17 });
  place(G, 'Fen', 6, 5, { hp: 24, shadowCrit: true });
  place(G, 'Mog', 7, 4, { hp: 21, burning: 1 });
  place(G, 'Rask', 8, 1, { hp: 16, marked: 2 });
  place(G, 'Vex', 10, 1, { hp: 19 });
  place(G, 'Pik', 8, 6, { hp: 11, burning: 2 });
  place(G, 'Tarn', 9, 7, { hp: 24 });
  place(G, 'Captain Morvain', 9, 4, { hp: 35 });
  G.log = [];
  helpers.logLine('Fen shadowsteps behind the raider line. Crit ready.', '#c99aff');
  helpers.logLine('Sella marks Rask: +20 hit and +3 damage against them.', '#ffd94e');
  helpers.logLine('Vex missed Bram (71 vs 58): Pinewood cover cut the shot.', '#9fb8d8');
  helpers.logLine('Bram charges the lantern beacon (1 of 3).', '#ffd94e');
  helpers.logLine('Odile scorches Mog for 7 and sets them burning.', '#ffb03d');
}

export function stageShotScene(G, shot, helpers) {
  if (shot === 'ability') return stageAbility(G, helpers);
  if (shot === 'enemy') return stageEnemyTurn(G, helpers);
  if (shot === 'victory') return stageVictory(G, helpers);
  return stageCover(G, helpers);
}

function stageCover(G, helpers) {
  stageMidBattle(G, helpers);
  setQueue(G, ['Sella', 'Pik', 'Fen', 'Captain Morvain', 'Odile', 'Mog', 'Bram', 'Vex', 'Rask', 'Tarn']);
  const sella = byName(G, 'Sella');
  const rask = byName(G, 'Rask');
  G.mode = 'select';
  G.reach = reachableTiles(G.board, G.units, sella);
  G.hover = { x: rask.x, y: rask.y };
  G.cursor = { x: rask.x, y: rask.y };
  G.forecast = helpers.forecastAttack(G.board, G.units, sella, rask);
  helpers.showBanner('Sella acts', 'Longbow — marked prey in the pinewood', '#7fd4ff');
  G.banner.until = G.time + 99;
  floater(G, rask, 'MARKED', '#ffd94e', true);
  floater(G, byName(G, 'Mog'), '-3 burn', '#ff8a3d');
}

function stageAbility(G, helpers) {
  stageMidBattle(G, helpers);
  place(G, 'Odile', 5, 5, { hp: 17, cooldown: 0 });
  place(G, 'Mog', 7, 4, { hp: 21, burning: 1 });
  place(G, 'Captain Morvain', 8, 5, { hp: 35 });
  place(G, 'Pik', 7, 6, { hp: 11, burning: 2 });
  place(G, 'Fen', 6, 6, { hp: 24, shadowCrit: true });
  setQueue(G, ['Odile', 'Pik', 'Fen', 'Captain Morvain', 'Sella', 'Mog', 'Bram', 'Vex', 'Rask', 'Tarn']);
  const odile = byName(G, 'Odile');
  G.mode = 'ability';
  G.reach = reachableTiles(G.board, G.units, odile);
  G.hover = { x: 7, y: 5 };
  G.cursor = { x: 7, y: 5 };
  G.forecast = null;
  helpers.logLine('Three raiders bunch up by the beacon. Ember Nova is ready.', '#ffb03d');
  helpers.showBanner('Odile acts', 'Ember Sage — aim the Nova, mind Fen in the blast', '#7fd4ff');
  G.banner.until = G.time + 99;
  floater(G, byName(G, 'Pik'), '-3 burn', '#ff8a3d');
}

function stageEnemyTurn(G, helpers) {
  stageMidBattle(G, helpers);
  place(G, 'Captain Morvain', 6, 4, { hp: 35 });
  place(G, 'Bram', 5, 4, { hp: 18, shield: 0 });
  place(G, 'Mog', 7, 3, { hp: 21, burning: 1 });
  setQueue(G, ['Captain Morvain', 'Fen', 'Odile', 'Pik', 'Sella', 'Mog', 'Bram', 'Vex', 'Rask', 'Tarn']);
  const captain = byName(G, 'Captain Morvain');
  const bram = byName(G, 'Bram');
  G.mode = 'select';
  G.reach = null;
  G.hover = { x: bram.x, y: bram.y };
  G.cursor = { x: bram.x, y: bram.y };
  G.forecast = helpers.forecastAttack(G.board, G.units, captain, bram);
  helpers.logLine('Captain Morvain goes for Bram!', '#ff8a7a');
  helpers.logLine('Pik missed Fen (88 vs 79): Fen slipped aside.', '#9fb8d8');
  helpers.showBanner('Captain Morvain acts', 'Gloom Captain — raider turn, forecast shown', '#ff8a7a');
  G.banner.until = G.time + 99;
  floater(G, bram, '-8', '#ff6b5e', true);
  floater(G, byName(G, 'Fen'), 'MISS', '#cfe6ff', true);
}

function stageVictory(G, helpers) {
  stageMidBattle(G, helpers);
  for (const foe of G.units.filter((u) => u.team === 'foe')) {
    foe.alive = false;
    foe.hp = 0;
  }
  place(G, 'Bram', 6, 4, { hp: 24, shield: 4 });
  place(G, 'Sella', 5, 2, { hp: 22 });
  place(G, 'Odile', 5, 6, { hp: 15 });
  place(G, 'Fen', 7, 5, { hp: 19 });
  G.beaconCharges = 3;
  G.round = 5;
  G.stats = { damageDealt: 118, damageTaken: 37, heroesDown: 0, foesDown: 6 };
  setQueue(G, ['Bram', 'Fen', 'Sella', 'Odile']);
  G.screen = 'over';
  G.banner = null;
  G.forecast = null;
  G.result = {
    won: true,
    reason: 'The lantern blazes and the gloom breaks.',
    grade: 'S',
    rounds: 5,
    heroesStanding: 4,
    mapName: 'Lantern Hollow',
    hasNext: true,
  };
  helpers.logLine('The lantern blazes and the gloom breaks.', '#8dff9a');
}
