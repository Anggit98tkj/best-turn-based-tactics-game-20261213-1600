// input.js — mouse and keyboard. Clicks land on buttons first, then the
// board: a blue tile moves, a red raider is struck, ability mode aims the
// ability. Hovering previews the forecast, including from a move tile.

import { VIEW, pixelToTile } from './config.js';
import { unitAt } from './map.js';
import { classOf } from './units.js';
import { attackableFoes, canAttackFrom } from './pathfinding.js';
import { forecastAttack } from './combat.js';
import { unlockAudio } from './audio.js';

export function attachInput(canvas, G, actions) {
  function eventPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (VIEW.width / rect.width),
      y: (event.clientY - rect.top) * (VIEW.height / rect.height),
    };
  }

  function buttonAt(point) {
    for (let i = G.buttons.length - 1; i >= 0; i--) {
      const button = G.buttons[i];
      if (point.x >= button.x && point.x <= button.x + button.w &&
          point.y >= button.y && point.y <= button.y + button.h) {
        return button;
      }
    }
    return null;
  }

  function refreshHoverForecast() {
    actions.updateForecast();
    if (G.forecast) return;
    const unit = G.units.find((u) => u.id === G.activeId);
    if (!unit || unit.team !== 'hero' || unit.actedAction || !G.hover) return;
    // Hovering a move tile previews the best strike available from there.
    if (G.mode === 'select' && G.reach && !unit.moved) {
      const tile = G.reach.tiles.find((t) => t.x === G.hover.x && t.y === G.hover.y);
      if (tile && (tile.x !== unit.x || tile.y !== unit.y)) {
        const foes = attackableFoes(G.board, G.units, unit, tile.x, tile.y);
        if (foes.length) {
          foes.sort((a, b) => a.hp - b.hp);
          G.forecast = forecastAttack(G.board, G.units, unit, foes[0], tile.x, tile.y);
        }
      }
    }
  }

  function boardClick(tile) {
    if (!actions.heroCanAct()) return;
    const unit = G.units.find((u) => u.id === G.activeId);
    if (!unit) return;
    const occupant = unitAt(G.units, tile.x, tile.y);

    if (G.mode === 'ability') {
      if (actions.tryAbilityAt(tile.x, tile.y)) return;
      G.mode = 'select';
      return;
    }
    if (occupant && occupant.team === 'foe' && !unit.actedAction) {
      if (canAttackFrom(G.board, unit, unit.x, unit.y, occupant)) {
        actions.tryAttack(occupant);
        return;
      }
    }
    if (G.mode === 'attack') {
      G.mode = 'select';
      return;
    }
    if (occupant && occupant.id === unit.id) {
      const abilityKey = classOf(unit).ability;
      if (abilityKey && !unit.actedAction && unit.cooldown === 0) {
        actions.handleButton('ability');
      }
      return;
    }
    actions.tryMoveTo(tile.x, tile.y);
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = eventPoint(event);
    const tile = pixelToTile(point.x, point.y);
    if (tile) {
      G.hover = tile;
      G.cursor = tile;
      refreshHoverForecast();
    } else {
      G.hover = null;
    }
    canvas.style.cursor = buttonAt(point) ? 'pointer' : 'default';
  });

  canvas.addEventListener('click', (event) => {
    unlockAudio();
    const point = eventPoint(event);
    const button = buttonAt(point);
    if (button) {
      actions.handleButton(button.id);
      return;
    }
    const tile = pixelToTile(point.x, point.y);
    if (tile && G.screen === 'battle' && !G.showHelp) {
      G.cursor = tile;
      G.hover = tile;
      boardClick(tile);
      refreshHoverForecast();
    }
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    G.mode = 'select';
  });

  window.addEventListener('keydown', (event) => {
    unlockAudio();
    const key = event.key.toLowerCase();
    if (key === 'h') {
      actions.handleButton('help');
      return;
    }
    if (key === 'm') {
      actions.handleButton('sound');
      return;
    }
    if (G.screen === 'title') {
      if (key === 'enter' || key === ' ') actions.handleButton('start');
      if (key === '1') actions.handleButton('diff:story');
      if (key === '2') actions.handleButton('diff:normal');
      if (key === '3') actions.handleButton('diff:hard');
      return;
    }
    if (G.screen === 'over') {
      if (key === 'enter') actions.handleButton(G.result && G.result.hasNext ? 'next' : 'restart');
      if (key === 'r') actions.handleButton('restart');
      return;
    }
    if (G.showHelp) {
      if (key === 'escape') actions.handleButton('help');
      return;
    }
    const moves = {
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
    };
    if (moves[key]) {
      event.preventDefault();
      const [dx, dy] = moves[key];
      G.cursor = {
        x: Math.max(0, Math.min(VIEW.cols - 1, G.cursor.x + dx)),
        y: Math.max(0, Math.min(VIEW.rows - 1, G.cursor.y + dy)),
      };
      G.hover = { x: G.cursor.x, y: G.cursor.y };
      refreshHoverForecast();
      return;
    }
    if (key === 'enter') {
      boardClick({ x: G.cursor.x, y: G.cursor.y });
      refreshHoverForecast();
    } else if (key === ' ') {
      event.preventDefault();
      actions.endActivationNow();
    } else if (key === 'tab') {
      event.preventDefault();
      actions.cycleHeroTarget();
    } else if (key === 'escape') {
      G.mode = 'select';
      refreshHoverForecast();
    } else if (key === 'q') {
      actions.handleButton('attack');
    } else if (key === 'e') {
      actions.handleButton('ability');
    } else if (key === 'r') {
      actions.handleButton('restart');
    }
  });
}
