// アプリ状態の読み込み・保存・移行・バックアップ
import { db } from './db.js';
import { SCHEMA_VERSION, DEFAULT_SETTINGS, APP_VERSION } from './config.js';
import { xpForAnswer } from './gamify.js';
import { dayKey } from './util.js';

export function emptyState() {
  return { schema: SCHEMA_VERSION, settings: { ...DEFAULT_SETTINGS }, profile: { xp: 0, selfExplain: 0 }, progress: {}, bookmarks: {}, notes: {}, studyTime: {}, cards: {}, logs: [], mocks: [] };
}
/** 旧版データを現行版へ移行。既存の履歴は必ず保持する。 */
export function migrate(data) {
  const s = { ...emptyState(), ...data };
  s.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  s.profile = { xp: 0, selfExplain: 0, ...(data.profile || {}) };
  if ((data.schema || 1) < 2) {
    // v1→v2: 学習時間の集計(studyTime)を追加。v1 は解答時間から復元する。
    s.studyTime = s.studyTime || {};
    for (const l of s.logs || []) { const k = dayKey(l.ts); s.studyTime[k] = (s.studyTime[k] || 0) + (l.ms || 0) / 60000; }
  }
  s.schema = SCHEMA_VERSION;
  return s;
}
/** 解答を記録して記憶状態を更新する（純粋関数に近い形：state を直接更新し、ログを返す） */
export function applyAnswer(state, srs, { id, field, rating, ok, ms, conf, reason, mode, now = Date.now() }) {
  let card = state.cards[id];
  const first = !card || card.reps === 0;
  const dueReview = !first && card.due <= now;
  if (!card) card = { id, ...srs.newCard(now), right: 0, wrong: 0 };
  const next = srs.review(card, rating, now);
  card = { ...card, ...next, right: card.right + (ok ? 1 : 0), wrong: card.wrong + (ok ? 0 : 1), lastMs: ms, lastConf: conf };
  state.cards[id] = card;
  const log = { ts: now, id, field, rating, ok, ms, conf, reason: reason || null, mode, first, dueReview };
  log.xp = xpForAnswer(log);
  state.logs.push(log);
  state.profile.xp += log.xp;
  const k = dayKey(now); state.studyTime[k] = (state.studyTime[k] || 0) + Math.min(ms || 0, 300000) / 60000;
  return { log, card };
}

// ---- 永続化 ----
export let S = emptyState();
const KV = ['schema', 'settings', 'profile', 'progress', 'bookmarks', 'notes', 'studyTime'];
export async function load() {
  const data = {};
  for (const k of KV) { const v = await db.get('kv', k); if (v !== undefined) data[k] = v; }
  data.cards = Object.fromEntries((await db.all('cards')).map(c => [c.id, c]));
  data.logs = await db.all('logs'); data.mocks = await db.all('mocks');
  S = migrate(data);
  if (data.schema !== SCHEMA_VERSION) await saveKV();
  return S;
}
export async function saveKV(keys = KV) { for (const k of keys) await db.put('kv', S[k], k); }
export async function persistAnswer({ log, card }) { await db.put('cards', card); await db.put('logs', log); await saveKV(['profile', 'studyTime']); }
export async function addMock(m) { S.mocks.push(m); await db.put('mocks', m); }
export function addStudyMinutes(min) { const k = dayKey(); S.studyTime[k] = (S.studyTime[k] || 0) + min; return saveKV(['studyTime']); }

export function exportData() { return JSON.stringify({ app: 'fe-master', appVersion: APP_VERSION, exportedAt: new Date().toISOString(), ...S }, null, 1); }
export function parseImport(text) {
  const d = JSON.parse(text);
  if (d.app !== 'fe-master' || !Array.isArray(d.logs) || typeof d.cards !== 'object') throw new Error('FE Master のバックアップファイルではありません');
  return migrate(d);
}
export async function importData(text) {
  const next = parseImport(text);
  for (const s of ['cards', 'logs', 'mocks']) await db.clear(s);
  S = next;
  await db.bulk('cards', Object.values(S.cards));
  await db.bulk('logs', S.logs.map(({ n, ...l }) => l)); await db.bulk('mocks', S.mocks.map(({ n, ...m }) => m));
  await saveKV();
}
export async function resetAll() { for (const s of ['kv', 'cards', 'logs', 'mocks']) await db.clear(s); S = emptyState(); }
