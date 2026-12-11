import { WORK, prepare, extract, extractObject, autoThreshold } from './cutout.js?v=5';
import { SIZE, saliency } from './segment.js?v=5';
import { ELEMENTS, measure, toStats, stars, autoName } from './stats.js?v=5';
import { simulate } from './battle.js?v=5';
import * as store from './store.js?v=5';
import { SAMPLES } from './samples.js?v=5';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let chars = [];
const byId = (id) => chars.find((c) => c.id === id);

// ---------- 共通の部品 ----------
function show(view) {
  for (const v of ['dex', 'capture', 'battle']) $('#view-' + v).hidden = v !== view;
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === view));
  if (view === 'dex') renderDex();
  if (view === 'battle') renderSetup();
  if (view === 'capture' && !cap.src) resetCapture();
  window.scrollTo(0, 0);
}
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { closeSheet(); show(go.dataset.go); }
});

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
function openSheet(html) {
  $('#sheet-body').innerHTML = html; $('#sheet').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeSheet() { $('#sheet').hidden = true; document.body.style.overflow = ''; }
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet' || e.target.closest('[data-close]')) closeSheet(); });

const delayOf = (c) => ((parseInt(c.id.slice(-4), 36) || 0) % 26) / 10;
function dollHTML(c) {
  const d = delayOf(c);
  return `<div class="doll"><span class="doll-shadow" style="animation-delay:-${d}s"></span><img class="doll-img" src="${c.img}" alt="" style="animation-delay:-${d}s"></div>`;
}
function badgeHTML(el, withName = true) {
  const e = ELEMENTS[el];
  return `<span class="badge" style="background:${e.color}">${e.icon}${withName ? ' ' + e.name : ''}</span>`;
}
const starsHTML = (s) => `<span class="stars">${'★'.repeat(stars(s))}${'☆'.repeat(5 - stars(s))}</span>`;
function cardHTML(c, extra = '') {
  return `<button class="card ${extra}" data-id="${c.id}">${badgeHTML(c.features.element, false)}
    <div class="doll-box">${dollHTML(c)}</div><b>${esc(c.name)}</b>${starsHTML(c.stats)}</button>`;
}

// ---------- ずかん ----------
function renderDex() {
  $('#dex-empty').hidden = chars.length > 0;
  $('#dex-note').hidden = chars.length === 0;
  $('#dex-grid').innerHTML = chars.length
    ? chars.map((c) => cardHTML(c)).join('') + '<button class="card add" data-go="capture">＋ とりこむ</button>'
    : '';
}
$('#dex-grid').addEventListener('click', (e) => {
  const card = e.target.closest('.card[data-id]');
  if (card) openDetail(card.dataset.id);
});

function statRow(label, value, max, color, why) {
  return `<div class="statrow"><span>${label}</span><div class="bar"><i style="width:${Math.round((value / max) * 100)}%;background:${color}"></i></div><span>${value}</span>
    <span class="why">${why}</span></div>`;
}
function openDetail(id) {
  const c = byId(id); if (!c) return;
  const f = c.features, s = c.stats, el = ELEMENTS[f.element];
  const beats = el.beats.map((k) => ELEMENTS[k].icon + ELEMENTS[k].name).join('・');
  openSheet(`
    <div class="sheet-head"><h3>${esc(c.name)}</h3>
      <button class="iconbtn" data-act="rename" aria-label="なまえをかえる">✏️</button>
      <button class="iconbtn" data-close aria-label="とじる">✕</button></div>
    <div class="stage detail-stage">${dollHTML(c)}</div>
    <div class="meta">${badgeHTML(f.element)} ${starsHTML(s)} <span>${el.hint}${beats ? '。' + beats + 'に つよい' : ''}</span></div>
    <div class="stats">
      ${statRow('たいりょく', s.hp, 300, '#4cb85c', `絵の大きさ：紙の ${Math.round(f.area * 100)}%`)}
      ${statRow('こうげき', s.atk, 99, '#ff6b4a', `線の多さ：${f.line}（かきこむほど高い）`)}
      ${statRow('ぼうぎょ', s.def, 99, '#3a9be8', `左右たいしょう：${Math.round(f.sym * 100)}%`)}
      ${statRow('すばやさ', s.spd, 99, '#e5a900', `ほっそり度：${Math.round((1 - f.fill) * 100)}%（細い・とがった形ほど速い）`)}
      ${statRow('うん', s.luck, 99, '#b06fd8', `色の数：${f.colors}色（多いほど クリーンヒットしやすい）`)}
    </div>
    <button class="btn primary" data-act="battle">⚔️ バトルに だす</button>
    <button class="btn ghost danger" data-act="delete">このキャラを けす</button>`);
  $('#sheet-body').onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'battle') { slots[0] = c.id; if (slots[1] === c.id) slots[1] = null; closeSheet(); show('battle'); }
    if (act === 'rename') openRename(c);
    if (act === 'delete') openDelete(c);
  };
}
function openRename(c) {
  openSheet(`<div class="sheet-head"><h3>なまえを かえる</h3><button class="iconbtn" data-close>✕</button></div>
    <label class="field"><input type="text" id="rename" maxlength="12" value="${esc(c.name)}" autocomplete="off"></label>
    <button class="btn primary" data-act="ok">きめる</button>`);
  $('#sheet-body').onclick = async (e) => {
    if (!e.target.closest('[data-act=ok]')) return;
    c.name = $('#rename').value.trim() || c.name;
    await store.put(c); renderDex(); openDetail(c.id);
  };
}
function openDelete(c) {
  openSheet(`<div class="sheet-head"><h3>「${esc(c.name)}」を けす？</h3></div>
    <p>けすと もとに もどせないよ。</p>
    <div class="row"><button class="btn" data-act="no">やめる</button><button class="btn danger" data-act="yes">けす</button></div>`);
  $('#sheet-body').onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'no') openDetail(c.id);
    if (act === 'yes') {
      await store.remove(c.id);
      chars = chars.filter((x) => x.id !== c.id);
      slots = slots.map((s) => (s === c.id ? null : s));
      closeSheet(); renderDex(); toast('けしたよ');
    }
  };
}

// ---------- 取り込み ----------
const cap = { src: null, crop: null, prep: null, result: null, mode: 'draw', work: null, workCanvas: null, sal: null, token: 0 };

function resetCapture() {
  Object.assign(cap, { src: null, crop: null, prep: null, result: null, work: null, workCanvas: null, sal: null });
  cap.token++;
  $('#cap-pick').hidden = false; $('#cap-adjust').hidden = true;
  $('#cap-name').value = ''; $('#cap-thr').value = 10;
}

async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* 下の方法でやり直す */ }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}
function toCanvas(img, maxSide) {
  const iw = img.width, ih = img.height, k = Math.min(1, maxSide / Math.max(iw, ih));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  // 背景が透明な画像（PNGなど）は、透明部分が黒として読まれてしまうので、先に白い紙をしく
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

async function onFile(file) {
  if (!file) return;
  $('#busy').hidden = false;
  try {
    const img = await decode(file);
    cap.src = toCanvas(img, 1200);
    if (img.close) img.close();
    cap.crop = { x0: 0, y0: 0, x1: 1, y1: 1 };
    $('#cap-pick').hidden = true; $('#cap-adjust').hidden = false;
    $('#cap-crop').hidden = true; $('#cap-result').hidden = false;
    await runPrepare(true);
  } catch (e) {
    console.error(e);
    toast('この画像は よみこめなかったよ');
  }
  $('#busy').hidden = true;
}
for (const id of ['#file-camera', '#file-library']) {
  $(id).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; onFile(f); });
}

// えらんだ範囲を作業サイズに縮めて、下ごしらえする
function runPrepare(auto = false) {
  const { src, crop } = cap;
  const sx = Math.round(crop.x0 * src.width), sy = Math.round(crop.y0 * src.height);
  const sw = Math.max(8, Math.round((crop.x1 - crop.x0) * src.width)), sh = Math.max(8, Math.round((crop.y1 - crop.y0) * src.height));
  const k = Math.min(1, (WORK * 2) / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(sw * k)); c.height = Math.max(8, Math.round(sh * k));
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
  x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  cap.prep = prepare(x.getImageData(0, 0, c.width, c.height));
  // 実物モード用に、作業サイズの写真そのものも持っておく
  const k2 = Math.min(1, WORK / Math.max(sw, sh));
  const wc = document.createElement('canvas');
  wc.width = Math.max(8, Math.round(sw * k2)); wc.height = Math.max(8, Math.round(sh * k2));
  const wx = wc.getContext('2d', { willReadFrequently: true }); wx.imageSmoothingQuality = 'high';
  wx.drawImage(src, sx, sy, sw, sh, 0, 0, wc.width, wc.height);
  cap.workCanvas = wc; cap.work = wx.getImageData(0, 0, wc.width, wc.height); cap.sal = null;
  cap.token++;
  if (auto) return setMode(cap.prep.paper >= 0.55 && cap.prep.paperLum >= 120 ? 'draw' : 'object');
  return setMode(cap.mode);
}

// 絵（白い紙）か、実物か。実物は切り抜きモデルを使う。
async function setMode(mode) {
  cap.mode = mode;
  $$('#cap-mode button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  $('#cap-thr').value = mode === 'draw' ? Math.round(autoThreshold(cap.prep) * 100) : 22;
  if (mode === 'object' && !cap.sal) {
    const token = cap.token, busy = $('#busy');
    busy.firstElementChild.textContent = 'かたちを さがし中…（はじめは 少し時間がかかります）';
    busy.hidden = false;
    try {
      const sal = await saliency(cap.workCanvas);
      if (token !== cap.token) return;
      cap.sal = sal;
    } catch (e) {
      console.error(e);
      if (token !== cap.token) return;
      toast('実物モードを よみこめなかったよ。電波のよい所で もういちど ためしてね');
      busy.hidden = true;
      return setMode('draw');
    } finally {
      busy.firstElementChild.textContent = 'よみこみ中…';
    }
    busy.hidden = true;
  }
  runExtract();
}

function analyze(prep, thr, object) {
  const result = object ? extractObject(object.img, object.sal, SIZE, thr) : extract(prep, thr);
  if (!result) return null;
  const features = measure(result.raw);
  const stats = toStats(features);
  return { canvas: result.canvas, features, stats, auto: autoName(features, stats) };
}

function runExtract() {
  if (cap.mode === 'object' && !cap.sal) return;
  const v = +$('#cap-thr').value;
  const r = cap.mode === 'object'
    ? analyze(null, Math.min(0.95, v / 45), { img: cap.work, sal: cap.sal })
    : analyze(cap.prep, v / 100);
  cap.result = r;
  const doll = $('#cap-doll');
  doll.querySelector('.doll-img')?.remove();
  $('#cap-fail').hidden = !!r;
  $('#btn-save').disabled = !r;
  $('#cap-stats').innerHTML = '';
  if (!r) return;
  r.canvas.className = 'doll-img';
  doll.appendChild(r.canvas);
  const s = r.stats;
  $('#cap-stats').innerHTML = `${badgeHTML(r.features.element)}<span class="chip">HP ${s.hp}</span><span class="chip">こうげき ${s.atk}</span>
    <span class="chip">ぼうぎょ ${s.def}</span><span class="chip">すばやさ ${s.spd}</span><span class="chip">うん ${s.luck}</span>`;
  $('#cap-name').placeholder = r.auto;
}
let thrRaf = 0;
$('#cap-thr').addEventListener('input', () => { cancelAnimationFrame(thrRaf); thrRaf = requestAnimationFrame(runExtract); });
$('#btn-retake').addEventListener('click', resetCapture);
$('#cap-mode').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b && b.dataset.mode !== cap.mode) setMode(b.dataset.mode); });

function makeChar(r, name) {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name || r.auto, img: r.canvas.toDataURL('image/png'),
    features: r.features, stats: r.stats, createdAt: Date.now(),
  };
}
$('#btn-save').addEventListener('click', async () => {
  if (!cap.result) return;
  const c = makeChar(cap.result, $('#cap-name').value.trim());
  await store.put(c); chars.push(c);
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  resetCapture(); show('dex'); openDetail(c.id);
  toast(store.isTemporary() ? 'とうろくしたよ（このブラウザでは とじると きえます）' : 'ずかんに とうろくしたよ！');
});

// 範囲えらび
const cropBox = $('#crop-box'), cropWrap = $('#crop-wrap');
function layoutCrop() {
  const { x0, y0, x1, y1 } = cap.crop;
  Object.assign(cropBox.style, { left: x0 * 100 + '%', top: y0 * 100 + '%', width: (x1 - x0) * 100 + '%', height: (y1 - y0) * 100 + '%' });
}
$('#btn-crop').addEventListener('click', () => {
  const cv = $('#crop-canvas');
  cv.width = cap.src.width; cv.height = cap.src.height;
  cv.getContext('2d').drawImage(cap.src, 0, 0);
  if (cap.crop.x0 === 0 && cap.crop.y0 === 0 && cap.crop.x1 === 1 && cap.crop.y1 === 1) cap.crop = { x0: 0.08, y0: 0.08, x1: 0.92, y1: 0.92 };
  layoutCrop();
  $('#cap-result').hidden = true; $('#cap-crop').hidden = false;
});
$('#btn-crop-ok').addEventListener('click', () => {
  $('#cap-crop').hidden = true; $('#cap-result').hidden = false;
  runPrepare();
});
let drag = null;
cropBox.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  cropBox.setPointerCapture(e.pointerId);
  drag = { h: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, start: { ...cap.crop } };
});
cropBox.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const rect = cropWrap.getBoundingClientRect();
  const dx = (e.clientX - drag.x) / rect.width, dy = (e.clientY - drag.y) / rect.height;
  const s = drag.start, c = { ...s }, MIN = 0.15;
  const cl = (v) => Math.max(0, Math.min(1, v));
  if (drag.h === 'move') {
    const mx = Math.max(-s.x0, Math.min(1 - s.x1, dx)), my = Math.max(-s.y0, Math.min(1 - s.y1, dy));
    c.x0 += mx; c.x1 += mx; c.y0 += my; c.y1 += my;
  } else {
    if (drag.h.includes('w')) c.x0 = Math.min(cl(s.x0 + dx), s.x1 - MIN);
    if (drag.h.includes('e')) c.x1 = Math.max(cl(s.x1 + dx), s.x0 + MIN);
    if (drag.h.includes('n')) c.y0 = Math.min(cl(s.y0 + dy), s.y1 - MIN);
    if (drag.h.includes('s')) c.y1 = Math.max(cl(s.y1 + dy), s.y0 + MIN);
  }
  cap.crop = c; layoutCrop();
});
const endDrag = () => { drag = null; };
cropBox.addEventListener('pointerup', endDrag);
cropBox.addEventListener('pointercancel', endDrag);

// おためしキャラ
$('#btn-samples').addEventListener('click', async () => {
  for (const s of SAMPLES) {
    const cv = s.draw();
    const img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    const prep = prepare(img);
    const r = analyze(prep, Math.round(autoThreshold(prep) * 100) / 100);
    if (!r) continue;
    const c = makeChar(r, s.name);
    await store.put(c); chars.push(c);
  }
  renderDex(); toast('おためしキャラを いれたよ');
});

// ---------- バトル ----------
let slots = [null, null];
let fast = false;
let battleRun = 0;

function renderSetup() {
  battleRun++;
  $('#bt-setup').hidden = false; $('#bt-arena').hidden = true;
  slots = slots.map((id) => (byId(id) ? id : null));
  $$('.slot').forEach((el, i) => {
    const c = byId(slots[i]);
    el.classList.toggle('filled', !!c);
    el.innerHTML = c
      ? `<div class="doll-box">${dollHTML(c)}</div><span class="nm">${esc(c.name)}</span>${badgeHTML(c.features.element)}<small>タップで かえる</small>`
      : `<span style="font-size:34px">＋</span>${i === 0 ? '1体目' : '2体目'}を えらぶ`;
  });
  $('#btn-fight').disabled = !(slots[0] && slots[1]);
  $('#bt-hint').textContent = chars.length < 2
    ? 'バトルには 2体 ひつようだよ。「ずかん」から おためしキャラも いれられます。'
    : 'すばやい方が たくさん うごき、ぞくせいの あいしょうで ダメージが かわるよ。';
}
$$('.slot').forEach((el) => el.addEventListener('click', () => {
  const i = +el.dataset.slot;
  if (!chars.length) { toast('さきに キャラを とりこんでね'); return; }
  openSheet(`<div class="sheet-head"><h3>${i === 0 ? '1体目' : '2体目'}を えらぶ</h3><button class="iconbtn" data-close>✕</button></div>
    <div class="picker">${chars.map((c) => cardHTML(c, slots[1 - i] === c.id ? 'off' : '')).join('')}</div>`);
  $('#sheet-body').onclick = (e) => {
    const card = e.target.closest('.card[data-id]');
    if (card) { slots[i] = card.dataset.id; closeSheet(); renderSetup(); }
  };
}));

const wait = (ms) => new Promise((r) => setTimeout(r, fast ? ms / 4 : ms));
function setHp(side, hp, max) {
  const box = $(`.hpbox[data-side="${side}"]`), ratio = hp / max;
  $('i', box).style.width = ratio * 100 + '%';
  $('i', box).style.backgroundColor = ratio > 0.5 ? '#4cb85c' : ratio > 0.2 ? '#e5a900' : '#e0452c';
  $('small', box).textContent = `HP ${hp} / ${max}`;
}

async function runBattle() {
  const run = ++battleRun;
  const pair = slots.map(byId);
  if (!pair[0] || !pair[1]) return;
  $('#bt-setup').hidden = true; $('#bt-arena').hidden = false;
  $('#bt-done').hidden = true; $('#bt-running').hidden = false;
  fast = false; $('#btn-fast').textContent = '⏩ はやおくり';
  const arena = $('#arena'), msg = $('#bt-msg');
  const fighters = $$('.fighter', arena);
  pair.forEach((c, i) => {
    fighters[i].style.height = 120 + Math.round(((c.stats.hp - 50) / 250) * 110) + 'px'; // HPが高いほど大きく見せる
    fighters[i].innerHTML = dollHTML(c);
    $(`.hpbox[data-side="${i}"] b`).innerHTML = `${ELEMENTS[c.features.element].icon} ${esc(c.name)}`;
    setHp(i, c.stats.hp, c.stats.hp);
  });
  window.scrollTo(0, 0);
  const { events, winner, timeout } = simulate(pair[0], pair[1]);
  msg.textContent = `${pair[0].name} VS ${pair[1].name}　バトル かいし！`;
  await wait(1100);

  for (const ev of events) {
    if (run !== battleRun) return;
    const me = fighters[ev.by], you = fighters[1 - ev.by], dir = ev.by === 0 ? 1 : -1;
    const dist = arena.clientWidth * 0.4 * dir, dur = fast ? 170 : 600;
    msg.textContent = `${pair[ev.by].name}の こうげき！`;
    me.style.zIndex = 3; you.style.zIndex = 2;
    me.animate([
      { transform: 'translate(0,0) rotate(0deg)', easing: 'ease-out' },
      { transform: `translate(${dist * 0.55}px,-46px) rotate(${dir * 8}deg)`, offset: 0.3, easing: 'ease-in' },
      { transform: `translate(${dist}px,0) rotate(${dir * 16}deg)`, offset: 0.5, easing: 'ease-out' },
      { transform: `translate(${dist * 0.45}px,-26px) rotate(0deg)`, offset: 0.75, easing: 'ease-in' },
      { transform: 'translate(0,0) rotate(0deg)' },
    ], { duration: dur });
    await new Promise((r) => setTimeout(r, dur / 2));
    if (run !== battleRun) return;
    // 当たった
    const doll = $('.doll', you);
    doll.classList.add('hit'); setTimeout(() => doll.classList.remove('hit'), 140);
    you.animate([
      { transform: 'translate(0,0) rotate(0)' },
      { transform: `translate(${dir * 14}px,0) rotate(${dir * 9}deg)` },
      { transform: `translate(${-dir * 6}px,0) rotate(${-dir * 4}deg)` },
      { transform: 'translate(0,0) rotate(0)' },
    ], { duration: fast ? 120 : 330, easing: 'ease-out' });
    const n = document.createElement('span');
    n.className = 'dmg' + (ev.crit ? ' crit' : '');
    n.textContent = ev.dmg + (ev.crit ? '!!' : '');
    const yr = you.getBoundingClientRect(), ar = arena.getBoundingClientRect();
    n.style.left = yr.left - ar.left + yr.width / 2 + 'px';
    n.style.top = Math.max(34, yr.top - ar.top - 6) + 'px';
    arena.appendChild(n); setTimeout(() => n.remove(), 950);
    setHp(0, ev.hp[0], pair[0].stats.hp); setHp(1, ev.hp[1], pair[1].stats.hp);
    const extra = [ev.crit ? 'クリーンヒット！' : '', ev.eff > 1 ? 'あいしょう ばっちり！' : ev.eff < 1 ? 'あいしょうが わるい…' : ''].filter(Boolean).join(' ');
    msg.textContent = `${pair[1 - ev.by].name}に ${ev.dmg} ダメージ！${extra ? ' ' + extra : ''}`;
    await wait(780);
  }
  if (run !== battleRun) return;
  const loser = $('.doll', fighters[1 - winner]);
  if (!timeout) { loser.classList.add('ko'); await wait(800); }
  if (run !== battleRun) return;
  $('.doll', fighters[winner]).classList.add('win');
  msg.textContent = timeout ? `時間ぎれ！ のこりHPで ${pair[winner].name}の かち！` : `🏆 ${pair[winner].name}の かち！`;
  $('#bt-done').hidden = false; $('#bt-running').hidden = true;
}
$('#btn-fight').addEventListener('click', runBattle);
$('#btn-again').addEventListener('click', runBattle);
$('#btn-reselect').addEventListener('click', renderSetup);
$('#btn-fast').addEventListener('click', () => { fast = !fast; $('#btn-fast').textContent = fast ? '▶️ ふつうの はやさ' : '⏩ はやおくり'; });

// ---------- はじまり ----------
store.getAll().then((list) => { chars = list; show('dex'); }).catch(() => show('dex'));
