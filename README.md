[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Anggit98tkj/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Anggit98tkj/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Bounty page: [make.fun bounty best turn based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# Lanternfall Tactics

A complete turn based tactics game in the browser. Four lantern wardens hold a
12 by 9 grid against six gloom raiders. Units act one at a time in initiative
order shown as chips across the top. Every activation is one move plus one
strike or ability, in any order, and every strike shows a damage forecast
first: hit chance, damage, crit, the exact reasons behind the numbers, and
the counterattack coming back. When a shot misses, the battle log says why.

## How a battle plays

Blue tiles are the active hero movement range, with a path preview to the
hovered tile. Red outlines mark raiders inside weapon range. Hovering any
raider paints the tiles it threatens, and hovering a move tile previews the
best strike available from there, so positioning is a choice you can read.

Terrain changes the plan. Pinewood and standing stones give cover and
pinewood blocks sight through it. High ground adds hit, damage and bow range.
Marsh is slow, softens a mired target, and punishes anyone shoved into it.
Ruined walls block movement and sight. The lantern beacon is the second way
to win: end three hero activations standing on it and the gloom breaks, with
lantern light mending the holder each time. Rout every raider instead if you
prefer. Lose all four heroes and the lantern goes out.

## The squad and the raiders

Bram the Warden is a shield tank whose hits shove raiders back and whose
Bulwark shields himself and adjacent allies. Sella the Longbow shoots from
range two to four and marks prey so the whole squad hits it harder. Odile the
Ember Sage scorches a three by three patch with Ember Nova and leaves raiders
burning. Fen the Shade Scout shadowsteps through anything and crits on the
next hit, and flanking with an ally adds hit and damage for everyone.

Against them: a horned Brute, spear Skirmishers who strike from two tiles, a
Hexer cursing from the treeline, a wasp riding Stinger who hunts the wounded,
and Captain Morvain, whose aura strengthens nearby raiders. The raider AI
scores every reachable tile against every hero, values kills and wounded
targets, takes cover and high ground, keeps ranged units at distance, and
shows its forecast before it strikes.

Two maps, Lantern Hollow and Ember Ford, three difficulties, a victory grade
with rounds taken and heroes standing, synthesized sound with a mute toggle,
and a seeded random stream so a seed in the address replays the same battle.
All art is drawn in code on canvas. No network, no external assets.

## Play

Run the local server, then open the address it prints:

    node serve.ts

Then visit http://localhost:8080 in a desktop browser. Pick a difficulty and
begin. The game also runs from any static file server pointed at the game
folder.

## Controls

Mouse: click a blue tile to move, click a red outlined raider to strike,
click Attack or the ability button to aim, right click or Esc to cancel.
Keyboard: arrows or WASD move the cursor, Enter confirms, Tab jumps to the
next target in range, Q aims an attack, E uses the ability, Space ends the
activation, H opens help, M mutes, R restarts the map.

## Screenshots

![Mid battle with move range, marked prey and the damage forecast](screenshots/1-cover.jpg)
![Ember Nova aimed at a bunched raider group](screenshots/2-ember-nova.jpg)
![The raider turn with its forecast shown before the strike](screenshots/3-raider-turn.jpg)
![Victory screen with grade, rounds and heroes standing](screenshots/4-victory.jpg)

## Files

game/index.html is the page. game/src holds one module per job: config for
the tuning tables and maps, random for the seeded stream, map for terrain
and sight lines, units for fighter state, pathfinding for movement range and
attack footprints, combat for forecasts and resolution, ai for raider plans,
render for the board and panels, render-units for the figures, input for mouse
and keyboard, audio for synthesized sound, shots for staged screenshot
scenes, and main for state, the initiative queue and activation flow.
main.ts copies game and screenshots to the output and writes the dossier.
serve.ts is the local server. shoot.mjs recaptures the screenshots in
headless Chrome using shots.json.

## License

MIT. See the LICENSE file.
