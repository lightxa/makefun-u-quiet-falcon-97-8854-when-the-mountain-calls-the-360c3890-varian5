// Screenshot scenes (?shot=encounter|quest|return|outcome) and the autopilot that plays the
// real rules to reach them, so every frame is the game itself at a real moment of a run.
import { createGame, act, enemiesHere, itemHere, passable, tileAt, weightOf, hasGear } from './rules.js';
import { W, H } from './world.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function pathStep(s, goal, ignoreBlocked = false) {
  const key = (x, y) => y * W + x;
  const cost = new Map([[key(s.x, s.y), 0]]), prev = new Map();
  const queue = [{ x: s.x, y: s.y, c: 0 }];
  const blocked = ignoreBlocked ? new Set() : new Set(enemiesHere(s).map((e) => key(e.x, e.y)));
  while (queue.length) {
    queue.sort((a, b) => a.c - b.c);
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) {
      let node = cur, first = null;
      while (prev.has(key(node.x, node.y))) { first = node; node = prev.get(key(node.x, node.y)); }
      return first ? { dx: first.x - s.x, dy: first.y - s.y } : null;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || !passable(s, nx, ny)) continue;
      if (blocked.has(key(nx, ny)) && !(nx === goal.x && ny === goal.y)) continue;
      const t = tileAt(s, nx, ny);
      let step = 1;
      if (t === '^' || t === '*') step += hasGear(s, 'crampons') || hasGear(s, 'cloak') ? 1 : 6;
      if (t === '=') step += hasGear(s, 'crampons') ? 0 : 6;
      if (t === '~' || t === ':') step += 3;
      const c = cur.c + step;
      if (c < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), c); prev.set(key(nx, ny), cur); queue.push({ x: nx, y: ny, c });
      }
    }
  }
  return null;
}
function findTile(s, ch) {
  const grid = s.world.regions[s.region - 1].grid;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === ch) return { x, y };
  return null;
}
export function autopilotStep(s) {
  if (s.over) return;
  const near = enemiesHere(s).filter((e) => Math.abs(e.x - s.x) + Math.abs(e.y - s.y) === 1)
    .sort((a, b) => a.hp - b.hp)[0];
  if (s.hp <= 10 && s.pack.some((i) => i.kind === 'food')) return act(s, { type: 'eat' });
  if (tileAt(s, s.x, s.y) === 'R') return act(s, { type: 'grab' });
  const item = itemHere(s);
  if (item && (item.kind === 'gear' || weightOf(s) < 10)) return act(s, { type: 'grab' });
  if (weightOf(s) >= 13 && s.pack.some((i) => i.kind === 'stone')) return act(s, { type: 'dropHeaviest' });
  if (near) {
    s.face = { dx: Math.sign(near.x - s.x), dy: Math.sign(near.y - s.y) };
    if (near.intent === 'guard') return act(s, s.breath >= 2 ? { type: 'shove' } : { type: 'brace' });
    if (near.intent === 'lunge' && s.hp <= 9) {
      const side = DIRS.map(([dx, dy]) => ({ dx, dy }))
        .find((d) => passable(s, s.x + d.dx, s.y + d.dy) && !enemiesHere(s).some((e) => e.x === s.x + d.dx && e.y === s.y + d.dy)
          && Math.abs(s.x + d.dx - near.x) + Math.abs(s.y + d.dy - near.y) > 1);
      if (side) return act(s, { type: 'move', ...side });
      return act(s, { type: 'strike' });
    }
    return act(s, s.hp <= 7 ? { type: 'brace' } : { type: 'strike' });
  }
  const close = enemiesHere(s).filter((e) => Math.abs(e.x - s.x) + Math.abs(e.y - s.y) === 2)[0];
  if (close) {
    if (close.intent === 'guard' && s.pack.some((i) => i.kind === 'stone')) return act(s, { type: 'throw' });
    const step = pathStep(s, close, true);
    if (step) return act(s, { type: 'move', ...step });
  }
  let goal;
  if (!s.questDone) {
    goal = s.region < 9 ? findTile(s, '>') : (s.world.questKind === 'beast'
      ? enemiesHere(s).find((e) => e.kind === 'beast') : s.world.shrine);
  } else goal = findTile(s, '<');
  if (!goal) return act(s, { type: 'rest' });
  // If an enemy blocks the only corridor, path through it: stepping into it is a strike.
  const step = pathStep(s, goal) || pathStep(s, goal, true);
  if (!step) {
    const foe = enemiesHere(s).sort((a, b) => (Math.abs(a.x - s.x) + Math.abs(a.y - s.y)) - (Math.abs(b.x - s.x) + Math.abs(b.y - s.y)))[0];
    if (foe && Math.abs(foe.x - s.x) + Math.abs(foe.y - s.y) <= 4 && s.pack.some((i) => i.kind === 'stone')) return act(s, { type: 'throw' });
    return act(s, { type: 'rest' });
  }
  return act(s, { type: 'move', ...step });
}
export function playUntil(s, done, limit = 4000) {
  for (let i = 0; i < limit && !s.over && !done(s); i++) autopilotStep(s);
  return s;
}
export function stageShot(name, seed = 18) {
  const s = createGame(seed);
  if (name === 'quest') { playUntil(s, (g) => g.region >= 2, 300); return s; }
  if (name === 'encounter') {
    playUntil(s, (g) => g.region >= 4 && enemiesHere(g).some((e) => Math.abs(e.x - g.x) + Math.abs(e.y - g.y) <= 2), 1500);
    for (let i = 0; i < 6 && !s.over; i++) {
      const near = enemiesHere(s).some((e) => Math.abs(e.x - s.x) + Math.abs(e.y - s.y) <= 2 && e.intent === 'guard');
      if (near) break;
      act(s, { type: 'rest' });
    }
    return s;
  }
  if (name === 'return') { playUntil(s, (g) => g.questDone && g.region <= 6, 4000); return s; }
  if (name === 'outcome') { playUntil(s, () => false, 6000); return s; }
  return s;
}
