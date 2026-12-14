// Canvas rendering: big ASCII glyphs, a panel that names seed, region, quest, clue and gear,
// and the enemy intent with its answers, all readable when the screenshot is shrunk.
import { W, H } from './world.js';
import { regionOf, weightOf, tierOf, enemiesHere, hasGear, INTENT_MARK, INTENT_ANSWER } from './rules.js';

const C = {
  bg: '#101820', panel: '#18242f', ink: '#f2e8cf', dim: '#9db2c0', amber: '#ffc857',
  teal: '#4fd1c5', red: '#ff6b6b', green: '#8bd450', rock: '#5b7183', floor: '#31424f',
};
const TILE_COLOR = {
  '#': C.rock, '.': C.floor, ',': '#3d5a43', '"': '#4a6b4f', T: '#2e7d4f', '>': C.amber, '<': C.amber,
  '^': '#d9a05b', '*': '#c65d8f', '~': '#4aa3df', '=': '#bfe8ff', ':': '#8a6d4b', '&': '#c792ff', R: C.amber,
};
function wrap(ctx, text, x, y, maxW, lh, color = C.ink, font = '15px monospace') {
  ctx.font = font; ctx.fillStyle = color;
  let line = '';
  for (const word of String(text).split(' ')) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = ''; }
    line += word + ' ';
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}
function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = '#0b1118'; ctx.fillRect(x, y, w, 16);
  ctx.fillStyle = color; ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 16);
  ctx.font = 'bold 13px monospace'; ctx.fillStyle = C.ink; ctx.fillText(label, x + 6, y + 13);
}
export function draw(ctx, s) {
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, 1280, 800);
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 30px monospace'; ctx.fillStyle = C.amber;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 20, 38);
  ctx.font = 'bold 19px monospace'; ctx.fillStyle = C.teal;
  ctx.fillText('THE WEIGHT YOU CARRY', 560, 38);
  ctx.font = '15px monospace'; ctx.fillStyle = C.dim;
  ctx.fillText('Light dodges. Heavy shoves. Every answer you carry weighs something.', 20, 62);
  // Region strip: nine connected regions, home at 1, quest at 9.
  for (let i = 1; i <= 9; i++) {
    const x = 850 + (i - 1) * 45;
    ctx.fillStyle = i === s.region ? C.amber : '#223140'; ctx.fillRect(x, 14, 40, 34);
    ctx.font = 'bold 17px monospace'; ctx.fillStyle = i === s.region ? '#101820' : C.dim;
    ctx.fillText(String(i), x + 15, 38);
  }
  ctx.font = '12px monospace'; ctx.fillStyle = C.dim;
  ctx.fillText('HOME', 852, 62); ctx.fillText('QUEST', 1206, 62);

  const region = regionOf(s), cell = 27, ox = 20, oy = 78;
  const dark = s.region === 7 && !hasGear(s, 'lantern');
  ctx.fillStyle = '#0b1118'; ctx.fillRect(ox - 6, oy - 6, W * cell + 12, H * cell + 12);
  ctx.font = 'bold 21px monospace';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (dark && Math.abs(x - s.x) + Math.abs(y - s.y) > 4) continue;
    const t = region.grid[y][x];
    ctx.fillStyle = TILE_COLOR[t] || C.ink;
    ctx.fillText(t, ox + x * cell + 5, oy + y * cell + 21);
  }
  for (const item of s.world.items) {
    if (item.taken || item.region !== s.region) continue;
    if (dark && Math.abs(item.x - s.x) + Math.abs(item.y - s.y) > 4) continue;
    ctx.fillStyle = item.kind === 'gear' ? C.teal : C.green;
    ctx.fillText(item.glyph, ox + item.x * cell + 5, oy + item.y * cell + 21);
  }
  if (s.droppedPack && s.droppedPack.region === s.region) {
    ctx.fillStyle = C.amber; ctx.fillText('P', ox + s.droppedPack.x * cell + 5, oy + s.droppedPack.y * cell + 21);
  }
  for (const e of enemiesHere(s)) {
    if (dark && Math.abs(e.x - s.x) + Math.abs(e.y - s.y) > 4) continue;
    ctx.fillStyle = e.kind === 'beast' ? C.red : '#ff9f68';
    ctx.font = 'bold 23px monospace';
    ctx.fillText(e.glyph, ox + e.x * cell + 4, oy + e.y * cell + 22);
    ctx.font = 'bold 13px monospace'; ctx.fillStyle = e.intent === 'guard' ? C.teal : C.red;
    ctx.fillText(INTENT_MARK[e.intent], ox + e.x * cell + 16, oy + e.y * cell + 11);
    ctx.font = 'bold 21px monospace';
  }
  ctx.fillStyle = C.amber;
  ctx.beginPath(); ctx.arc(ox + s.x * cell + 13, oy + s.y * cell + 13, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#101820'; ctx.font = 'bold 23px monospace';
  ctx.fillText('@', ox + s.x * cell + 4, oy + s.y * cell + 22);

  // Bottom strip: the choice now, then the log.
  const by = oy + H * cell + 18;
  ctx.fillStyle = C.panel; ctx.fillRect(14, by, 826, 800 - by - 12);
  const near = enemiesHere(s).filter((e) => Math.abs(e.x - s.x) + Math.abs(e.y - s.y) <= 3)
    .sort((a, b) => (Math.abs(a.x - s.x) + Math.abs(a.y - s.y)) - (Math.abs(b.x - s.x) + Math.abs(b.y - s.y)))[0];
  let ly = wrap(ctx, near
    ? 'CHOICE: ' + near.name + ' will ' + near.intent.toUpperCase() + ' ' + INTENT_MARK[near.intent] + ' -> ' + INTENT_ANSWER[near.intent]
    : (s.questDone ? 'QUEST DONE. Walk home west to Region 1. The storm changed the pass.' : 'Go east through the nine regions. Grab gear, mind your weight.'),
    26, by + 26, 800, 21, near ? C.red : C.teal, 'bold 17px monospace') + 4;
  for (const line of s.log.slice(-4)) ly = wrap(ctx, line, 26, ly, 800, 19, C.ink, '15px monospace');

  // Right panel.
  const px = 852, pw = 408;
  ctx.fillStyle = C.panel; ctx.fillRect(px, 78, pw, 710);
  let y = 106;
  ctx.font = 'bold 18px monospace'; ctx.fillStyle = C.amber;
  ctx.fillText('SEED ' + s.seed + '   REGION ' + s.region + '/9', px + 16, y); y += 24;
  ctx.font = 'bold 16px monospace'; ctx.fillStyle = C.teal;
  ctx.fillText(region.name + (s.returning ? '  (STORM)' : ''), px + 16, y); y += 26;
  y = wrap(ctx, 'QUEST: ' + s.world.quest.label + ' - ' + s.world.quest.verb + '.', px + 16, y, pw - 32, 20, C.ink, 'bold 15px monospace');
  y = wrap(ctx, s.world.clue, px + 16, y + 2, pw - 32, 19, C.dim, '14px monospace');
  y += 6;
  bar(ctx, px + 16, y, pw - 32, s.hp / s.maxHp, C.red, 'HP ' + Math.max(0, s.hp) + '/' + s.maxHp); y += 24;
  bar(ctx, px + 16, y, pw - 32, s.breath / s.maxBreath, C.teal, 'BREATH ' + s.breath + '/' + s.maxBreath + '  (shove costs 2)'); y += 34;
  const tier = tierOf(s);
  ctx.font = 'bold 21px monospace';
  ctx.fillStyle = tier === 'HEAVY' ? C.red : tier === 'LIGHT' ? C.green : C.amber;
  ctx.fillText('WEIGHT ' + weightOf(s) + '  ' + tier, px + 16, y); y += 22;
  y = wrap(ctx, tier === 'LIGHT' ? 'LIGHT (0-6): lunges miss you. Shove pushes 1 tile.'
    : tier === 'LADEN' ? 'LADEN (7-11): sidestep lunges by moving. Shove pushes 1 tile.'
    : 'HEAVY (12+): cannot dodge lunges. Shove pushes 2 tiles, +1 damage. Drop weight with X or P.',
    px + 16, y, pw - 32, 19, C.ink, '14px monospace');
  y += 4;
  ctx.font = 'bold 16px monospace'; ctx.fillStyle = C.amber;
  ctx.fillText('PACK (gear gates danger)', px + 16, y); y += 21;
  if (!s.pack.length) { y = wrap(ctx, 'empty - pack dropped in Region ' + (s.droppedPack ? s.droppedPack.region : '-'), px + 16, y, pw - 32, 19, C.dim, '14px monospace'); }
  for (const item of s.pack.slice(0, 8)) {
    y = wrap(ctx, item.glyph + ' ' + item.name + ' [' + item.weight + '] ' + item.use, px + 16, y, pw - 32, 18,
      item.kind === 'gear' || item.kind === 'quest' ? C.teal : C.ink, '14px monospace');
  }
  y += 4;
  ctx.font = 'bold 16px monospace'; ctx.fillStyle = C.amber;
  ctx.fillText('ENEMY INTENT', px + 16, y); y += 21;
  y = wrap(ctx, '! strike -> brace [B] or step away.  >> lunge -> sidestep.  G guard -> shove [H] into ^ scree * thorn = ice.', px + 16, y, pw - 32, 19, C.ink, '14px monospace');
  y += 2;
  y = wrap(ctx, 'Move WASD/arrows (bump = strike). F strike  B brace  H shove  T throw stone  G grab  E eat  X drop heaviest  P drop pack  . rest  N new seed', px + 16, y, pw - 32, 19, C.dim, '14px monospace');
  ctx.font = '13px monospace'; ctx.fillStyle = C.dim;
  ctx.fillText('Art: original ASCII glyphs, no external pack.', px + 16, 772);
  ctx.fillText('Turn ' + s.turn + '   driven off: ' + s.kills + '   shoves: ' + s.shoves, px + 16, 750);

  if (s.over) {
    ctx.fillStyle = 'rgba(8,12,18,0.88)'; ctx.fillRect(120, 210, 700, 330);
    ctx.strokeStyle = s.over.won ? C.green : C.red; ctx.lineWidth = 4; ctx.strokeRect(120, 210, 700, 330);
    ctx.font = 'bold 40px monospace'; ctx.fillStyle = s.over.won ? C.green : C.red;
    ctx.fillText(s.over.won ? 'YOU CAME HOME' : 'THE MOUNTAIN KEEPS YOU', 160, 280);
    let oy2 = wrap(ctx, s.over.text, 160, 330, 620, 26, C.ink, '19px monospace');
    oy2 = wrap(ctx, 'Seed ' + s.seed + ' - ' + s.world.quest.label + ' - ' + s.over.turns + ' turns - HP left ' + s.over.hp
      + ' - final weight ' + s.over.weight + ' (' + s.over.tier + ') - driven off ' + s.over.kills + ' - shoves ' + s.over.shoves + '.', 160, oy2 + 8, 620, 26, C.amber, '18px monospace');
    ctx.font = 'bold 20px monospace'; ctx.fillStyle = C.teal;
    ctx.fillText('Press N for a new seed. Death ends the run.', 160, oy2 + 30);
  }
}
