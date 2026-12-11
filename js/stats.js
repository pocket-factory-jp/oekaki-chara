// 切り抜いた絵の特徴をはかり、決まった式でステータスにする。
// 乱数もAIも使わないので、同じ絵（同じ画像）なら必ず同じ数値になる。

export const ELEMENTS = {
  fire:    { name: 'ほのお',   icon: '🔥', color: '#ff6b4a', beats: ['grass', 'yume'],    hint: '赤・オレンジが多い' },
  water:   { name: 'みず',     icon: '💧', color: '#3a9be8', beats: ['fire'],             hint: '青・水色が多い' },
  grass:   { name: 'くさ',     icon: '🌿', color: '#4cb85c', beats: ['water', 'thunder'], hint: '緑が多い' },
  thunder: { name: 'かみなり', icon: '⚡', color: '#e5a900', beats: ['water'],            hint: '黄色が多い' },
  yume:    { name: 'ゆめ',     icon: '🔮', color: '#b06fd8', beats: ['thunder'],          hint: '紫・ピンクが多い' },
  sumi:    { name: 'すみ',     icon: '✏️', color: '#6b6b6b', beats: [],                   hint: '色がほとんどない（えんぴつ・黒ペン）' },
};

// 色あい(0〜360)を6色に分ける: 赤, オレンジ, 黄, 緑, 青, 紫ピンク
function hueBin(hh) {
  if (hh < 20 || hh >= 345) return 0;
  if (hh < 45) return 1;
  if (hh < 70) return 2;
  if (hh < 165) return 3;
  if (hh < 260) return 4;
  return 5;
}
const BIN_ELEMENT = ['fire', 'fire', 'thunder', 'grass', 'water', 'yume'];

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function measure(raw) {
  const { w, h, rgb, d, mask, ink, count, minx, maxx, miny, maxy, edgeT = 48 } = raw;
  let edges = 0, sumX = 0, inkCount = 0, colored = 0;
  const bins = [0, 0, 0, 0, 0, 0];
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const i = y * w + x;
    if (!mask[i]) continue;
    sumX += x;
    // 線の多さ：となりと濃さが大きく変わる所を数える
    const gx = x + 1 < w ? Math.abs(d[i] - d[i + 1]) : 0;
    const gy = y + 1 < h ? Math.abs(d[i] - d[i + w]) : 0;
    if (gx + gy > edgeT) edges++;
    if (!ink[i]) continue;
    inkCount++;
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
    if (mx < 50 || df / mx < 0.25) continue; // 黒・灰色は色に数えない
    let hh;
    if (mx === r) hh = ((g - b) / df) * 60;
    else if (mx === g) hh = ((b - r) / df) * 60 + 120;
    else hh = ((r - g) / df) * 60 + 240;
    if (hh < 0) hh += 360;
    bins[hueBin(hh)]++;
    colored++;
  }
  // 左右対称：重心のたて線で折り返して、重なる割合
  const cx2 = Math.round((2 * sumX) / count);
  let both = 0;
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    if (!mask[y * w + x]) continue;
    const xm = cx2 - x;
    if (xm >= 0 && xm < w && mask[y * w + xm]) both++;
  }
  const sym = both / (2 * count - both);
  const boxArea = (maxx - minx + 1) * (maxy - miny + 1);

  const colorRatio = inkCount ? colored / inkCount : 0;
  const shares = bins.map((v) => (colored ? v / colored : 0));
  const el = { fire: 0, water: 0, grass: 0, thunder: 0, yume: 0 };
  bins.forEach((v, k) => { el[BIN_ELEMENT[k]] += v; });
  let element = 'sumi', best = 0;
  if (colorRatio >= 0.15) {
    for (const k of Object.keys(el)) if (el[k] > best) { best = el[k]; element = k; }
  }
  const colors = colorRatio >= 0.05 ? shares.filter((s) => s >= 0.08).length : 0;

  // 写真のわずかな違いで数値がぶれにくいよう、特徴は丸めておく
  return {
    area: Math.round((count / (w * h)) * 1000) / 1000,       // 紙に対する大きさ
    line: Math.round((edges / Math.sqrt(count)) * 10) / 10,  // 線の多さ
    sym: Math.round(sym * 100) / 100,                        // 左右対称 0〜1
    fill: Math.round((count / boxArea) * 100) / 100,         // 外わくに対するつまり具合
    colors,                                                  // 使っている色の数 0〜6
    colorRatio: Math.round(colorRatio * 100) / 100,
    element,
  };
}

const LUCK = [10, 25, 43, 61, 79, 90, 99];

export function toStats(f) {
  return {
    hp: 50 + Math.round(250 * clamp01(Math.sqrt(f.area) / 0.8)),
    atk: 10 + Math.round(89 * clamp01((f.line - 4) / 26)),
    def: 10 + Math.round(89 * clamp01((f.sym - 0.55) / 0.42)),
    spd: 10 + Math.round(89 * clamp01((0.9 - f.fill) / 0.65)),
    luck: LUCK[Math.min(6, f.colors)],
  };
}

export function power(s) {
  return Math.round(s.hp / 3 + s.atk + s.def + s.spd + s.luck);
}
export function stars(s) {
  const p = power(s);
  return p >= 330 ? 5 : p >= 270 ? 4 : p >= 210 ? 3 : p >= 150 ? 2 : 1;
}

// 数値から決まる仮の名前（同じ絵なら同じ名前）
const KANA = 'カキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワガギグゲゴザジズゼゾダデドバビブベボパピプペポ';
const TAIL = ['ン', 'ー', 'ッチ', 'ラ', 'ゴン', 'ポン', 'リン', 'マル'];
export function autoName(f, s) {
  let x = 2166136261;
  for (const v of [s.hp, s.atk, s.def, s.spd, s.luck, Math.round(f.area * 1000), Math.round(f.line * 10)]) {
    x ^= v; x = Math.imul(x, 16777619) >>> 0;
  }
  const pick = (m) => { x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; return x % m; };
  return KANA[pick(KANA.length)] + KANA[pick(KANA.length)] + TAIL[pick(TAIL.length)];
}
