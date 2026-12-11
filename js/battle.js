// 1対1の自動バトル。先に結果（できごとの列）を計算し、画面側はそれを順に再生する。
import { ELEMENTS } from './stats.js?v=5';

export function effectiveness(att, def) {
  if (ELEMENTS[att].beats.includes(def)) return 1.3;
  if (ELEMENTS[def].beats.includes(att)) return 0.8;
  return 1;
}

export function simulate(a, b, rnd = Math.random) {
  const f = [a, b].map((c) => ({ c, hp: c.stats.hp, gauge: 0 }));
  const events = [];
  for (let turn = 0; turn < 80; turn++) {
    // すばやさの分だけゲージがたまり、先に100に届いた方が動く
    let who = -1;
    while (who < 0) {
      f[0].gauge += f[0].c.stats.spd; f[1].gauge += f[1].c.stats.spd;
      const r0 = f[0].gauge >= 100, r1 = f[1].gauge >= 100;
      if (r0 && r1) who = f[0].gauge === f[1].gauge ? (rnd() < 0.5 ? 0 : 1) : (f[0].gauge > f[1].gauge ? 0 : 1);
      else if (r0) who = 0;
      else if (r1) who = 1;
    }
    f[who].gauge -= 100;
    const me = f[who], you = f[1 - who];
    const s = me.c.stats, t = you.c.stats;
    const eff = effectiveness(me.c.features.element, you.c.features.element);
    const crit = rnd() < 0.04 + s.luck * 0.002;
    const base = (s.atk * s.atk) / (s.atk + t.def) * 1.5 + 6;
    const dmg = Math.max(1, Math.round(base * (0.85 + rnd() * 0.3) * eff * (crit ? 1.6 : 1)));
    you.hp = Math.max(0, you.hp - dmg);
    events.push({ by: who, dmg, crit, eff, hp: [f[0].hp, f[1].hp] });
    if (you.hp === 0) return { events, winner: who };
  }
  // 決着がつかなければ、残りHPの割合が多い方の勝ち
  const r0 = f[0].hp / a.stats.hp, r1 = f[1].hp / b.stats.hp;
  return { events, winner: r0 >= r1 ? 0 : 1, timeout: true };
}
