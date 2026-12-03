// 画面から使う共有コンテキスト（状態・SRS・派生データ）
import * as store from '../core/store.js';
import { makeSrs } from '../core/srs.js';
import { QUESTIONS, questionById } from '../data/questions.js';
import { LESSONS, TERMS, termById, lessonById } from '../data/lessons.js';
import { FIELDS, fieldById } from '../data/syllabus.js';
import { buildPlan, reviewQueue } from '../core/planner.js';
import { fieldStats } from '../core/analysis.js';

export const ctx = { srs: null };
export const st = () => store.S;
export function initSrs() { ctx.srs = makeSrs(window.FSRS, { retention: st().settings.retention }); }
export const itemById = id => questionById[id] || termById[id];
export const ALL_ITEMS = [...QUESTIONS, ...TERMS];
export const itemsByField = Object.fromEntries(FIELDS.map(f => [f.id, ALL_ITEMS.filter(i => i.field === f.id)]).filter(([, v]) => v.length));
export const lessonsByField = LESSONS.reduce((m, l) => ((m[l.field] ||= []).push(l), m), {});
export const fieldName = id => fieldById[id]?.name || id;
export const plan = () => buildPlan({ settings: st().settings, lessons: LESSONS, progress: st().progress, questions: QUESTIONS, cards: st().cards });
export const stats = () => fieldStats(st().logs, st().cards, itemsByField);
/** 期限到来の復習（重要度＝弱点分野を少し優先）。cap 件を超える分は後日に回す。 */
export function dueQueue(cap = Infinity) {
  const s = stats();
  return reviewQueue(st().cards, ctx.srs, Date.now(), { cap, weight: id => 1 + (s[itemById(id)?.field]?.weak ?? 0) * 0.5 });
}
/** 教材の状態（スキルツリー用） */
export function lessonStatus(l) {
  const S = st(), ids = l.steps.filter(s => s.k === 'quiz').flatMap(s => s.ids), cards = ids.map(id => S.cards[id]).filter(Boolean), now = Date.now();
  if (!S.progress[l.id]?.done) return cards.length || S.progress[l.id] ? { k: 'doing', label: '学習中', mark: '◐' } : { k: 'new', label: '未学習', mark: '○' };
  const due = cards.some(c => c.due <= now || (ctx.srs.retrievability(c, now) ?? 1) < 0.8);
  if (due) return { k: 'due', label: '復習推奨', mark: '↻' };
  if (cards.length === ids.length && cards.every(c => c.reps >= 2 && c.state === 2 && c.right > c.wrong)) return { k: 'solid', label: '定着確認済み', mark: '◆' };
  return { k: 'done', label: '基礎理解済み', mark: '●' };
}
export { store, QUESTIONS, LESSONS, TERMS, FIELDS, lessonById, questionById, fieldById };
