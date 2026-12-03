// 問題カード・用語カードと、連続出題（キュー）
import { h, icon, chips, toast } from './dom.js';
import { ctx, st, store, itemById, fieldName, lessonById } from './ctx.js';
import { RATINGS, MISS_REASONS, CONFIDENCE } from '../core/config.js';
import { shuffleChoices } from '../core/util.js';
import { LEVELS } from '../data/syllabus.js';

const VERIFY = { auto: '自動検算済み', draft: '未監修（AI作成）' };
export const metaLine = q => h('div', { class: 'row small muted', style: 'gap:6px' },
  h('span', { class: 'badge' }, q.type === 'term' ? '用語' : q.subject === 'B' ? '科目B' : '科目A'), h('span', {}, fieldName(q.field)),
  q.level && h('span', {}, `難易度 ${LEVELS[q.level]}`), q.source && h('span', { class: 'badge' }, '独自問題'), q.verify && h('span', { class: 'badge' }, VERIFY[q.verify]));

async function record(item, payload) {
  const r = store.applyAnswer(st(), ctx.srs, { id: item.id, field: item.field, ...payload });
  try { await store.persistAnswer(r); } catch (e) { toast('保存に失敗しました：' + e.message); }
  return r;
}
function ratingRow(ok, onRate) {
  const next = c => { const d = Math.round((c.due - Date.now()) / 60000); return d < 60 ? `${Math.max(1, d)}分後` : d < 1440 ? `${Math.round(d / 60)}時間後` : `${Math.round(d / 1440)}日後`; };
  return h('div', {}, h('p', { class: 'small muted', style: 'margin-top:14px' }, ok ? 'どのくらい思い出せましたか？（次回の復習日が変わります）' : '不正解のため「全く覚えていない」として、近いうちに再出題します。'),
    h('div', { class: 'rate' }, RATINGS.map(r => h('button', { type: 'button', disabled: !ok && r.v !== 1, class: r.v === (ok ? 3 : 1) ? 'primary' : '', onclick: e => { e.currentTarget.closest('.rate').querySelectorAll('button').forEach(b => b.disabled = true); onRate(r.v, next); } }, r.label))));
}
const extras = item => {
  const S = st(), on = () => !!S.bookmarks[item.id];
  const b = h('button', { class: 'ghost sm', type: 'button', 'aria-pressed': String(on()), onclick: async () => { on() ? delete S.bookmarks[item.id] : S.bookmarks[item.id] = Date.now(); b.setAttribute('aria-pressed', String(on())); b.lastChild.textContent = on() ? '参考書に追加済み' : '参考書に追加'; await store.saveKV(['bookmarks']); } }, icon('star', 16), on() ? '参考書に追加済み' : '参考書に追加');
  const les = item.lesson && lessonById[item.lesson];
  return h('div', { class: 'row', style: 'margin-top:6px' }, b, les && h('a', { class: 'btn ghost sm', href: `#/lesson/${les.id}` }, `関連教材：${les.title}`));
};

/** 四肢択一の問題カード */
export function questionCard(q, { mode, onDone }) {
  const { order } = shuffleChoices(q), t0 = performance.now(); let picked = null, reason = null;
  const root = h('div', {}), fb = h('div', { 'aria-live': 'polite' });
  const btns = order.map((ci, pos) => h('button', { class: 'choice', type: 'button', 'aria-pressed': 'false', onclick: () => { picked = ci; btns.forEach(b => b.setAttribute('aria-pressed', 'false')); btns[pos].setAttribute('aria-pressed', 'true'); conf.hidden = false; conf.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
    h('span', { class: 'k' }, 'アイウエ'[pos]), h('span', { class: 'grow' }, q.choices[ci].t)));
  const conf = h('div', { hidden: true }, h('p', { class: 'small muted', style: 'margin:12px 0 6px' }, '自信の度合いを選ぶと解答します'), h('div', { class: 'row' }, CONFIDENCE.map(c => h('button', { type: 'button', class: 'grow' + (c.v === 'maybe' ? ' primary' : ''), onclick: () => submit(c.v) }, c.label))));
  function submit(cf) {
    const ms = Math.round(performance.now() - t0), ok = picked === q.answer;
    conf.remove();
    btns.forEach((b, pos) => { const ci = order[pos]; b.disabled = true; b.style.opacity = 1; if (ci === q.answer) b.classList.add('right'); else if (ci === picked) b.classList.add('wrong');
      b.querySelector('.grow').append(h('span', { class: 'why' }, (ci === q.answer ? '正解：' : ci === picked ? 'あなたの解答：' : '') + q.choices[ci].why)); });
    fb.append(h('div', { class: 'verdict ' + (ok ? 'ok' : 'ng') }, ok ? '✓ 正解' : '✕ 不正解', ok && cf === 'guess' ? '（勘での正解は、定着した正解としては数えません）' : ''),
      h('div', { class: 'sheet flat' }, h('div', { class: 'step-h' }, '解説'), h('p', {}, q.explain)), extras(q),
      !ok && h('div', {}, h('p', { class: 'small muted', style: 'margin:12px 0 6px' }, '間違えた理由（任意。弱点分析に使います）'), chips(MISS_REASONS, null, v => reason = v)),
      ratingRow(ok, async (rating, nextLabel) => { const r = await record(q, { rating, ok, ms, conf: cf, reason, mode }); onDone({ ...r.log, nextLabel: nextLabel(r.card) }); }));
    fb.querySelector('.verdict').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  root.append(metaLine(q), h('p', { class: 'stem' }, q.stem), q.code && h('pre', { class: 'code', tabindex: 0, 'aria-label': 'プログラム' }, q.code), h('div', { class: 'choices' }, btns), conf, fb);
  return root;
}
/** 用語カード：説明を見て用語を思い出し、赤シートをめくって自己評価する */
export function termCard(t, { mode, onDone }) {
  const t0 = performance.now(), fb = h('div');
  const sheet = h('button', { class: 'redsheet', type: 'button', 'aria-expanded': 'false', 'aria-label': '答えを表示', onclick: () => {
    if (sheet.getAttribute('aria-expanded') === 'true') return; sheet.setAttribute('aria-expanded', 'true'); const ms = Math.round(performance.now() - t0);
    fb.append(extras(t), ratingRow(true, async (rating, nextLabel) => { const r = await record(t, { rating, ok: rating > 1, ms, conf: rating >= 3 ? 'sure' : 'maybe', mode }); onDone({ ...r.log, nextLabel: nextLabel(r.card) }); }));
  } }, h('span', { class: 'ans' }, h('b', { style: 'font-size:1.2rem' }, t.term)));
  return h('div', {}, metaLine(t), h('p', { class: 'small muted' }, 'この説明に当てはまる用語は？'), h('p', { class: 'stem' }, t.def), sheet, fb);
}
/** 連続出題。終了時に振り返り（要約）を表示する。 */
export function runQueue(root, ids, { title, mode, onFinish, finishLabel = '終了する' }) {
  const items = ids.map(itemById).filter(Boolean), logs = []; let i = 0;
  const bar = h('i', { style: 'width:0%' }), head = h('div', { class: 'row between small muted' }), body = h('div', { class: 'sheet' });
  root.replaceChildren(h('h2', { style: 'margin-top:.4em' }, title), head, h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': items.length }, bar), body);
  const show = () => {
    if (i >= items.length) return summary();
    head.replaceChildren(h('span', {}, `${i + 1} / ${items.length}`), h('button', { class: 'ghost sm', type: 'button', onclick: summary }, 'ここで終える'));
    bar.style.width = `${i / items.length * 100}%`; bar.parentNode.setAttribute('aria-valuenow', i);
    const it = items[i], card = (it.type === 'term' ? termCard : questionCard)(it, { mode, onDone: log => { logs.push(log); toast(`次回の復習：${log.nextLabel}${log.xp ? `　+${log.xp} XP` : ''}`); i++; show(); window.scrollTo({ top: 0 }); } });
    body.replaceChildren(card);
  };
  function summary() {
    bar.style.width = '100%'; head.replaceChildren();
    const ok = logs.filter(l => l.ok).length, miss = logs.filter(l => !l.ok);
    body.replaceChildren(h('h3', {}, '振り返り'),
      logs.length ? h('div', { class: 'grid2' }, h('div', { class: 'stat' }, h('b', {}, `${ok} / ${logs.length}`), h('span', {}, '正解')), h('div', { class: 'stat' }, h('b', {}, `+${logs.reduce((s, l) => s + l.xp, 0)}`), h('span', {}, 'XP（理解・復習に対して付与）'))) : h('p', { class: 'muted' }, '解答はありませんでした。'),
      miss.length ? h('div', {}, h('p', { class: 'small muted', style: 'margin-top:12px' }, '間違えた項目（近いうちに復習に出ます）'), h('ul', { class: 'keys' }, miss.map(l => h('li', {}, (itemById(l.id).stem || itemById(l.id).term).slice(0, 44), l.reason ? `（${l.reason}）` : '')))) : logs.length ? h('p', {}, '全問正解です。') : null,
      h('button', { class: 'primary big', type: 'button', style: 'margin-top:14px', onclick: () => onFinish(logs) }, finishLabel));
  }
  if (!items.length) { body.replaceChildren(h('p', { class: 'muted' }, '出題できる項目がありません。'), h('button', { class: 'primary', type: 'button', onclick: () => onFinish([]) }, finishLabel)); return; }
  show();
}
