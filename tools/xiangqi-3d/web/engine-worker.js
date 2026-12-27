import { createEngine } from './engine.js';

// Run a classic Blob worker in the tool's own origin, including opaque BookStark frames.
export function openEngineWorker() {
  const source = '(' + runWorker.toString() + ')(' + createEngine.toString() + ')';
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

function runWorker(createEngine) {
  let engine;
  self.addEventListener('message', async ({ data }) => {
    try {
      engine ??= createEngine(await WebAssembly.compile(data.bytes));
      const { board, side, keys, checks, depth, budget, proof, timeLimit } = data;
      const started = performance.now();
      engine.start(board, keys, checks);
      let best;
      let totalNodes = 0;
      let hits = 0;
      if (proof) {
        for (let ply = 1; ply <= proof; ply += 2) {
          const move = engine.prove(side, ply, 35_000);
          if (move < 0) continue;
          self.postMessage({ kind: 'done', stats: { move, score: 30_000 - ply, proven: true, depth: ply, ms: performance.now() - started } });
          return;
        }
      }
      for (let level = 1; level <= depth; level++) {
        const remaining = budget - totalNodes;
        if (remaining <= 0) break;
        const result = engine.search(side, level, remaining);
        totalNodes += result.nodes;
        hits += result.hits;
        const elapsed = performance.now() - started;
        if (result.complete || !best) {
          best = {
            move: result.move, score: result.score, depth: result.complete ? level : 0,
            longCheck: Math.abs(result.score) === 29_000,
          };
        }
        const stats = { ...best, nodes: totalNodes, hits, ms: elapsed };
        if (!result.complete || result.move < 0 || elapsed >= timeLimit || (level >= 2 && Math.abs(result.score) >= 29_900)) break;
        self.postMessage({ kind: 'progress', stats });
      }
      self.postMessage({ kind: 'done', stats: { ...best, nodes: totalNodes, hits, ms: performance.now() - started } });
    } catch (error) {
      self.postMessage({ kind: 'error', message: error.message });
    }
  });
}
