import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import { dayKey, addDays, diffDays, isHoliday, shuffleChoices, rng, normalizeAnswer } from '../js/core/util.js';
import { makeSrs } from '../js/core/srs.js';
import { emptyState, applyAnswer, migrate, parseImport } from '../js/core/store.js';
import { xpForAnswer, streak, levelOf } from '../js/core/gamify.js';
import { buildPlan, sessionSplit, reviewQueue, nextLessons } from '../js/core/planner.js';
import { readiness, fieldStats, forecast } from '../js/core/analysis.js';
import { LESSONS } from '../js/data/lessons.js'; import { QUESTIONS } from '../js/data/questions.js';
const lib = createRequire(import.meta.url)('../vendor/ts-fsrs.umd.js');
const srs = makeSrs(lib, { fuzz: false }); const D = 86400000, T0 = Date.UTC(2026, 11, 1, 3);

test('日付: タイムゾーンごとに暦日が決まる', () => {
  const t = Date.UTC(2026, 11, 3, 16, 30); // UTC 16:30 = 上海 翌0:30 / 東京 翌1:30
  assert.equal(dayKey(t, 'UTC'), '2026-12-03'); assert.equal(dayKey(t, 'Asia/Shanghai'), '2026-12-04'); assert.equal(dayKey(t, 'Asia/Tokyo'), '2026-12-04');
});
test('日付: 月末・年またぎ・うるう年', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(diffDays('2026-12-03', '2027-04-18'), 136); assert.equal(isHoliday('2026-12-05'), true); assert.equal(isHoliday('2026-12-03'), false);
});
test('シャッフル: 正解位置が追跡され、全選択肢が残る', () => {
  const q = QUESTIONS[0]; const seen = new Set();
  for (let s = 1; s <= 50; s++) { const { order, correctPos } = shuffleChoices(q, rng(s)); assert.equal(order[correctPos], q.answer); assert.deepEqual([...order].sort(), [0, 1, 2, 3]); seen.add(correctPos); }
  assert.ok(seen.size >= 3, '正解位置が偏らない');
  assert.deepEqual(shuffleChoices({ ...q, fixedOrder: true }).order, [0, 1, 2, 3]);
});
test('FSRS: 正解を重ねると間隔が伸び、忘れると短くなる', () => {
  let c = srs.newCard(T0), now = T0; const iv = [];
  for (let i = 0; i < 5; i++) { c = srs.review(c, 3, now); iv.push(c.due - now); now = c.due; }
  assert.ok(iv[4] > iv[2] && iv[2] > iv[0], JSON.stringify(iv));
  const stab = c.stability; const lapse = srs.review(c, 1, now);
  assert.ok(lapse.stability < stab); assert.ok(lapse.due - now < iv[4]); assert.equal(lapse.lapses, 1);
});
test('FSRS: 評価が高いほど次回が遠い／想起確率は時間とともに下がる', () => {
  let c = srs.review(srs.newCard(T0), 3, T0); c = srs.review(c, 3, c.due); const now = c.due;
  const due = r => srs.review(c, r, now).due; assert.ok(due(2) <= due(3) && due(3) < due(4)); assert.ok(due(1) < due(3));
  const n = srs.review(c, 3, now); const r1 = srs.retrievability(n, now + D), r9 = srs.retrievability(n, now + 30 * D);
  assert.ok(r1 > r9 && r1 <= 1 && r9 > 0); assert.equal(srs.retrievability(srs.newCard(T0), T0), null);
  assert.ok(Math.abs(srs.curve(n.stability, n.stability) - 0.9) < 0.01, '安定性の日数で想起確率は約90%');
  assert.throws(() => srs.review(c, 5, now));
});
test('解答記録: 統計・履歴・XPが更新される', () => {
  const s = emptyState();
  const a = applyAnswer(s, srs, { id: 'a001', field: 'f01', rating: 3, ok: true, ms: 8000, conf: 'sure', mode: 'quiz', now: T0 });
  assert.equal(a.log.first, true); assert.equal(a.log.dueReview, false); assert.equal(a.log.xp, 8); assert.equal(s.cards.a001.right, 1);
  const b = applyAnswer(s, srs, { id: 'a001', field: 'f01', rating: 3, ok: true, ms: 8000, conf: 'sure', mode: 'due', now: s.cards.a001.due + 1 });
  assert.equal(b.log.dueReview, true); assert.equal(b.log.xp, 12);
  applyAnswer(s, srs, { id: 'a002', field: 'f01', rating: 1, ok: false, ms: 9000, conf: 'maybe', reason: '計算ミス', mode: 'quiz', now: T0 });
  assert.equal(s.cards.a002.wrong, 1); assert.equal(s.logs.length, 3); assert.equal(s.profile.xp, 8 + 12 + 3);
});
test('XP: 連打・勘には報酬を与えない／レベル計算', () => {
  assert.equal(xpForAnswer({ ok: true, ms: 500, conf: 'sure' }), 0); assert.equal(xpForAnswer({ ok: true, ms: 5000, conf: 'guess' }), 3);
  assert.equal(levelOf(0), 1); assert.equal(levelOf(40), 2); assert.equal(levelOf(160), 3);
});
test('連続記録: 今日未学習でも昨日までの記録を維持（罰則なし）', () => {
  const logs = ['2026-12-01', '2026-12-02'].map(d => ({ ts: Date.parse(d + 'T12:00:00') }));
  assert.equal(streak(logs, '2026-12-03'), 2); assert.equal(streak(logs, '2026-12-02'), 2); assert.equal(streak(logs, '2026-12-05'), 0);
});
test('データ移行: v1のバックアップを読み込んでも履歴が残る', () => {
  const v1 = { app: 'fe-master', schema: 1, settings: { examDate: '2027-04-18' }, cards: { a001: { id: 'a001', reps: 1 } }, logs: [{ ts: T0, id: 'a001', ok: true, ms: 60000 }] };
  const s = parseImport(JSON.stringify(v1));
  assert.equal(s.schema, 2); assert.equal(s.logs.length, 1); assert.equal(s.settings.weekdayMin, 60); assert.equal(s.settings.examDate, '2027-04-18');
  assert.equal(Object.values(s.studyTime)[0], 1); assert.throws(() => parseImport('{"foo":1}'));
});
test('バックアップ: エクスポート→インポートで同じ状態に戻る', () => {
  const s = emptyState(); applyAnswer(s, srs, { id: 'a001', field: 'f01', rating: 4, ok: true, ms: 7000, conf: 'sure', mode: 'quiz', now: T0 });
  const back = parseImport(JSON.stringify({ app: 'fe-master', ...s })); assert.deepEqual(back.cards, s.cards); assert.deepEqual(back.logs, s.logs);
});
test('計画: 残り日数から再計算され、時間不足を検出する', () => {
  const base = { lessons: LESSONS, progress: {}, questions: QUESTIONS, cards: {} };
  const st = { weekdayMin: 60, holidayMin: 120, weakFields: [] };
  const p = buildPlan({ ...base, settings: { ...st, examDate: '2027-03-03' }, today: '2026-12-03' });
  assert.equal(p.daysLeft, 90); assert.ok(p.feasible); assert.equal(p.phases.length, 3); assert.ok(p.mockDates.length >= 1 && p.mockDates.every(isHoliday));
  const late = buildPlan({ ...base, settings: { ...st, examDate: '2026-12-05' }, today: '2026-12-03' });
  assert.equal(late.feasible, false);
  const done = buildPlan({ ...base, progress: { 'l-radix': { done: T0 } }, settings: { ...st, examDate: '2027-03-03' }, today: '2026-12-10' });
  assert.ok(done.needMin < p.needMin && done.daysLeft === 83, '学習が進む/日が経つと再計算される');
  assert.equal(buildPlan({ ...base, settings: st, today: '2026-12-05' }).today.minutes, 120);
});
test('計画: 前提教材が未完了の教材は先に出さない', () => {
  const next = nextLessons(LESSONS, { weakFields: ['f10'] }, 20).map(l => l.id);
  assert.ok(!next.includes('l-subnet') && !next.includes('l-logic') && next.includes('l-radix'));
  assert.equal(next[0], 'l-tcp', '苦手分野を優先');
});
test('セッション配分: 合計が指定時間に近く、復習過多でも半分まで', () => {
  for (const m of [5, 10, 15, 60, 120]) { const s = sessionSplit(m, 10); const tot = s.review + s.learn + s.practice + s.quiz + s.reflect; assert.ok(Math.abs(tot - m) <= 2, `${m}: ${tot}`); }
  assert.deepEqual(sessionSplit(60, 13), { review: 10, learn: 20, practice: 10, quiz: 15, reflect: 5 });
  assert.equal(sessionSplit(60, 500).review, 30); assert.equal(sessionSplit(60, 0).review, 0);
});
test('復習キュー: 上限で打ち切り、忘れかけの項目を優先', () => {
  const s = emptyState();
  for (const [i, id] of ['x1', 'x2', 'x3'].entries()) applyAnswer(s, srs, { id, rating: 3, ok: true, ms: 5000, now: T0 - i * 20 * D });
  const q = reviewQueue(s.cards, srs, T0 + 40 * D, { cap: 2 });
  assert.equal(q.total, 3); assert.equal(q.items.length, 2); assert.equal(q.deferred, 1); assert.equal(q.items[0].id, 'x3');
});
test('準備度: データ不足なら判定不能、数値を出さない', () => {
  const r = readiness({ logs: [], cards: {}, mocks: [], questions: QUESTIONS, lessons: LESSONS, progress: {}, srs });
  assert.equal(r.status, 'unknown'); assert.equal(r.score, null);
});
test('弱点分析: 勘の正解と自信ありの誤答を区別する', () => {
  const mk = (ok, conf, id = 'q') => ({ field: 'f01', id, ok, conf, ms: 5000, first: true, ts: T0 });
  const st = fieldStats([mk(true, 'guess'), mk(true, 'guess'), mk(true, 'sure'), mk(false, 'sure'), mk(false, 'sure'), mk(false, 'maybe')], {}, { f01: [{ id: 'q' }] }, T0);
  assert.equal(st.f01.firstAcc, 0.5); assert.ok(Math.abs(st.f01.solidAcc - 1 / 6) < 1e-9); assert.ok(Math.abs(st.f01.luckyRate - 2 / 3) < 1e-9); assert.ok(Math.abs(st.f01.overconfRate - 2 / 3) < 1e-9); assert.equal(st.f01.repeatMiss, 1); assert.ok(st.f01.weak > 0.5);
});
test('復習予定: 期限切れは今日に集計', () => {
  const f = forecast({ a: { reps: 1, due: Date.parse('2026-12-01T12:00:00') }, b: { reps: 1, due: Date.parse('2026-12-05T12:00:00') }, c: { reps: 0, due: 0 } }, 7, '2026-12-03');
  assert.equal(f[0].n, 1); assert.equal(f[2].n, 1);
});
test('記述解答の正規化', () => { assert.equal(normalizeAnswer(' １１１１　'), '1111'); assert.equal(normalizeAnswer('ＡＢc'), 'abc'); });
