// 依存ライブラリなしの小さなSVGグラフ。すべて実データから描画する。データが無い場合は「データなし」を表示。
import { h } from './dom.js';
const W = 320, H = 150, PAD = { l: 30, r: 8, t: 10, b: 22 };
const svg = (inner, label, vb = `0 0 ${W} ${H}`) => h('div', { class: 'chart', role: 'img', 'aria-label': label, html: `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>` });
const empty = msg => h('p', { class: 'muted small' }, msg || 'まだデータがありません。学習すると表示されます。');
const X = (i, n) => PAD.l + (n <= 1 ? 0 : i * (W - PAD.l - PAD.r) / (n - 1)), Y = (v, max) => H - PAD.b - v / max * (H - PAD.t - PAD.b);
const axes = (max, unit, ticks = 4) => Array.from({ length: ticks + 1 }, (_, i) => { const v = max * i / ticks, y = Y(v, max); return `<line class="ax" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y}" y2="${y}"/><text x="${PAD.l - 4}" y="${y + 3}" text-anchor="end">${Math.round(v)}${unit}</text>`; }).join('');
const xl = (labels) => labels.map((t, i) => (i % Math.ceil(labels.length / 5) === 0) ? `<text x="${X(i, labels.length)}" y="${H - 6}" text-anchor="middle">${t}</text>` : '').join('');

/** 折れ線（値は0〜1の割合、nullは欠損として線を切る） */
export function lineChart(pts, label, color = 'var(--green)') {
  if (!pts.some(p => p.v != null)) return empty();
  let d = '', pen = false, dots = '';
  pts.forEach((p, i) => { if (p.v == null) { pen = false; return; } const x = X(i, pts.length), y = Y(p.v * 100, 100); d += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; pen = true; dots += `<circle cx="${x}" cy="${y}" r="3" fill="${color}"/>`; });
  return svg(axes(100, '%') + xl(pts.map(p => p.x)) + `<path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>` + dots, `${label}。` + pts.filter(p => p.v != null).map(p => `${p.x} ${Math.round(p.v * 100)}%`).join('、'));
}
export function barChart(items, label, unit = '', color = 'var(--blue)') {
  const max = Math.max(...items.map(i => i.v), 0);
  if (!max) return empty();
  const top = niceMax(max), bw = (W - PAD.l - PAD.r) / items.length;
  const bars = items.map((it, i) => { const y = Y(it.v, top); return `<rect x="${PAD.l + i * bw + 1.5}" y="${y}" width="${Math.max(2, bw - 3)}" height="${H - PAD.b - y}" rx="2" fill="${color}"/>`; }).join('');
  const lab = items.map((it, i) => (i % Math.ceil(items.length / 5) === 0) ? `<text x="${PAD.l + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${it.x}</text>` : '').join('');
  return svg(axes(top, unit) + bars + lab, `${label}。` + items.filter(i => i.v).map(i => `${i.x} ${i.v}${unit}`).join('、'));
}
const niceMax = m => { const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p) * p >= 4 ? Math.ceil(m / p) * p : 4; };
/** レーダーチャート（値0〜1、nullは「未評価」として0の位置に白抜き） */
export function radar(axesData, label) {
  if (!axesData.some(a => a.v != null)) return empty('解答データがたまると、分野別の正答率が表示されます。');
  const cx = 160, cy = 120, R = 82, n = axesData.length, pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  let g = '';
  for (const k of [.25, .5, .75, 1]) g += `<polygon points="${axesData.map((_, i) => pt(i, R * k).join(',')).join(' ')}" fill="none" class="ax"/>`;
  axesData.forEach((a, i) => { const [x, y] = pt(i, R), [tx, ty] = pt(i, R + 14); g += `<line class="ax" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/><text x="${tx}" y="${ty + 3}" text-anchor="${tx < cx - 5 ? 'end' : tx > cx + 5 ? 'start' : 'middle'}">${a.label}</text>`; });
  g += `<polygon points="${axesData.map((a, i) => pt(i, R * (a.v ?? 0)).join(',')).join(' ')}" fill="var(--green)" fill-opacity=".25" stroke="var(--green)" stroke-width="2"/>`;
  axesData.forEach((a, i) => { const [x, y] = pt(i, R * (a.v ?? 0)); g += `<circle cx="${x}" cy="${y}" r="3.5" fill="${a.v == null ? 'var(--card)' : 'var(--green)'}" stroke="var(--green)"/>`; });
  return svg(g, `${label}。` + axesData.map(a => `${a.label} ${a.v == null ? '未評価' : Math.round(a.v * 100) + '%'}`).join('、'), '0 0 320 240');
}
export function donut(parts, label, center = '') {
  const tot = parts.reduce((s, p) => s + p.v, 0); if (!tot) return empty();
  const r = 48, C = 2 * Math.PI * r; let off = 0, g = '';
  for (const p of parts) { const len = C * p.v / tot; g += `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${p.color}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; }
  g += `<text x="70" y="75" text-anchor="middle" style="font-size:16px;font-weight:800;fill:var(--ink)">${center}</text>`;
  parts.forEach((p, i) => g += `<rect x="150" y="${28 + i * 22}" width="10" height="10" rx="2" fill="${p.color}"/><text x="166" y="${37 + i * 22}" style="font-size:11px">${p.label} ${p.v}</text>`);
  return svg(g, `${label}。` + parts.map(p => `${p.label} ${p.v}`).join('、'), '0 0 320 140');
}
/** 忘却曲線の推定グラフ：fn(day) → 推定想起確率 */
export function curveChart(series, maxDays, label) {
  if (!series.length) return empty('復習した項目ができると、推定の忘却曲線が表示されます。');
  const colors = ['var(--red)', 'var(--blue)', 'var(--green)'], n = 40; let g = axes(100, '%');
  for (const d of [0, .25, .5, .75, 1]) g += `<text x="${PAD.l + d * (W - PAD.l - PAD.r)}" y="${H - 6}" text-anchor="middle">${Math.round(maxDays * d)}日</text>`;
  series.forEach((s, k) => { let d = ''; for (let i = 0; i <= n; i++) { const t = maxDays * i / n; d += `${i ? 'L' : 'M'}${(PAD.l + i / n * (W - PAD.l - PAD.r)).toFixed(1)} ${Y(s.fn(t) * 100, 100).toFixed(1)}`; } g += `<path d="${d}" fill="none" stroke="${colors[k % 3]}" stroke-width="2"/><text x="${W - PAD.r}" y="${PAD.t + 10 + k * 12}" text-anchor="end" style="fill:${colors[k % 3]}">${s.label}</text>`; });
  return svg(g, label);
}
export function heatmap(days) { // days: [{day, min}] 古い順
  const box = h('div', { class: 'heat', role: 'img', 'aria-label': '学習カレンダー。' + days.filter(d => d.min > 0).map(d => `${d.day} ${d.min}分`).join('、') });
  for (const d of days) box.append(h('i', { 'data-l': d.min >= 60 ? 3 : d.min >= 20 ? 2 : d.min > 0 ? 1 : 0, title: `${d.day}: ${d.min}分` }));
  return box;
}
