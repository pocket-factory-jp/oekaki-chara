// 白い紙に描いた絵の写真から、絵の部分だけを切り抜く。
// AIは使わず、決まった計算だけで処理する（同じ入力なら必ず同じ結果）。

export const WORK = 480; // 作業用の長辺ピクセル数

// 写真から「紙の明るさ」を場所ごとに推定し、紙との違いの大きさ(d)を求める。
// しきい値を変えても再計算しなくて済むよう、ここまでを先に済ませておく。
export function prepare(img) {
  const w = img.width, h = img.height, data = img.data, n = w * h;
  const lum = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    lum[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  }

  // ブロックごとに「明るい方の画素」の平均色を紙の色の候補にする
  const bs = Math.max(8, Math.round(Math.max(w, h) / 24));
  const gw = Math.ceil(w / bs), gh = Math.ceil(h / bs), gn = gw * gh;
  const g = new Float32Array(gn * 3), gl = new Float32Array(gn);
  const hist = new Uint32Array(256);
  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw; bx++) {
      const x0 = bx * bs, x1 = Math.min(w, x0 + bs), y0 = by * bs, y1 = Math.min(h, y0 + bs);
      hist.fill(0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) hist[lum[y * w + x]]++;
      const target = (x1 - x0) * (y1 - y0) * 0.25;
      let acc = 0, t = 255;
      for (; t > 0; t--) { acc += hist[t]; if (acc >= target) break; }
      let r = 0, gg = 0, b = 0, c = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * w + x;
        if (lum[i] >= t) { r += data[i * 4]; gg += data[i * 4 + 1]; b += data[i * 4 + 2]; c++; }
      }
      const k = by * gw + bx;
      g[k * 3] = r / c; g[k * 3 + 1] = gg / c; g[k * 3 + 2] = b / c;
      gl[k] = (g[k * 3] * 77 + g[k * 3 + 1] * 150 + g[k * 3 + 2] * 29) / 256;
    }
  }

  // 絵で埋まっているブロック（暗い・色が濃い）は紙の色として使わない
  const sorted = Array.from(gl).sort((a, b) => a - b);
  const ref = sorted[Math.min(gn - 1, Math.floor(gn * 0.7))];
  const valid = new Uint8Array(gn);
  let nValid = 0;
  for (let k = 0; k < gn; k++) {
    const r = g[k * 3], gg = g[k * 3 + 1], b = g[k * 3 + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    if (gl[k] >= ref * 0.7 && sat <= 0.22) { valid[k] = 1; nValid++; }
  }
  if (nValid === 0) valid.fill(1);
  // 使えないブロックは、まわりの使えるブロックから埋める
  for (let guard = 0; guard < gw + gh; guard++) {
    let changed = false, remaining = false;
    const next = valid.slice();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (valid[k]) continue;
      let r = 0, gg = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const q = yy * gw + xx;
        if (valid[q]) { r += g[q * 3]; gg += g[q * 3 + 1]; b += g[q * 3 + 2]; c++; }
      }
      if (c) { g[k * 3] = r / c; g[k * 3 + 1] = gg / c; g[k * 3 + 2] = b / c; next[k] = 1; changed = true; }
      else remaining = true;
    }
    valid.set(next);
    if (!remaining || !changed) break;
  }
  // なめらかにする
  for (let pass = 0; pass < 2; pass++) {
    const src = g.slice();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let r = 0, gg = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const q = (yy * gw + xx) * 3;
        r += src[q]; gg += src[q + 1]; b += src[q + 2]; c++;
      }
      const k = (y * gw + x) * 3;
      g[k] = r / c; g[k + 1] = gg / c; g[k + 2] = b / c;
    }
  }

  // 画素ごとに紙の色を補間し、紙の色で割って明るさムラ（影）を消す
  const rgb = new Uint8ClampedArray(n * 3); // 補正後の色
  const d = new Uint8Array(n);              // 紙との違い 0〜255
  for (let y = 0; y < h; y++) {
    let fy = (y + 0.5) / bs - 0.5; fy = Math.max(0, Math.min(gh - 1, fy));
    const y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      let fx = (x + 0.5) / bs - 0.5; fx = Math.max(0, Math.min(gw - 1, fx));
      const x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
      const a = (y0 * gw + x0) * 3, b = (y0 * gw + x1) * 3, c = (y1 * gw + x0) * 3, e = (y1 * gw + x1) * 3;
      const i = y * w + x;
      let mn = 1;
      for (let ch = 0; ch < 3; ch++) {
        const bg = (g[a + ch] * (1 - tx) + g[b + ch] * tx) * (1 - ty) + (g[c + ch] * (1 - tx) + g[e + ch] * tx) * ty;
        const v = Math.min(1, data[i * 4 + ch] / Math.max(1, bg));
        rgb[i * 3 + ch] = Math.round(v * 255);
        if (v < mn) mn = v;
      }
      d[i] = Math.round((1 - mn) * 255);
    }
  }
  return { w, h, rgb, d };
}

// つながった部分ごとに番号を付ける（8方向）
function label(mask, w, h) {
  const n = w * h, labels = new Int32Array(n), stack = new Int32Array(n), comps = [null];
  for (let s = 0; s < n; s++) {
    if (!mask[s] || labels[s]) continue;
    const id = comps.length;
    const c = { area: 0, top: 0, bottom: 0, left: 0, right: 0 };
    let sp = 0; stack[sp++] = s; labels[s] = id;
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i - x) / w;
      c.area++;
      if (y === 0) c.top++; if (y === h - 1) c.bottom++;
      if (x === 0) c.left++; if (x === w - 1) c.right++;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (mask[q] && !labels[q]) { labels[q] = id; stack[sp++] = q; }
        }
      }
    }
    comps.push(c);
  }
  return { labels, comps };
}

function dilate(src, w, h, r) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = 0; x < Math.min(r, w); x++) s += src[o + x];
    for (let x = 0; x < w; x++) {
      if (x + r < w) s += src[o + x + r];
      if (x - r - 1 >= 0) s -= src[o + x - r - 1];
      tmp[o + x] = s > 0 ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = 0; y < Math.min(r, h); y++) s += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      if (y + r < h) s += tmp[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * w + x];
      out[y * w + x] = s > 0 ? 1 : 0;
    }
  }
  return out;
}

// thr: 0〜1。小さいほどうすい線まで残す。
export function extract(prep, thr) {
  const { w, h, rgb, d } = prep, n = w * h;
  const T = thr * 255;
  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = d[i] > T ? 1 : 0;

  // 写真のふちに大きくかかっている暗い部分は「紙の外（机など）」とみなして外す
  const inkL = label(ink, w, h);
  const core = new Uint8Array(n);
  const surround = inkL.comps.map((c) => {
    if (!c) return false;
    const sides = (c.top > 0) + (c.bottom > 0) + (c.left > 0) + (c.right > 0);
    return sides >= 2 || c.top > w * 0.3 || c.bottom > w * 0.3 || c.left > h * 0.3 || c.right > h * 0.3;
  });
  for (let i = 0; i < n; i++) core[i] = ink[i] && !surround[inkL.labels[i]] ? 1 : 0;

  // 線のすきまを少しふさいでから、ふちから紙をたどる。たどり着けない所が絵の内側。
  const r = Math.max(2, Math.round(Math.max(w, h) / 120));
  const closed = dilate(core, w, h, r);
  const outside = new Uint8Array(n), stack = new Int32Array(n);
  let sp = 0;
  const seed = (i) => { if (!closed[i] && !outside[i]) { outside[i] = 1; stack[sp++] = i; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (sp) {
    const i = stack[--sp], x = i % w;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (i >= w) seed(i - w);
    if (i < n - w) seed(i + w);
  }
  // ふさぐために太らせた分を、線は越えないようにして戻す
  let frontier = [];
  for (let i = 0; i < n; i++) if (outside[i]) frontier.push(i);
  for (let it = 0; it < r * 2 && frontier.length; it++) {
    const next = [];
    const grow = (q) => { if (!outside[q] && !core[q]) { outside[q] = 1; next.push(q); } };
    for (const i of frontier) {
      const x = i % w;
      if (x > 0) grow(i - 1);
      if (x < w - 1) grow(i + 1);
      if (i >= w) grow(i - w);
      if (i < n - w) grow(i + w);
    }
    frontier = next;
  }

  // 小さなゴミを捨てる
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = outside[i] ? 0 : 1;
  const mL = label(mask, w, h);
  let largest = 0;
  for (let k = 1; k < mL.comps.length; k++) largest = Math.max(largest, mL.comps[k].area);
  const minArea = Math.max(16, largest * 0.02);
  let count = 0, minx = w, maxx = -1, miny = h, maxy = -1;
  for (let i = 0; i < n; i++) {
    if (mask[i] && mL.comps[mL.labels[i]].area < minArea) mask[i] = 0;
    if (mask[i]) {
      count++;
      const x = i % w, y = (i - x) / w;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  if (count < 40) return null;

  // 切り抜き画像を作る
  const pad = 3;
  const cw = maxx - minx + 1 + pad * 2, ch = maxy - miny + 1 + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(cw, ch);
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    let near = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && mask[yy * w + xx]) near++;
    }
    const p = ((y - miny + pad) * cw + (x - minx + pad)) * 4;
    out.data[p] = rgb[i * 3]; out.data[p + 1] = rgb[i * 3 + 1]; out.data[p + 2] = rgb[i * 3 + 2];
    out.data[p + 3] = near >= 9 ? 255 : Math.max(150, Math.round(255 * near / 9));
  }
  ctx.putImageData(out, 0, 0);
  return { canvas, raw: { w, h, rgb, d, mask, ink: core, count, minx, maxx, miny, maxy, thr: T } };
}
