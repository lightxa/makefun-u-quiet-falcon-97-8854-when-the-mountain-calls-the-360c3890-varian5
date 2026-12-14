// Entry point: keyboard turns, seed from the URL (?seed=), screenshot scenes (?shot=).
import { createGame, act } from './rules.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed')) || 6;
let state = params.get('shot') ? stageShot(params.get('shot'), seed) : createGame(seed);
const status = document.getElementById('status');
function paint() {
  draw(ctx, state);
  status.textContent = state.log[state.log.length - 1] || '';
}
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};
const ACTIONS = {
  f: 'strike', b: 'brace', h: 'shove', t: 'throw', g: 'grab',
  e: 'eat', x: 'dropHeaviest', p: 'dropPack', '.': 'rest', ' ': 'rest',
};
addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'n') { seed += 1; state = createGame(seed); paint(); return; }
  if (MOVES[key]) { event.preventDefault(); act(state, { type: 'move', dx: MOVES[key][0], dy: MOVES[key][1] }); }
  else if (ACTIONS[key]) { event.preventDefault(); act(state, { type: ACTIONS[key] }); }
  else return;
  paint();
});
paint();
