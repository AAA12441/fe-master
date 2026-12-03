// ゲーミフィケーション：理解・復習・定着に対してのみ報酬を与える。起動や連打には与えない。連続記録の喪失による罰則はない。
import { dayKey, addDays } from './util.js';

/** 解答1件のXP。期限到来の復習に正解＝定着の証拠なので最も高い。短時間の連打（1.5秒未満）は0。 */
export function xpForAnswer(log) {
  if (log.ms != null && log.ms < 1500) return 0;
  if (!log.ok) return log.reason ? 3 : 1;           // 間違いの原因を振り返ったら加点
  if (log.conf === 'guess') return 3;               // 勘での正解は定着とみなさない
  return log.dueReview ? 12 : 8;
}
export const XP_LESSON = 30, XP_SELF_EXPLAIN = 10, XP_SCENARIO = 25;
export const levelOf = xp => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = lv => 40 * (lv - 1) ** 2;
const TITLES = [[1, 'IT初心者'], [4, 'IT見習い'], [8, 'ITエンジニア候補'], [13, 'ITエンジニア'], [20, 'ITアーキテクト']];
export const titleOf = lv => TITLES.filter(([l]) => lv >= l).pop()[1];
// 分野別の称号：その分野で「自信あり/たぶん」の正解が一定数に達したら付与
export const FIELD_TITLES = { f10: 'ネットワーク見習い', f09: 'データベース管理者', f11: 'セキュリティエンジニア', f02: 'アルゴリズムマスター' };

/** 連続学習日数（今日まだ学習していなくても、昨日まで続いていれば維持して表示） */
export function streak(logs, today = dayKey()) {
  const days = new Set(logs.map(l => dayKey(l.ts)));
  let d = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function missions(state, today = dayKey()) {
  const todays = state.logs.filter(l => dayKey(l.ts) === today);
  const weekStart = addDays(today, -6);
  const week = state.logs.filter(l => dayKey(l.ts) >= weekStart);
  const lessonsToday = Object.values(state.progress).filter(p => p.done && dayKey(p.done) === today).length;
  const m = (id, label, cur, goal) => ({ id, label, cur: Math.min(cur, goal), goal, done: cur >= goal });
  return {
    daily: [
      m('d-review', '期限の来た復習に5問正解する', todays.filter(l => l.dueReview && l.ok).length, 5),
      m('d-lesson', '新しい教材を1つ完了する', lessonsToday, 1),
      m('d-reflect', '間違いの原因を1回記録する', todays.filter(l => !l.ok && l.reason).length, 1)
    ],
    weekly: [
      m('w-days', '今週4日以上学習する', new Set(week.map(l => dayKey(l.ts))).size, 4),
      m('w-mix', '総合演習（分野混合）で20問解く', week.filter(l => l.mode === 'mix').length, 20)
    ]
  };
}
export function badges(state) {
  const ok = state.logs.filter(l => l.ok && l.conf !== 'guess');
  const out = [];
  const add = (id, label, cond) => cond && out.push({ id, label });
  add('first', 'はじめの一歩（初回解答）', state.logs.length > 0);
  add('review10', '復習の習慣（期限復習に10回正解）', ok.filter(l => l.dueReview).length >= 10);
  add('lessons5', '教材5つ完了', Object.values(state.progress).filter(p => p.done).length >= 5);
  add('mock1', '模擬試験を1回完了', state.mocks.length >= 1);
  for (const [f, label] of Object.entries(FIELD_TITLES)) add('t-' + f, '称号：' + label, ok.filter(l => l.field === f).length >= 15);
  return out;
}
