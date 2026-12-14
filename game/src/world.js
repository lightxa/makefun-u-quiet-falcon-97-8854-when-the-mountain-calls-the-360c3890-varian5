// World generation: one seeded pass of nine connected regions, one quest, one true clue,
// and gear placed before the danger it answers. Pure data, no DOM, so node can test it.
import { makeRng } from './rng.js';

export const W = 30, H = 17, REGIONS = 9;
export const REGION_NAMES = [
  'Trailhead Pines', 'Goat Steps', 'Lantern Hollow', 'Wind Shelf', 'The Ice Teeth',
  'Marmot Burrows', 'The Dark Cleft', 'Ropefall Drop', 'The High Shrine',
];
export const QUESTS = {
  relic: { label: 'RECOVER THE SUN RELIC', verb: 'lift the relic in Region 9, then carry it home to Region 1' },
  curse: { label: 'BREAK THE HIGH CURSE', verb: 'reach the shrine in Region 9, break the curse, then walk home' },
  beast: { label: 'DRIVE OUT THE GREAT BEAST', verb: 'drive the beast from Region 9, then walk home' },
};
const CLUES = {
  relic: 'CLUE (true): the relic waits in Region 9 and weighs 4. Shed weight before you lift it, or let its heft power your shoves home.',
  curse: 'CLUE (true): the curse shrine stands in Region 9. Lantern light from Region 3 keeps the Dark Cleft (7) readable; rope answers Ropefall (8).',
  beast: 'CLUE (true): the beast dens in Region 9 and GUARDS against strikes. Shove it toward scree; crampons (Region 2) cross the Ice Teeth (5).',
};
// Gear is heavy on purpose: carrying every answer makes you HEAVY, which is a choice, not a default.
export const GEAR = [
  { id: 'crampons', name: 'crampons', glyph: 'c', weight: 2, region: 2, use: 'ice is safe to cross' },
  { id: 'lantern', name: 'lantern', glyph: 'L', weight: 2, region: 3, use: 'see the whole Dark Cleft' },
  { id: 'rope', name: 'rope', glyph: 'r', weight: 3, region: 4, use: 'cross Ropefall cliffs anywhere' },
  { id: 'cloak', name: 'wind cloak', glyph: 'k', weight: 1, region: 6, use: 'lunges and storm gusts miss you' },
];
const ENEMY_KINDS = [
  { kind: 'goat', glyph: 'g', name: 'ridge goat', hp: 4, dmg: 2 },
  { kind: 'marmot', glyph: 'm', name: 'stone marmot', hp: 5, dmg: 1 },
  { kind: 'wolf', glyph: 'w', name: 'pass wolf', hp: 5, dmg: 2 },
  { kind: 'raven', glyph: 'v', name: 'thief raven', hp: 3, dmg: 1 },
];

function carveRegion(rng, index) {
  const grid = Array.from({ length: H }, () => Array(W).fill('#'));
  let y = rng.int(6, 10);
  const path = [];
  for (let x = 1; x < W - 1; x++) {
    y = Math.max(2, Math.min(H - 3, y + rng.int(-1, 1)));
    path.push({ x, y });
    for (let dy = -1; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
      if (rng.chance(0.82)) grid[y + dy][Math.min(W - 2, x + dx)] = '.';
    }
    grid[y][x] = '.';
  }
  // Side pockets so fights have room to sidestep, brace and shove.
  for (let i = 0; i < 7; i++) {
    const cx = rng.int(3, W - 4), cy = rng.int(2, H - 3);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= 3 && rng.chance(0.8)) grid[cy + dy][cx + dx] = '.';
    }
  }
  const entry = { x: 1, y: path[0].y }, exit = { x: W - 2, y: path[path.length - 1].y };
  grid[entry.y][entry.x] = '<';
  if (index < REGIONS - 1) grid[exit.y][exit.x] = '>';
  // Terrain that makes position matter: scree and thorn hurt, streams drain breath.
  const hazard = index === 4 ? '=' : index % 3 === 0 ? '^' : index % 3 === 1 ? '*' : '~';
  for (const p of path) if (p.x > 5 && p.x < W - 6 && rng.chance(0.16)) grid[p.y][p.x] = hazard;
  for (let i = 0; i < 26; i++) {
    const x = rng.int(1, W - 2), yy = rng.int(1, H - 2);
    if (grid[yy][x] === '.') grid[yy][x] = rng.pick(['.', '.', ',', '"', 'T']);
  }
  if (index === 4) for (let yy = 1; yy < H - 1; yy++) for (const x of [14, 15, 16]) if (grid[yy][x] !== '#') grid[yy][x] = '=';
  // Guarantee the pass is connected: re-carve the spine orthogonally after all scatter.
  for (let i = 0; i < path.length; i++) {
    grid[path[i].y][path[i].x] = '.';
    if (i > 0) grid[path[i - 1].y][path[i].x] = '.';
  }
  grid[entry.y][entry.x] = '<'; grid[entry.y][entry.x + 1] = '.';
  if (index < REGIONS - 1) { grid[exit.y][exit.x] = '>'; grid[exit.y][exit.x - 1] = '.'; }
  if (index === 4) for (let yy = 1; yy < H - 1; yy++) for (const x of [14, 15, 16]) if (grid[yy][x] !== '#') grid[yy][x] = '=';
  if (index === 7) { // Ropefall: a cliff band; one scree gap, or any crossing with rope.
    const gapY = path[15].y;
    for (let yy = 1; yy < H - 1; yy++) grid[yy][16] = yy === gapY ? '^' : ':';
    for (let yy = 1; yy < H - 1; yy++) { grid[yy][15] = grid[yy][15] === '#' ? '.' : grid[yy][15]; grid[yy][17] = grid[yy][17] === '#' ? '.' : grid[yy][17]; }
  }
  return { index, name: REGION_NAMES[index], grid, entry, exit, path };
}

function freeTile(rng, region, taken) {
  // Place on or beside the spine, so everything placed is reachable.
  const candidates = [];
  for (const p of region.path) for (const [dx, dy] of [[0,0],[0,1],[0,-1],[1,0],[-1,0]]) {
    const x = p.x + dx, y = p.y + dy;
    if (x > 2 && x < W - 3 && y > 0 && y < H - 1 && '.,"'.includes(region.grid[y][x])) candidates.push({ x, y });
  }
  for (let tries = 0; tries < 200 && candidates.length; tries++) {
    const at = candidates[rng.int(0, candidates.length - 1)], key = at.x + ',' + at.y;
    if (!taken.has(key)) { taken.add(key); return at; }
  }
  const p = region.path[rng.int(4, 24)]; return { x: p.x, y: p.y };
}

export function buildWorld(seed) {
  const rng = makeRng(seed * 2654435761 >>> 0);
  const questKind = ['relic', 'curse', 'beast'][Math.abs(seed) % 3];
  const regions = Array.from({ length: REGIONS }, (_, i) => carveRegion(rng, i));
  const items = [], enemies = [];
  for (const g of GEAR) {
    // Gear sits on the spine where you must decide: grab its weight, or walk past its answer.
    const region = regions[g.region - 1], at = region.path[12];
    items.push({ ...g, kind: 'gear', x: at.x, y: at.y, taken: false });
  }
  for (const r of [2, 4, 6, 8]) {
    const at = freeTile(rng, regions[r - 1], new Set());
    items.push({ id: 'ration' + r, name: 'ration', glyph: '%', weight: 1, kind: 'food', region: r, use: 'eat: +6 HP, -1 weight', x: at.x, y: at.y, taken: false });
    const st = freeTile(rng, regions[r - 1], new Set());
    items.push({ id: 'stone' + r, name: 'throwing stone', glyph: 'o', weight: 1, kind: 'stone', region: r, use: 'throw up to 4 tiles', x: st.x, y: st.y, taken: false });
  }
  regions.forEach((region, i) => {
    const count = i === 0 ? 1 : Math.min(3, 1 + Math.ceil(i / 3));
    const taken = new Set([region.entry.x + ',' + region.entry.y]);
    for (let n = 0; n < count; n++) {
      const base = ENEMY_KINDS[(i + n + rng.int(0, 1)) % ENEMY_KINDS.length];
      const at = freeTile(rng, region, taken);
      enemies.push({
        ...base, id: 'e' + i + '-' + n, region: i + 1, x: at.x, y: at.y,
        hp: base.hp + Math.floor(i / 3), maxHp: base.hp + Math.floor(i / 3),
        intent: 'strike', intentTurn: 0, alive: true, phase: rng.int(0, 2),
      });
    }
  });
  const shrine = { x: W - 4, y: regions[8].exit.y };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) regions[8].grid[shrine.y + dy][shrine.x + dx] = '.';
  regions[8].grid[shrine.y][shrine.x] = questKind === 'curse' ? '&' : questKind === 'relic' ? 'R' : '.';
  if (questKind === 'beast') {
    enemies.push({ kind: 'beast', glyph: 'B', name: 'GREAT BEAST', hp: 14, maxHp: 14, dmg: 3, id: 'beast', region: 9, x: shrine.x, y: shrine.y, intent: 'guard', intentTurn: 0, alive: true, phase: 0 });
  }
  return { seed, questKind, quest: QUESTS[questKind], clue: CLUES[questKind], regions, items, enemies, shrine };
}
