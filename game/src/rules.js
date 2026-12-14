// Turn rules. The one idea, done deeply: WEIGHT IS A WEAPON.
// LIGHT dodges lunges, HEAVY shoves enemies two tiles into scree, thorn and ice,
// and every gear answer, ration, stone and the relic itself adds weight you must choose to carry.
// Enemies telegraph their next intent (! strike, >> lunge, G guard) before you act, so an
// ordinary encounter is a readable choice: brace the strike, sidestep the lunge, shove the guard.
import { buildWorld, W, H } from './world.js';

const PATTERNS = {
  goat: ['lunge', 'strike', 'guard'], marmot: ['guard', 'strike', 'guard'],
  wolf: ['strike', 'lunge', 'strike'], raven: ['strike', 'guard', 'lunge'],
  beast: ['guard', 'lunge', 'strike'],
};
export const INTENT_MARK = { strike: '!', lunge: '>>', guard: 'G' };
export const INTENT_ANSWER = {
  strike: 'BRACE [B] halves it, or step away',
  lunge: 'SIDESTEP: move any tile (HEAVY cannot dodge)',
  guard: 'SHOVE [H]: strikes bounce off, shoves hurt double',
};

export function createGame(seed = 7) {
  const world = buildWorld(seed);
  const start = world.regions[0].entry;
  const state = {
    world, seed, region: 1, x: start.x + 1, y: start.y, face: { dx: 1, dy: 0 },
    hp: 22, maxHp: 22, breath: 8, maxBreath: 10, turn: 0, movedLast: false, braced: false,
    pack: [
      { id: 'ration-a', name: 'ration', glyph: '%', weight: 1, kind: 'food', use: 'eat: +6 HP, -1 weight' },
      { id: 'ration-b', name: 'ration', glyph: '%', weight: 1, kind: 'food', use: 'eat: +6 HP, -1 weight' },
      { id: 'stone-a', name: 'throwing stone', glyph: 'o', weight: 1, kind: 'stone', use: 'throw up to 4 tiles' },
      { id: 'stone-b', name: 'throwing stone', glyph: 'o', weight: 1, kind: 'stone', use: 'throw up to 4 tiles' },
    ],
    droppedPack: null, questDone: false, returning: false, over: null,
    kills: 0, shoves: 0, log: [],
  };
  say(state, 'The mountain calls. ' + world.quest.label + '.');
  say(state, world.clue);
  say(state, 'Arrows/WASD move. F strike, B brace, H shove, T throw, G grab, E eat, X drop heaviest, P drop pack, . rest.');
  refreshIntents(state);
  return state;
}
export function say(state, text) { state.log.push(text); if (state.log.length > 40) state.log.shift(); }
export const regionOf = (s) => s.world.regions[s.region - 1];
export const weightOf = (s) => s.pack.reduce((a, i) => a + i.weight, 0);
export const tierOf = (s) => { const w = weightOf(s); return w <= 6 ? 'LIGHT' : w <= 11 ? 'LADEN' : 'HEAVY'; };
export const hasGear = (s, id) => s.pack.some((i) => i.id === id);
export const enemiesHere = (s) => s.world.enemies.filter((e) => e.alive && e.region === s.region);
export const itemHere = (s) => s.world.items.find((i) => !i.taken && i.region === s.region && i.x === s.x && i.y === s.y);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export function tileAt(s, x, y, region = s.region) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return s.world.regions[region - 1].grid[y][x];
}
export function passable(s, x, y, forEnemy = false) {
  const t = tileAt(s, x, y);
  if (t === '#' || t === 'T') return false;
  if (t === ':') return !forEnemy && hasGear(s, 'rope');
  return true;
}
function refreshIntents(s) {
  for (const e of s.world.enemies) if (e.alive) e.intent = PATTERNS[e.kind][(e.phase + s.turn) % 3];
}
function targetEnemy(s) {
  const faced = enemiesHere(s).find((e) => e.x === s.x + s.face.dx && e.y === s.y + s.face.dy);
  if (faced) return faced;
  return enemiesHere(s).filter((e) => dist(e, s) === 1).sort((a, b) => a.hp - b.hp)[0] || null;
}
function hurtPlayer(s, dmg, why) {
  if (s.braced) dmg = Math.floor(dmg / 2);
  s.hp -= dmg;
  say(s, why + ' You take ' + dmg + ' damage' + (s.braced ? ' (braced)' : '') + '. HP ' + Math.max(0, s.hp) + '/' + s.maxHp + '.');
  if (s.hp <= 0) endRun(s, false, 'You died in Region ' + s.region + ' (' + regionOf(s).name + '), carrying weight ' + weightOf(s) + '.');
}
function hurtEnemy(s, e, dmg, why) {
  e.hp -= dmg;
  say(s, why + ' ' + e.name + ' takes ' + dmg + ' (HP ' + Math.max(0, e.hp) + '/' + e.maxHp + ').');
  if (e.hp <= 0 && e.alive) {
    e.alive = false; s.kills++;
    say(s, e.name + ' is driven off. It drops a ration where it fell.');
    s.world.items.push({ id: 'drop' + e.id, name: 'ration', glyph: '%', weight: 1, kind: 'food', region: s.region, use: 'eat: +6 HP, -1 weight', x: e.x, y: e.y, taken: false });
    if (e.kind === 'beast') completeQuest(s, 'The GREAT BEAST crashes down the scree and is gone. Quest done: walk home to Region 1.');
  }
}
function completeQuest(s, text) {
  if (s.questDone) return;
  s.questDone = true; s.returning = true;
  say(s, text);
  say(s, 'THE PASS TURNS: storm rises behind you. Streams freeze to ice, loose scree spreads, and fresh hunters enter every region. The way back is not the way you came.');
  for (const region of s.world.regions) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (region.grid[y][x] === '~') region.grid[y][x] = '=';
      else if (region.grid[y][x] === '.' && (x * 7 + y * 13 + region.index) % 11 === 0) region.grid[y][x] = '^';
    }
    if (region.index < 8) {
      s.world.enemies.push({
        kind: 'wolf', glyph: 'w', name: 'storm wolf', hp: 5, maxHp: 5, dmg: 2,
        id: 'storm' + region.index, region: region.index + 1,
        x: region.exit.x - 1, y: region.exit.y, intent: 'lunge', alive: true, phase: 1,
      });
    }
  }
}
function endRun(s, won, text) {
  if (s.over) return;
  s.over = { won, text, turns: s.turn, hp: Math.max(0, s.hp), weight: weightOf(s), tier: tierOf(s), kills: s.kills, shoves: s.shoves };
  say(s, (won ? 'RUN COMPLETE. ' : 'RUN OVER. ') + text);
}
function terrainCost(s, t) {
  if (t === '*') { if (!hasGear(s, 'cloak')) hurtPlayer(s, 1, 'Thorn tears at you.'); else say(s, 'Your wind cloak turns the thorn.'); }
  if (t === '^') { if (!hasGear(s, 'crampons')) hurtPlayer(s, 1, 'Scree slides underfoot.'); else say(s, 'Crampons bite the scree. Safe.'); }
  if (t === '~') { s.breath = Math.max(0, s.breath - 2); say(s, 'Icy stream: breath -2.'); }
  if (t === '=') {
    if (hasGear(s, 'crampons')) say(s, 'Crampons grip the ice. Safe crossing.');
    else { hurtPlayer(s, 1, 'You slip on ice without crampons.'); s.breath = Math.max(0, s.breath - 1); }
  }
  if (t === ':') { s.breath = Math.max(0, s.breath - 1); say(s, 'Rope in hand, you cross the cliff band. Breath -1.'); }
}
function movePlayer(s, dx, dy) {
  s.face = { dx, dy };
  const nx = s.x + dx, ny = s.y + dy;
  const foe = enemiesHere(s).find((e) => e.x === nx && e.y === ny);
  if (foe) { strike(s, foe); return true; }
  if (!passable(s, nx, ny)) {
    say(s, tileAt(s, nx, ny) === ':' ? 'A cliff band. Rope (Region 4) crosses anywhere; the scree gap is the hard way.' : 'Rock blocks you.');
    return false;
  }
  s.x = nx; s.y = ny; s.movedLast = true;
  if (tierOf(s) === 'HEAVY' && s.turn % 3 === 2) { s.breath = Math.max(0, s.breath - 1); }
  terrainCost(s, tileAt(s, nx, ny));
  const t = tileAt(s, nx, ny);
  if (t === '>' && s.region < 9) {
    s.region++; const e = regionOf(s).entry; s.x = e.x + 1; s.y = e.y;
    say(s, 'Region ' + s.region + '/9: ' + regionOf(s).name + (s.region === 7 && !hasGear(s, 'lantern') ? '. Dark: you see only a few tiles without a lantern.' : '.'));
  } else if (t === '<') {
    if (s.region === 1) {
      if (s.questDone) endRun(s, true, 'You walk out of the pass alive. Quest complete: ' + s.world.quest.label + '.');
      else say(s, 'The trail home. Your quest is not done: ' + s.world.quest.verb + '.');
    } else {
      s.region--; const e = regionOf(s).exit; s.x = e.x - 1; s.y = e.y;
      say(s, 'Back in Region ' + s.region + '/9: ' + regionOf(s).name + (s.returning ? ' (storm changed)' : '') + '.');
    }
  } else if (t === '&' && s.world.questKind === 'curse') {
    s.pack.push({ id: 'ash', name: 'curse ash', glyph: 'a', weight: 2, kind: 'quest', use: 'proof the curse is broken' });
    regionOf(s).grid[ny][nx] = '.';
    completeQuest(s, 'You break the curse at the shrine and take its ash (weight +2). Quest done: walk home to Region 1.');
  } else if (t === 'R') {
    say(s, 'The SUN RELIC (weight 4) is here. Press G to lift it. Your weight now: ' + weightOf(s) + ' (' + tierOf(s) + ').');
  }
  const item = itemHere(s);
  if (item) say(s, 'Underfoot: ' + item.name + ' (weight ' + item.weight + ', ' + item.use + '). G grabs it, walking on leaves it.');
  if (s.droppedPack && s.droppedPack.region === s.region && s.droppedPack.x === s.x && s.droppedPack.y === s.y) {
    say(s, 'Your dropped pack is here. G takes it back.');
  }
  return true;
}
function strike(s, foe) {
  foe = foe || targetEnemy(s);
  if (!foe) { say(s, 'No enemy beside you to strike.'); return false; }
  if (foe.intent === 'guard') say(s, 'Your strike bounces off the guarding ' + foe.name + '. Shove [H] was the answer.');
  else hurtEnemy(s, foe, 4, 'You strike.');
  return true;
}
function shove(s) {
  const foe = targetEnemy(s);
  if (!foe) { say(s, 'No enemy beside you to shove.'); return false; }
  if (s.breath < 2) { say(s, 'Too winded to shove (breath ' + s.breath + '/2). Brace or rest to recover.'); return false; }
  s.breath -= 2; s.shoves++;
  const dx = Math.sign(foe.x - s.x), dy = Math.sign(foe.y - s.y);
  const push = tierOf(s) === 'HEAVY' ? 2 : 1;
  let dmg = foe.intent === 'guard' ? 4 : 2;
  if (tierOf(s) === 'HEAVY') dmg += 1;
  let landed = { x: foe.x, y: foe.y };
  for (let i = 0; i < push; i++) {
    const nx = landed.x + dx, ny = landed.y + dy, t = tileAt(s, nx, ny);
    if (t === '#' || t === 'T') { dmg += 2; say(s, 'It slams into rock.'); break; }
    landed = { x: nx, y: ny };
    if (t === '^' || t === '*') dmg += 3;
    if (t === '=') { dmg += 2; const sx = nx + dx, sy = ny + dy; if (passable(s, sx, sy, true)) landed = { x: sx, y: sy }; }
    if (t === ':') dmg += 6;
    if (t === '~') dmg += 1;
  }
  foe.x = landed.x; foe.y = landed.y;
  hurtEnemy(s, foe, dmg, 'You shove with your whole pack (' + tierOf(s) + ', weight ' + weightOf(s) + ') into ' + tileAt(s, landed.x, landed.y) + '.');
  return true;
}
function grab(s) {
  if (tileAt(s, s.x, s.y) === 'R' && s.world.questKind === 'relic' && !s.questDone) {
    s.pack.push({ id: 'relic', name: 'SUN RELIC', glyph: 'R', weight: 4, kind: 'quest', use: 'carry it home' });
    regionOf(s).grid[s.y][s.x] = '.';
    completeQuest(s, 'You lift the SUN RELIC (weight +4, now ' + weightOf(s) + ' ' + tierOf(s) + '). Quest done: carry it home to Region 1.');
    return true;
  }
  if (s.droppedPack && s.droppedPack.region === s.region && s.droppedPack.x === s.x && s.droppedPack.y === s.y) {
    s.pack.push(...s.droppedPack.items); s.droppedPack = null;
    say(s, 'Pack back on. Weight ' + weightOf(s) + ' (' + tierOf(s) + ').');
    return true;
  }
  const item = itemHere(s);
  if (!item) { say(s, 'Nothing here to grab.'); return false; }
  item.taken = true; s.pack.push(item);
  say(s, 'Grabbed ' + item.name + ' (+' + item.weight + ' weight, now ' + weightOf(s) + ' ' + tierOf(s) + '): ' + item.use + '.');
  return true;
}
function enemyTurn(s) {
  for (const e of enemiesHere(s)) {
    if (!e.alive || s.over) continue;
    const d = dist(e, s);
    if (d > 5) continue;
    if (e.intent === 'lunge' && d <= 2) {
      const dodges = hasGear(s, 'cloak') || tierOf(s) === 'LIGHT' || (s.movedLast && tierOf(s) !== 'HEAVY');
      if (dodges) say(s, e.name + ' lunges where you were and misses. ' + (tierOf(s) === 'LIGHT' ? 'LIGHT feet.' : 'You sidestepped.'));
      else hurtPlayer(s, e.dmg + 1, e.name + ' lunges into you' + (tierOf(s) === 'HEAVY' ? ': too HEAVY to dodge' : '') + '.');
      stepToward(s, e); continue;
    }
    if (d === 1) {
      if (e.intent === 'guard') say(s, e.name + ' guards, waiting. Shove it or throw a stone.');
      else {
        hurtPlayer(s, e.dmg, e.name + ' strikes.');
        if (e.kind === 'raven' && s.pack.some((i) => i.kind === 'food')) {
          const i = s.pack.findIndex((p) => p.kind === 'food');
          say(s, 'The raven snatches your ' + s.pack[i].name + ' (weight -1).');
          s.pack.splice(i, 1);
        }
      }
    } else stepToward(s, e);
  }
}
function stepToward(s, e) {
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy }))
    .filter((p) => passable(s, p.x, p.y, true) && !(p.x === s.x && p.y === s.y)
      && !enemiesHere(s).some((o) => o !== e && o.x === p.x && o.y === p.y))
    .sort((a, b) => dist(a, s) - dist(b, s));
  if (options[0] && dist(options[0], s) < dist(e, s)) { e.x = options[0].x; e.y = options[0].y; }
}
export function act(s, action) {
  if (s.over) return s;
  s.braced = false; s.movedLast = false;
  let used = false;
  if (action.type === 'move') used = movePlayer(s, action.dx, action.dy);
  else if (action.type === 'strike') used = strike(s);
  else if (action.type === 'shove') used = shove(s);
  else if (action.type === 'grab') used = grab(s);
  else if (action.type === 'brace') { s.braced = true; s.breath = Math.min(s.maxBreath, s.breath + 3); say(s, 'You brace behind your pack. Breath +3, next hit halved.'); used = true; }
  else if (action.type === 'rest') { s.breath = Math.min(s.maxBreath, s.breath + 2); say(s, 'You catch your breath. +2.'); used = true; }
  else if (action.type === 'eat') {
    const i = s.pack.findIndex((p) => p.kind === 'food');
    if (i < 0) say(s, 'No ration to eat.');
    else { s.pack.splice(i, 1); s.hp = Math.min(s.maxHp, s.hp + 6); say(s, 'You eat a ration: +6 HP, weight now ' + weightOf(s) + ' (' + tierOf(s) + ').'); used = true; }
  } else if (action.type === 'throw') {
    const i = s.pack.findIndex((p) => p.kind === 'stone');
    const foe = enemiesHere(s).filter((e) => dist(e, s) <= 4).sort((a, b) => dist(a, s) - dist(b, s))[0];
    if (i < 0) say(s, 'No stone to throw.');
    else if (!foe) say(s, 'No enemy within 4 tiles to throw at.');
    else { s.pack.splice(i, 1); hurtEnemy(s, foe, foe.intent === 'guard' ? 2 : 3, 'You throw a stone (weight -1).'); used = true; }
  } else if (action.type === 'dropHeaviest') {
    const sorted = [...s.pack].filter((p) => p.kind !== 'quest').sort((a, b) => b.weight - a.weight);
    if (!sorted[0]) say(s, 'Nothing you can drop.');
    else {
      const item = sorted[0];
      s.pack.splice(s.pack.indexOf(item), 1);
      s.world.items.push({ ...item, id: item.id + '-d' + s.turn, region: s.region, x: s.x, y: s.y, taken: false });
      say(s, 'You drop the ' + item.name + '. Weight ' + weightOf(s) + ' (' + tierOf(s) + '). G picks it back up here.');
      used = true;
    }
  } else if (action.type === 'dropPack') {
    if (s.droppedPack) say(s, 'Your pack is already dropped in Region ' + s.droppedPack.region + '.');
    else if (!s.pack.length) say(s, 'You carry nothing.');
    else {
      s.droppedPack = { region: s.region, x: s.x, y: s.y, items: s.pack };
      s.pack = [];
      say(s, 'Pack dropped. Weight 0 (LIGHT): lunges miss, but no gear helps you until you return for it.');
      used = true;
    }
  }
  if (!used) return s;
  s.turn++;
  if (s.returning && s.turn % 12 === 0 && !hasGear(s, 'cloak') && !s.over) {
    s.breath = Math.max(0, s.breath - 1);
    say(s, 'Storm gust shoves at you. Breath -1 (a wind cloak would turn it).');
  }
  if (!s.over) enemyTurn(s);
  refreshIntents(s);
  return s;
}
