// Dedicated worker: neither the source photo nor its pixels cross the network.
import * as ort from './ort/ort.webgpu.min.mjs';
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;
let session;
async function predict({ weights, rgba, width, height }) {
  if (!session) {
    session = await ort.InferenceSession.create(weights, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
  }
  const n = width * height;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    input[i] = rgba[4 * i] / 127.5 - 1;
    input[i + n] = rgba[4 * i + 1] / 127.5 - 1;
    input[i + n * 2] = rgba[4 * i + 2] / 127.5 - 1;
  }
  const tensor = new ort.Tensor('float32', input, [1, 3, height, width]);
  const output = await session.run({ [session.inputNames[0]]: tensor });
  const mask = output[session.outputNames[0]];
  try {
    if (mask.data.length !== n || !mask.data.every(Number.isFinite)) throw Error('Invalid alpha');
    const alpha = new Float32Array(mask.data);
    postMessage({ alpha }, [alpha.buffer]);
  } finally {
    mask.dispose();
    tensor.dispose();
  }
}
let queue = Promise.resolve();
self.onmessage = (e) => {
  queue = queue
    .then(() => predict(e.data))
    .catch((err) => postMessage({ error: String(err.message).slice(0, 200) }));
};
postMessage({ ready: true });
