// 汎用ユーティリティ（DOM非依存の関数はテスト対象）
export const DAY = 86400000;

/** 端末（または指定タイムゾーン）の暦日キー YYYY-MM-DD。保存はUTCミリ秒、日付判定のみローカル。 */
export function dayKey(ts = Date.now(), timeZone) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return f.format(new Date(ts));
}
/** 暦日キーに n 日を加える（夏時間の影響を受けないようUTC正午で計算） */
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n, 12));
  return t.toISOString().slice(0, 10);
}
export function diffDays(a, b) { // b - a （日数）
  const p = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(b) - p(a)) / DAY);
}
export function weekdayOf(key) { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
export const isHoliday = key => { const w = weekdayOf(key); return w === 0 || w === 6; }; // 祝日は未対応（土日のみ）

/** 再現可能な乱数（mulberry32） */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** 選択肢を安全にシャッフル。fixedOrder（「上記すべて」等や数値順）の場合は並べ替えない。戻り値: {order, correctPos} */
export function shuffleChoices(q, rand = Math.random) {
  const idx = q.choices.map((_, i) => i);
  const order = q.fixedOrder ? idx : shuffle(idx, rand);
  return { order, correctPos: order.indexOf(q.answer) };
}
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const sum = a => a.reduce((s, x) => s + x, 0);
export const avg = a => a.length ? sum(a) / a.length : 0;
export const pct = (n, d) => d ? Math.round(100 * n / d) : null;
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/** 記述解答の正規化（全角英数→半角、空白除去、小文字化） */
export function normalizeAnswer(s) {
  return String(s ?? '').replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\s　]/g, '').toLowerCase();
}
export function fmtMin(min) { min = Math.round(min); return min >= 60 ? `${Math.floor(min / 60)}時間${min % 60 ? (min % 60) + '分' : ''}` : `${min}分`; }
