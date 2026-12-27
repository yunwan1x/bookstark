// node tests/rules.mjs /path/to/xiangqi.wasm
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEngine, encode, INITIAL, notation, parseFen } from '../web/engine.js';
import { Game } from '../web/game.js';

const bytes = await readFile(process.argv[2]);
const engine = createEngine(await WebAssembly.compile(bytes));
const sq = (name) => (9 - Number(name[1])) * 9 + name.charCodeAt(0) - 97;
const move = (name) => encode(sq(name), sq(name.slice(2)));
const line = (text) => text.split(' ').map(move);
const search = (game, depth = 1, budget = 100_000) => {
  const { board, side } = game.head;
  const keys = game.historyKeys(game.ply);
  engine.start(board, keys, game.historyChecks(game.ply));
  return engine.search(side, depth, budget);
};

// The forced final king move wins against perpetual check. Exercise the
// regular search and the leaf search.
for (const [fen, sequence, winner] of [
  ['4k4/9/5R3/9/9/9/9/9/9/3K5 w', 'f7e7 e9f9 e7f7 f9e9', -1],
  ['5k3/9/9/9/9/9/9/3r5/9/4K4 b', 'd2e2 e0d0 e2d2 d0e0', 1],
]) {
  const cycle = line(sequence);
  const game = new Game(engine, fen, [...cycle, ...cycle.slice(0, 3)]);
  assert.equal(game.ply, 7);
  assert.equal(game.result, null);
  assert.deepEqual(game.legal, [cycle.at(-1)]);
  for (const depth of [1, 2]) {
    const result = search(game, depth);
    assert.ok(result.complete);
    assert.equal(result.move, cycle.at(-1));
    assert.equal(result.score, 29_000);
  }
  assert.ok(game.move(cycle.at(-1)));
  assert.deepEqual(game.result, { winner, reason: '单方长将' });
  assert.equal(search(game).score, -29_000);
  game.rewind(3);
  assert.equal(game.result, null);
  assert.ok(Math.abs(search(game).score) < 29_000);
}

const repeated = line('d0d1 e9e8 d1d0 e8e9');
const draw = new Game(engine, '4k4/9/9/9/9/9/9/9/9/3K5 w', [...repeated, ...repeated]);
assert.deepEqual(draw.result, { winner: 0, reason: '局面三次重复' });
assert.equal(search(draw).score, 0);

// Distinct historical keys simulate the end of the no-capture clock.
const nearLimit = Array.from({ length: 119 }, (_, i) => BigInt(i + 1));
function atLimit(fen, prior = nearLimit) {
  const { board, side } = parseFen(fen);
  engine.start(
    board,
    prior,
    prior.map(() => false),
  );
  return engine.search(side, 1, 100_000);
}
const forced = '5k3/9/5R3/9/9/9/9/9/9/3K5 b';
assert.notEqual(atLimit(forced, []).score, 0);
assert.equal(atLimit(forced).score, 0);
const capture = '5k3/5R3/9/9/9/9/9/9/9/4K4 b';
assert.equal(atLimit(capture).move, move('f9f8'));
assert.equal(atLimit(capture).score, atLimit(capture, []).score);
assert.notEqual(atLimit(capture).score, 0);
assert.equal(atLimit('4k4/1R7/R8/9/9/9/9/9/9/3K5 w').score, 29_999);
const ladder = parseFen('9/4k4/R8/1R7/9/9/9/9/9/3K5 w');
engine.start(ladder.board, []);
assert.ok(engine.prove(ladder.side, 3, 35_000) >= 0);
engine.start(ladder.board, nearLimit);
assert.equal(engine.prove(ladder.side, 3, 35_000), -1);

const initial = new Game(engine, INITIAL);
assert.equal(initial.legal.length, 44);
const partial = search(initial, 1, 1);
assert.ok(!partial.complete && initial.legal.includes(partial.move));
assert.ok(Math.abs(partial.score) < 29_000);
const pawns = parseFen('4k4/9/2P3P2/2P3P2/9/9/9/9/9/3K5 w').board;
assert.equal(notation(pawns, move('c7c8')), '前七进一');
assert.equal(notation(pawns, move('g7g8')), '前三进一');
assert.equal(notation(pawns, move('c6b6')), '后七平八');
assert.equal(notation(initial.head.board, move('h2e2')), '炮二平五');
console.log('PASS Xiangqi WASM adjudication, search, mate proof, history, and notation');

// Validate the whole built-in catalog using the same proof budget as the hint worker.
const { STAGES } = await import('../web/stages.js');
assert.equal(new Set(STAGES.map((s) => s.id)).size, 30);
for (const stage of STAGES) {
  const game = new Game(engine, stage.fen);
  assert.equal(game.head.side, 1, stage.name);
  assert.ok(!engine.check(game.head.board, -1) && !game.result, stage.name);
  const candidate = search(game, 2, 55_000);
  assert.ok(game.legal.includes(candidate.move), stage.name);
  if (stage.mate) {
    const proof = engine.prove(game.head.side, 2 * stage.mate - 1, 35_000);
    assert.ok(game.legal.includes(proof), stage.name);
  }
}
console.log('PASS', STAGES.length, 'stages and', STAGES.filter((s) => s.mate).length, 'bounded win proofs');
