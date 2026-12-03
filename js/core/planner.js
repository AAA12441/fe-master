// 学習計画：毎回「残り」から再計算する（学習できない日があっても自動で引き直される）
import { dayKey, addDays, diffDays, isHoliday, clamp } from './util.js';
import { SESSION_RATIO } from './config.js';

/** 復習キュー：期限到来の項目を「忘れかけ度 × 重要度」で優先付けし、上限件数で打ち切る */
export function reviewQueue(cards, srs, now = Date.now(), { cap = Infinity, weight = () => 1 } = {}) {
  const due = Object.values(cards).filter(c => c.reps > 0 && c.due <= now).map(c => {
    const r = srs.retrievability(c, now) ?? 0;
    return { id: c.id, r, pri: (1 - r) * weight(c.id) + (c.wrong > c.right ? 0.2 : 0) };
  }).sort((a, b) => b.pri - a.pri);
  return { total: due.length, items: due.slice(0, cap), deferred: Math.max(0, due.length - cap) };
}
/** セッションの時間配分（分）。復習がたまっているときは復習を増やし新規を減らす。 */
export function sessionSplit(minutes, dueCount, newAvailable = true) {
  const base = 60, r = { ...SESSION_RATIO };
  const need = dueCount * 0.75; // 1項目あたり約45秒と仮定
  let review = clamp(need, minutes * (r.review / base) * 0.5, minutes * 0.5);
  if (dueCount === 0) review = 0;
  const reflect = minutes >= 20 ? Math.min(5, Math.max(2, minutes * r.reflect / base)) : 0;
  const rest = Math.max(0, minutes - review - reflect);
  const w = newAvailable ? { learn: r.learn, practice: r.practice, quiz: r.quiz } : { learn: 0, practice: r.practice, quiz: r.quiz + r.learn };
  const tw = w.learn + w.practice + w.quiz;
  const round = x => Math.round(x);
  return { review: round(review), learn: round(rest * w.learn / tw), practice: round(rest * w.practice / tw), quiz: round(rest * w.quiz / tw), reflect: round(reflect) };
}
/** 全体計画 */
export function buildPlan({ settings, lessons, progress, questions, cards, today = dayKey() }) {
  const remaining = lessons.filter(l => !progress[l.id]?.done);
  const unseen = questions.filter(q => !cards[q.id]).length;
  // 推定必要時間（分）：残り教材 + 未着手問題(1.5分/問) + 復習の上乗せ30%。あくまで収録済み教材に対する推定。
  const needMin = Math.round((remaining.reduce((s, l) => s + l.min, 0) + unseen * 1.5) * 1.3);
  if (!settings.examDate) return { hasDate: false, needMin, remaining: remaining.length, today: todayPlan(settings, remaining, today) };
  const daysLeft = diffDays(today, settings.examDate);
  let availMin = 0;
  for (let i = 0; i < Math.max(0, daysLeft); i++) availMin += isHoliday(addDays(today, i)) ? settings.holidayMin : settings.weekdayMin;
  // フェーズ：学習(前60%) → 演習(次25%) → 仕上げ(最後15%)
  const d = Math.max(daysLeft, 0), p1 = Math.round(d * 0.6), p2 = Math.round(d * 0.85);
  const phases = [
    { name: '基礎学習', from: today, to: addDays(today, p1), note: '教材を一通り学び、確認テストで定着させる' },
    { name: '問題演習', from: addDays(today, p1), to: addDays(today, p2), note: '総合演習と苦手分野の補強' },
    { name: '仕上げ', from: addDays(today, p2), to: settings.examDate, note: '模擬試験と復習に集中' }
  ];
  // 模擬試験の予定日：仕上げ期間の週末（最大3回）
  const mockDates = [];
  for (let i = d - 2; i >= p1 && mockDates.length < 3; i--) { const k = addDays(today, i); if (isHoliday(k) && (!mockDates.length || diffDays(k, mockDates[mockDates.length - 1]) >= 6)) mockDates.push(k); }
  mockDates.reverse();
  // 週間計画：残り教材を学習フェーズの週に均等配分
  const weeks = Math.max(1, Math.ceil(Math.max(p1, 1) / 7)), per = Math.ceil(remaining.length / weeks);
  const weekly = Array.from({ length: Math.min(weeks, 8) }, (_, i) => ({ from: addDays(today, i * 7), lessons: remaining.slice(i * per, (i + 1) * per).map(l => l.id) })).filter(w => w.lessons.length);
  return { hasDate: true, daysLeft, needMin, availMin, feasible: availMin >= needMin, remaining: remaining.length, phases, mockDates, weekly, today: todayPlan(settings, remaining, today) };
}
function todayPlan(settings, remaining, today) {
  const minutes = isHoliday(today) ? settings.holidayMin : settings.weekdayMin;
  return { minutes, nextLessons: nextLessons(remaining, settings).map(l => l.id) };
}
/** 次に学ぶ教材：前提を満たすものを優先し、苦手に指定した分野を先に */
export function nextLessons(remaining, settings, n = 2) {
  const remIds = new Set(remaining.map(l => l.id));
  const ready = remaining.filter(l => l.prereq.every(p => !remIds.has(p)));
  const weak = new Set(settings.weakFields || []);
  return ready.sort((a, b) => (weak.has(b.field) - weak.has(a.field)) || (a.level - b.level)).slice(0, n);
}
