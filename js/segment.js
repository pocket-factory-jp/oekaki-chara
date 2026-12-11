// 実物の写真から「主役」を見つける切り抜きモデル（U²-Net 小型版）。
// モデルも計算もこのページの中だけで動き、写真はどこにも送らない。
// はじめて使うときにだけモデル（約20MB）を読み込む。
export const SIZE = 320;
let loading = null;

function load() {
  if (!loading) {
    loading = (async () => {
      const ort = await import('../vendor/ort/ort.wasm.min.mjs');
      ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
      ort.env.wasm.numThreads = 1;
      const session = await ort.InferenceSession.create(new URL('../vendor/u2netp.onnx', import.meta.url).href, { executionProviders: ['wasm'] });
      return { ort, session };
    })();
    loading.catch(() => { loading = null; });
  }
  return loading;
}

// source: canvas。戻り値は SIZE×SIZE の 0〜1（1に近いほど主役）
export async function saliency(source) {
  const { ort, session } = await load();
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, SIZE, SIZE);
  const px = x.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE;
  let mx = 1;
  for (let i = 0; i < n * 4; i += 4) mx = Math.max(mx, px[i], px[i + 1], px[i + 2]);
  const input = new Float32Array(n * 3), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) input[ch * n + i] = (px[i * 4 + ch] / mx - mean[ch]) / std[ch];
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const raw = out[session.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { if (raw[i] < lo) lo = raw[i]; if (raw[i] > hi) hi = raw[i]; }
  const sal = new Float32Array(n), range = hi - lo || 1;
  for (let i = 0; i < n; i++) sal[i] = (raw[i] - lo) / range;
  return sal;
}
