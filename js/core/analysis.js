// 学習分析（ルールベース。AIは使用していない）
import { dayKey, addDays, avg, pct, DAY } from './util.js';

const solid = l => l.ok && l.conf !== 'guess';            // 「理解して正解」とみなす条件（勘は除外）
/** 分野別の統計と弱点スコア（0〜1、高いほど弱い） */
export function fieldStats(logs, cards, itemsByField, now = Date.now()) {
  const out = {};
  for (const [f, items] of Object.entries(itemsByField)) {
    const ls = logs.filter(l => l.field === f);
    const first = ls.filter(l => l.first), rev = ls.filter(l => !l.first);
    const medMs = median(ls.filter(l => l.ok).map(l => l.ms).filter(Boolean));
    const wrongById = {}; ls.filter(l => !l.ok).forEach(l => wrongById[l.id] = (wrongById[l.id] || 0) + 1);
    const seen = items.filter(i => cards[i.id]?.reps > 0).length;
    const last = ls.length ? ls[ls.length - 1].ts : null;
    const s = {
      field: f, total: items.length, seen, answers: ls.length,
      firstAcc: rate(first, l => l.ok), reviewAcc: rate(rev, l => l.ok), solidAcc: rate(ls, solid),
      luckyRate: rate(ls.filter(l => l.ok), l => l.conf === 'guess'),   // 正解のうち「勘」と自己申告した割合
      overconfRate: rate(ls.filter(l => l.conf === 'sure'), l => !l.ok), // 「自信あり」で誤答＝用語の混同などの兆候
      repeatMiss: Object.values(wrongById).filter(n => n >= 2).length, medMs, last,
      daysSince: last ? Math.floor((now - last) / DAY) : null
    };
    // 弱点スコア：定着した正答率・復習時正答率・同じ誤りの反復・未着手を組み合わせる。解答5件未満は判定しない。
    s.weak = s.answers < 5 ? null : Math.min(1,
      0.45 * (1 - (s.solidAcc ?? 0)) + 0.25 * (1 - (s.reviewAcc ?? s.firstAcc ?? 0)) + 0.15 * Math.min(1, s.repeatMiss / 3) + 0.15 * (s.overconfRate ?? 0));
    out[f] = s;
  }
  return out;
}
const rate = (arr, fn) => arr.length ? arr.filter(fn).length / arr.length : null;
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** 日別の推移（正答率・解答数・学習時間） */
export function daily(logs, studyTime, days = 14, today = dayKey()) {
  return Array.from({ length: days }, (_, i) => {
    const k = addDays(today, i - days + 1), ls = logs.filter(l => dayKey(l.ts) === k);
    return { day: k, n: ls.length, acc: ls.length ? ls.filter(l => l.ok).length / ls.length : null, min: Math.round(studyTime[k] || 0) };
  });
}
/** 今後の復習予定数（日別） */
export function forecast(cards, days = 14, today = dayKey()) {
  const out = Array.from({ length: days }, (_, i) => ({ day: addDays(today, i), n: 0 }));
  for (const c of Object.values(cards)) { if (!c.reps) continue; const k = dayKey(c.due); const i = k <= today ? 0 : out.findIndex(o => o.day === k); if (i >= 0) out[i].n++; }
  return out;
}
/** 推定記憶定着度：学習済み項目の推定想起確率の平均（モデル推定値） */
export function retention(cards, srs, now = Date.now()) {
  const rs = Object.values(cards).map(c => srs.retrievability(c, now)).filter(r => r != null);
  return rs.length ? avg(rs) : null;
}
/**
 * 合格準備度（0〜100）。統計的に検証された合格確率ではない。
 * データが少ない場合は status='unknown'（判定不能）または 'provisional'（暫定）。
 */
export function readiness({ logs, cards, mocks, questions, lessons, progress, srs, now = Date.now() }) {
  const qA = questions.filter(q => q.subject === 'A'), qB = questions.filter(q => q.subject === 'B');
  const ids = s => new Set((s === 'A' ? qA : qB).map(q => q.id));
  const acc = s => { const set = ids(s), ls = logs.filter(l => set.has(l.id) && l.first); return { n: ls.length, v: rate(ls, l => l.ok) }; };
  const a = acc('A'), b = acc('B');
  const coverage = (Object.values(progress).filter(p => p.done).length + Object.values(cards).filter(c => c.reps > 0).length) / (lessons.length + questions.length);
  const ret = retention(cards, srs, now);
  const lastMock = mocks.length ? mocks[mocks.length - 1].rate : null;
  const days14 = new Set(logs.filter(l => now - l.ts < 14 * DAY).map(l => dayKey(l.ts))).size;
  const comps = [
    { key: '科目A 初見正答率', v: a.v, w: 0.25, n: a.n }, { key: '科目B 初見正答率', v: b.v, w: 0.2, n: b.n },
    { key: '学習範囲のカバー率（収録教材に対して）', v: coverage, w: 0.2 }, { key: '推定記憶定着度', v: ret, w: 0.15 },
    { key: '直近の模擬試験 正答率', v: lastMock, w: 0.15 }, { key: '学習の継続（直近14日の学習日数）', v: Math.min(1, days14 / 10), w: 0.05 }
  ];
  const have = comps.filter(c => c.v != null), wsum = have.reduce((s, c) => s + c.w, 0);
  const score = wsum ? Math.round(100 * have.reduce((s, c) => s + c.v * c.w, 0) / wsum) : null;
  const status = logs.length < 30 || a.n < 15 ? 'unknown' : (logs.length < 150 || !mocks.length || b.n < 8) ? 'provisional' : 'ok';
  return { score: status === 'unknown' ? null : score, status, comps, answers: logs.length };
}
/** 学習アドバイス（ルールベース）。action は画面遷移の指示。 */
export function advise({ stats, fieldName, dueCount, plan, lessonsByField, cards, logs, now = Date.now() }) {
  const tips = [];
  if (dueCount > 0) tips.push({ pri: 90, text: `復習の時期が来た項目が ${dueCount} 件あります。忘れる前に思い出すと定着しやすくなります。`, action: { go: 'review', mode: 'due' }, label: '復習を始める' });
  const ranked = Object.values(stats).filter(s => s.weak != null).sort((x, y) => y.weak - x.weak);
  const best = [...ranked].reverse()[0], worst = ranked[0];
  if (worst && worst.weak >= 0.35) {
    const les = (lessonsByField[worst.field] || [])[0];
    const head = best && best.field !== worst.field && best.weak < 0.2 ? `「${fieldName(best.field)}」は安定していますが、` : '';
    tips.push({ pri: 80, text: `${head}「${fieldName(worst.field)}」の理解が不足しています（理解して正解できた割合 ${pct(worst.solidAcc ?? 0, 1)}%）。`, action: les ? { go: 'lesson', id: les.id } : { go: 'review', mode: 'field', field: worst.field }, label: les ? '基礎教材を復習する' : 'この分野を演習する' });
  }
  for (const s of ranked) {
    if (s.repeatMiss >= 2) tips.push({ pri: 70, text: `「${fieldName(s.field)}」で同じ問題を繰り返し間違えています（${s.repeatMiss} 問）。解説を読み、なぜ他の選択肢が誤りかを説明してみましょう。`, action: { go: 'review', mode: 'wrong', field: s.field }, label: '間違えた問題を解く' });
    if (s.luckyRate != null && s.luckyRate >= 0.3 && s.answers >= 6) tips.push({ pri: 60, text: `「${fieldName(s.field)}」は正解の ${pct(s.luckyRate, 1)}% が「勘」です。正答率ほどには定着していない可能性があります。`, action: { go: 'review', mode: 'field', field: s.field }, label: '類題で確かめる' });
    if (s.overconfRate != null && s.overconfRate >= 0.3 && s.answers >= 6) tips.push({ pri: 65, text: `「${fieldName(s.field)}」で「自信あり」の誤答が目立ちます。似た用語を混同していないか確認しましょう。`, action: { go: 'review', mode: 'wrong', field: s.field }, label: '誤答を見直す' });
  }
  const reasons = {}; logs.filter(l => !l.ok && l.reason && now - l.ts < 14 * DAY).forEach(l => reasons[l.reason] = (reasons[l.reason] || 0) + 1);
  const top = Object.entries(reasons).sort((x, y) => y[1] - x[1])[0];
  if (top && top[1] >= 3) tips.push({ pri: 55, text: `直近2週間の誤答原因で最も多いのは「${top[0]}」（${top[1]} 回）です。${top[0] === '計算ミス' ? '途中式を書く習慣をつけましょう。' : top[0] === '問題文の読み間違い' ? '「適切でないもの」「最大」などの条件に印を付けましょう。' : ''}`, action: { go: 'analysis' }, label: '分析を見る' });
  if (plan?.hasDate && !plan.feasible) tips.push({ pri: 85, text: `試験日までの学習可能時間（約${Math.round(plan.availMin / 60)}時間）が、推定必要時間（約${Math.round(plan.needMin / 60)}時間）を下回っています。1日の学習時間か試験日の見直しを検討してください。`, action: { go: 'settings' }, label: '計画を見直す' });
  if (plan?.today?.nextLessons?.length && !tips.some(t => t.action.go === 'lesson')) tips.push({ pri: 40, text: '次の教材に進みましょう。前提となる教材は学習済みです。', action: { go: 'lesson', id: plan.today.nextLessons[0] }, label: '教材を開く' });
  if (!logs.length) tips.push({ pri: 100, text: 'まずは「今日の学習を始める」から最初の教材に取り組みましょう。学習データがたまると、ここに分析に基づく提案が表示されます。', action: { go: 'session' }, label: '今日の学習を始める' });
  return tips.sort((x, y) => y.pri - x.pri).slice(0, 5);
}
