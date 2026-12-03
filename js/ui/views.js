// 画面：ホーム / 学習 / 教材 / 復習 / 今日の学習 / 実習 / 実務体験
import { h, icon, toast } from './dom.js';
import { ctx, st, store, plan, stats, dueQueue, lessonStatus, itemById, fieldName, lessonsByField, ALL_ITEMS, QUESTIONS, LESSONS, TERMS, FIELDS, lessonById, questionById } from './ctx.js';
import { runQueue } from './quiz.js';
import { mountViz, VIZ_INFO } from './viz.js';
import { advise } from '../core/analysis.js';
import { sessionSplit, nextLessons } from '../core/planner.js';
import { levelOf, xpForLevel, titleOf, streak, missions, XP_LESSON, XP_SELF_EXPLAIN, XP_SCENARIO } from '../core/gamify.js';
import { shuffle, normalizeAnswer, fmtMin, dayKey } from '../core/util.js';
import { SCENARIOS } from '../data/lessons.js';
import { LEVELS } from '../data/syllabus.js';

export const go = hash => { location.hash = hash; };
const act = a => a.go === 'review' ? go(`#/drill/${a.mode}${a.field ? '/' + a.field : ''}`) : a.go === 'lesson' ? go(`#/lesson/${a.id}`) : a.go === 'session' ? go('#/session/auto') : a.go === 'settings' ? go('#/me') : go('#/analysis');
export const tips = () => advise({ stats: stats(), fieldName, dueCount: dueQueue().total, plan: plan(), lessonsByField, cards: st().cards, logs: st().logs });
export const tipList = (list) => h('ul', { class: 'list' }, list.map(t => h('li', {}, h('div', { style: 'padding:10px 0' }, h('p', { style: 'margin:0 0 6px' }, t.text), h('button', { class: 'sm', type: 'button', onclick: () => act(t.action) }, t.label)))));

// ---------- ホーム ----------
export function home(root) {
  const S = st(), p = plan(), due = dueQueue(), lv = levelOf(S.profile.xp), ms = missions(S), sk = streak(S.logs);
  const todayMin = Math.round(S.studyTime[dayKey()] || 0), next = p.today.nextLessons.map(id => lessonById[id]);
  const split = sessionSplit(p.today.minutes, due.total, next.length > 0);
  root.replaceChildren(
    h('p', { class: 'muted small', style: 'margin:0' }, p.hasDate ? (p.daysLeft >= 0 ? '試験日まで' : '試験日を過ぎています') : '試験日が未設定です'),
    h('h1', {}, p.hasDate && p.daysLeft >= 0 ? h('span', {}, 'あと ', h('span', { class: 'num hl', style: 'font-size:2.2rem' }, p.daysLeft), ' 日') : h('a', { href: '#/me' }, '受験予定日を設定する')),
    h('section', { class: 'sheet' },
      h('h2', { style: 'margin-top:0' }, `今日の学習（${fmtMin(p.today.minutes)}）`),
      h('ul', { class: 'keys' },
        due.total ? h('li', {}, `前回の復習：${due.total} 件（約${split.review}分）`) : h('li', { class: 'muted' }, '復習：期限の来た項目はありません'),
        next[0] ? h('li', {}, `新しい学習：${next[0].title}（約${next[0].min}分・図解と実習を含む）`) : h('li', { class: 'muted' }, '新しい教材：収録済みの教材はすべて完了しています'),
        h('li', {}, `確認問題（分野混合）：約${split.quiz}分`), split.reflect ? h('li', {}, `振り返り：約${split.reflect}分`) : null),
      h('button', { class: 'primary big', type: 'button', style: 'margin-top:10px', onclick: () => go('#/session/auto') }, icon('play'), '今日の学習を始める'),
      h('p', { class: 'small muted', style: 'margin:12px 0 6px' }, 'すきま時間で学ぶ'),
      h('div', { class: 'row' }, [5, 10, 15].map(m => h('button', { class: 'grow', type: 'button', onclick: () => go(`#/session/${m}`) }, `${m}分`))),
      todayMin ? h('p', { class: 'small muted', style: 'margin-top:10px' }, `今日はここまで ${fmtMin(todayMin)} 学習しました。`) : null),
    h('section', {}, h('h2', {}, '学習アドバイス'), h('p', { class: 'small muted' }, '学習履歴にもとづくルールベースの分析です（AI は使用していません）。'), h('div', { class: 'sheet' }, tipList(tips().slice(0, 3)))),
    h('section', {}, h('h2', {}, 'ミッション'), h('div', { class: 'sheet' }, [...ms.daily.map(m => ['今日', m]), ...ms.weekly.map(m => ['今週', m])].map(([w, m]) => h('div', { style: 'margin:8px 0' },
      h('div', { class: 'row between small' }, h('span', {}, m.done ? '✓ ' : '', `${w}：${m.label}`), h('span', { class: 'num' }, `${m.cur}/${m.goal}`)), h('div', { class: 'progress' }, h('i', { style: `width:${m.cur / m.goal * 100}%` })))))),
    h('section', { class: 'grid2' },
      h('div', { class: 'stat' }, h('b', {}, `Lv.${lv}`), h('span', {}, `${titleOf(lv)}／次まで ${xpForLevel(lv + 1) - S.profile.xp} XP`)),
      h('div', { class: 'stat' }, h('b', {}, `${sk} 日`), h('span', {}, '連続学習（途切れても失うものはありません）')))
  );
}

// ---------- 学習 ----------
const badge = s => h('span', { class: `badge st-${s.k}` }, s.mark, ' ', s.label);
export function learn(root) {
  const S = st(), rem = LESSONS.filter(l => !S.progress[l.id]?.done), next = nextLessons(rem, S.settings, 2);
  const groups = [...new Set(FIELDS.map(f => f.major))].map(major => ({ major, fields: FIELDS.filter(f => f.major === major) }));
  root.replaceChildren(h('h1', {}, '学習'),
    next.length ? h('section', { class: 'sheet' }, h('h2', { style: 'margin-top:0' }, '次に学ぶ教材'), h('ul', { class: 'list' }, next.map(lessonRow))) : null,
    h('h2', {}, '知識マップ'), h('p', { class: 'small muted' }, '試験範囲全体と、各教材の状態・前提関係です。○未学習 ◐学習中 ●基礎理解済み ↻復習推奨 ◆定着確認済み'),
    groups.map(g => h('details', { class: 'sheet', open: g.fields.some(f => lessonsByField[f.id]) }, h('summary', {}, h('b', {}, g.major), h('span', { class: 'small muted' }, `　${g.fields[0].cat}`)),
      g.fields.map(f => h('div', {}, h('h3', {}, f.name), lessonsByField[f.id] ? h('ul', { class: 'list' }, lessonsByField[f.id].map(lessonRow)) : h('p', { class: 'small muted' }, '教材は未収録です（今後追加）。' + (QUESTIONS.some(q => q.field === f.id) ? '練習問題は「復習」から解けます。' : '')))))),
    h('h2', {}, '実習シミュレーター'), h('div', { class: 'sheet' }, h('ul', { class: 'list' }, VIZ_INFO.map(([id, t, d]) => h('li', {}, h('a', { class: 'item', href: `#/sim/${id}` }, h('span', { class: 'grow' }, h('b', {}, t), h('span', { class: 'small muted' }, d))))))),
    h('h2', {}, 'IT実務体験'), h('div', { class: 'sheet' }, h('ul', { class: 'list' }, SCENARIOS.map(s => h('li', {}, h('a', { class: 'item', href: `#/scenario/${s.id}` }, h('span', { class: 'grow' }, h('b', {}, s.title), h('span', { class: 'small muted' }, '出題範囲：' + s.fields.map(fieldName).join('、'))), S.progress['sc:' + s.id] ? h('span', { class: 'badge st-done' }, '✓ 完了') : null)))))
  );
}
function lessonRow(l) {
  const S = st(), miss = l.prereq.filter(p => !S.progress[p]?.done).map(p => lessonById[p]);
  return h('li', {}, h('a', { class: 'item', href: `#/lesson/${l.id}` }, h('span', { class: 'grow' }, h('b', {}, l.title), h('span', { class: 'small muted' }, `${LEVELS[l.level]}・約${l.min}分`, miss.length ? `・先に「${miss.map(m => m.title).join('」「')}」を学ぶのがおすすめ` : '')), badge(lessonStatus(l))));
}

// ---------- 教材 ----------
export function lesson(root, id, { onDone, embedded } = {}) {
  const l = lessonById[id], S = st(); if (!l) return root.replaceChildren(h('p', {}, '教材が見つかりません。'));
  const miss = l.prereq.filter(p => !S.progress[p]?.done).map(p => lessonById[p]); let i = 0; const t0 = Date.now();
  const steps = h('div'), nextB = h('button', { class: 'primary big', type: 'button', onclick: () => advance() }, '次へ'), pos = h('span', { class: 'small muted num' });
  root.replaceChildren(!embedded && h('a', { class: 'btn ghost sm', href: '#/learn' }, '← 学習へ戻る'), h('h1', {}, l.title),
    h('div', { class: 'row small muted' }, h('span', {}, fieldName(l.field)), h('span', {}, LEVELS[l.level]), h('span', { class: 'badge' }, '未監修（AI作成）'), pos),
    miss.length ? h('p', { class: 'warn' }, '前提となる教材：', miss.map(m => h('a', { href: `#/lesson/${m.id}`, style: 'margin-right:8px' }, m.title)), 'を先に学ぶと理解しやすくなります。') : null, steps, nextB);
  const finish = async () => {
    const first = !S.progress[id]?.done; S.progress[id] = { done: S.progress[id]?.done || Date.now(), last: Date.now() };
    if (first) S.profile.xp += XP_LESSON; await store.saveKV(['progress', 'profile']); await store.addStudyMinutes(Math.min(l.min, (Date.now() - t0) / 60000 * 0.5));
    toast(first ? `教材を完了しました　+${XP_LESSON} XP` : '教材を復習しました');
    onDone ? onDone() : go('#/learn');
  };
  function advance() {
    if (i >= l.steps.length) return finish();
    const s = l.steps[i++]; pos.textContent = `ステップ ${i} / ${l.steps.length}`;
    const el = renderStep(s, l, () => { nextB.hidden = false; }, finish); steps.append(el);
    nextB.hidden = s.k === 'quiz' || s.k === 'pre'; nextB.textContent = i >= l.steps.length ? '教材を完了する' : '次へ';
    if (i > 1) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (!S.progress[id]) { S.progress[id] = { started: Date.now() }; store.saveKV(['progress']); }
  advance();
}
function renderStep(s, l, unlock, finish) {
  const S = st(), box = h('section', { class: 'sheet', style: 'scroll-margin-top:64px' });
  const head = t => h('div', { class: 'step-h' }, t);
  if (s.k === 'pre') { const sheet = h('button', { class: 'redsheet', type: 'button', 'aria-expanded': 'false', onclick: () => { sheet.setAttribute('aria-expanded', 'true'); unlock(); } }, h('span', { class: 'ans' }, s.a)); box.append(head('まず考えてみましょう（予備問題）'), h('p', { class: 'stem' }, s.ask), sheet); }
  if (s.k === 'text') box.append(h('h3', { style: 'margin-top:0' }, s.h), h('p', { html: s.body }));
  if (s.k === 'viz') box.append(head('図解・実習'), h('p', { class: 'small' }, s.cap), mountViz(s.name, s.params));
  if (s.k === 'key') box.append(head('重要ポイント'), h('ul', { class: 'keys' }, s.items.map(t => h('li', {}, h('span', { class: 'hl' }, t)))));
  if (s.k === 'cloze') {
    const parts = s.text.split(/\{\{(.+?)\}\}/), inputs = [];
    const p = h('p', { class: 'cloze' }, parts.map((t, k) => { if (k % 2 === 0) return t; const inp = h('input', { 'aria-label': '穴埋め', autocomplete: 'off', autocapitalize: 'off' }); inp.dataset.a = t; inputs.push(inp); return inp; }));
    const res = h('p', { class: 'small', 'aria-live': 'polite' });
    box.append(head('穴埋め（選択肢なしで思い出す）'), p, h('button', { type: 'button', onclick: () => { let ok = 0; inputs.forEach(inp => { const good = normalizeAnswer(inp.value) === normalizeAnswer(inp.dataset.a); inp.className = good ? 'ok' : 'ng'; ok += good; }); res.textContent = ok === inputs.length ? '✓ すべて正解です。' : `✕ 正解：${inputs.map(x => x.dataset.a).join('、')}`; } }, '答え合わせ'), res);
  }
  if (s.k === 'explain') {
    const key = `explain:${l.id}:${l.steps.indexOf(s)}`, ta = h('textarea', { 'aria-label': '自己説明', placeholder: '自分の言葉で書いてみましょう（正解・不正解の判定はありません）' }); ta.value = S.notes[key] || '';
    box.append(head('自分の言葉で説明する'), h('p', { class: 'stem' }, s.prompt), ta, h('button', { type: 'button', style: 'margin-top:8px', onclick: async () => { const first = !S.notes[key] && ta.value.trim().length >= 20; S.notes[key] = ta.value.trim(); if (first) { S.profile.xp += XP_SELF_EXPLAIN; S.profile.selfExplain++; } await store.saveKV(['notes', 'profile']); toast(first ? `保存しました　+${XP_SELF_EXPLAIN} XP` : '保存しました（マイページの参考書で見返せます）'); } }, 'メモを保存'));
  }
  if (s.k === 'quiz') { const q = h('div'); box.append(head('確認テスト（結果は復習スケジュールに反映されます）'), q); runQueue(q, s.ids, { title: '', mode: 'lesson', finishLabel: '教材を完了する', onFinish: finish }); }
  return box;
}

// ---------- 復習・演習 ----------
const learnedFields = () => new Set([...LESSONS.filter(l => st().progress[l.id]?.done).map(l => l.field), ...Object.keys(st().cards).map(id => itemById(id)?.field)]);
/** 分野が連続しないように並べる（インターリービング） */
export function interleave(items) {
  const by = {}; shuffle(items).forEach(i => (by[i.field] ||= []).push(i)); const lists = shuffle(Object.values(by)), out = [];
  for (let k = 0; lists.some(l => l[k]); k++) for (const l of lists) if (l[k]) out.push(l[k]);
  return out;
}
export function buildDrill(mode, arg, n = 10) {
  const S = st(), c = id => S.cards[id], Q = QUESTIONS, last = {}; S.logs.forEach(l => last[l.id] = l);
  const pick = (arr) => shuffle(arr).slice(0, n).map(i => i.id);
  switch (mode) {
    case 'due': return dueQueue(n * 3).items.map(i => i.id);
    case 'field': return pick(ALL_ITEMS.filter(i => i.field === arg));
    case 'random': return pick(Q);
    case 'weak': { const s = stats(); return pick(ALL_ITEMS.filter(i => (c(i.id) && c(i.id).wrong >= c(i.id).right && c(i.id).wrong > 0) || (s[i.field]?.weak ?? 0) >= 0.4)); }
    case 'wrong': return pick(ALL_ITEMS.filter(i => last[i.id] && !last[i.id].ok && (!arg || i.field === arg)));
    case 'unseen': return pick(Q.filter(q => !c(q.id)));
    case 'hard': return pick(Q.filter(q => q.level >= 3));
    case 'terms': return pick(TERMS);
    case 'mix': { const lf = learnedFields(); const pool = Q.filter(q => lf.has(q.field)); return interleave(pool.length >= 4 ? pool : Q.filter(q => q.level <= 2)).slice(0, n).map(i => i.id); }
  }
  return [];
}
const MODES = [['mix', '総合演習（分野混合）', '学習済みの分野を混ぜて出題。本番に近い形で思い出す練習'], ['weak', '苦手問題', '誤答が多い項目・弱点分野から'], ['wrong', '間違えた問題のみ', '直近の解答が不正解だった項目'], ['unseen', '未回答問題のみ', 'まだ解いていない問題'], ['hard', '高難易度', '難易度「標準」以上'], ['random', 'ランダム', '全問題から'], ['terms', '用語カード', '説明から用語を思い出す']];
export function review(root) {
  const due = dueQueue(), S = st(), cap = Math.max(10, Math.round((plan().today.minutes * 0.5) / 0.75));
  const fsel = h('select', { 'aria-label': '分野を選ぶ' }, FIELDS.filter(f => ALL_ITEMS.some(i => i.field === f.id)).map(f => h('option', { value: f.id }, `${f.name}（${ALL_ITEMS.filter(i => i.field === f.id).length}）`)));
  root.replaceChildren(h('h1', {}, '復習'),
    h('section', { class: 'sheet' }, h('div', { class: 'stat' }, h('b', {}, `${due.total} 件`), h('span', {}, '復習の時期が来た項目')),
      due.total > cap ? h('p', { class: 'small muted' }, `たまっているため、今日は忘れかけている順に ${cap} 件を目安にしましょう。残りは明日以降に回して構いません。`) : null,
      h('button', { class: 'primary big', type: 'button', style: 'margin-top:10px', disabled: !due.total, onclick: () => go('#/drill/due') }, due.total ? '復習を始める' : '今日の復習は完了しています'),
      !Object.keys(S.cards).length ? h('p', { class: 'small muted' }, '問題を解くと、忘れる前のタイミングでここに再出題されます。') : null),
    h('h2', {}, '問題演習'), h('div', { class: 'sheet' }, h('ul', { class: 'list' }, MODES.map(([m, t, d]) => { const n = buildDrill(m, null, 999).length; return h('li', {}, h('a', { class: 'item', href: n ? `#/drill/${m}` : null, 'aria-disabled': n ? null : 'true', style: n ? '' : 'opacity:.5' }, h('span', { class: 'grow' }, h('b', {}, t), h('span', { class: 'small muted' }, d)), h('span', { class: 'small num muted' }, `${n} 件`))); }))),
    h('h2', {}, '分野別演習'), h('div', { class: 'sheet' }, h('p', { class: 'small muted' }, '基礎を固める段階では、1つの分野に絞った演習も有効です。'), h('div', { class: 'row' }, h('div', { class: 'grow' }, fsel), h('button', { type: 'button', onclick: () => go(`#/drill/field/${fsel.value}`) }, '始める'))),
    h('h2', {}, '模擬試験'), h('div', { class: 'sheet' }, h('div', { class: 'row' }, h('a', { class: 'btn grow', href: '#/exam/A' }, '科目A'), h('a', { class: 'btn grow', href: '#/exam/B' }, '科目B')))
  );
}
export function drill(root, mode, arg) {
  const ids = buildDrill(mode, arg), title = mode === 'due' ? '復習' : mode === 'field' ? `分野別：${fieldName(arg)}` : (MODES.find(m => m[0] === mode) || [, '演習'])[1];
  runQueue(root, ids, { title, mode, onFinish: () => go('#/review') });
}

// ---------- 今日の学習（セッション） ----------
export function session(root, arg) {
  const S = st(), p = plan(), minutes = arg === 'auto' ? p.today.minutes : +arg, short = minutes <= 15;
  const dueAll = dueQueue(), nextL = !short ? p.today.nextLessons.map(id => lessonById[id])[0] : null, split = sessionSplit(minutes, dueAll.total, !!nextL);
  const due = dueQueue(Math.max(dueAll.total ? 3 : 0, Math.round(split.review / 0.75))).items.map(i => i.id);
  const lessonQ = new Set(nextL ? nextL.steps.filter(s => s.k === 'quiz').flatMap(s => s.ids) : []);
  const stages = [];
  if (due.length) stages.push({ name: '前回の復習', run: (el, done) => runQueue(el, due, { title: `前回の復習（${due.length}件）`, mode: 'due', finishLabel: '次へ進む', onFinish: done }) });
  if (nextL) stages.push({ name: '新しい学習', run: (el, done) => lesson(el, nextL.id, { onDone: done, embedded: true }) });
  stages.push({ name: '確認問題', run: (el, done) => { const n = Math.max(3, Math.round((split.quiz + (nextL ? 0 : split.learn + split.practice)) / 1.3)); const ids = buildDrill('mix', null, 99).filter(id => !due.includes(id) && !lessonQ.has(id)).slice(0, n); runQueue(el, ids, { title: '確認問題（分野混合）', mode: 'mix', finishLabel: '次へ進む', onFinish: done }); } });
  stages.push({ name: '振り返り', run: reflect });
  let k = 0; const t0 = Date.now(), n0 = S.logs.length, nav = h('ol', { class: 'row small', style: 'list-style:none;padding:0;margin:0 0 8px;gap:4px 10px' }), body = h('div');
  root.replaceChildren(h('div', { class: 'row between' }, h('b', {}, `今日の学習（${fmtMin(minutes)}）`), h('a', { class: 'btn ghost sm', href: '#/home' }, '中断する')), nav, body);
  const step = () => { nav.replaceChildren(...stages.map((s, i) => h('li', { class: i === k ? '' : 'muted', 'aria-current': i === k ? 'step' : null, style: i === k ? 'font-weight:700' : '' }, i < k ? '✓ ' : i === k ? '▶ ' : '', s.name))); window.scrollTo({ top: 0 }); stages[k].run(body, () => { k++; step(); }); };
  function reflect(el) {
    const logs = S.logs.slice(n0), ok = logs.filter(l => l.ok).length, key = 'day:' + dayKey(), ta = h('textarea', { 'aria-label': '今日の振り返りメモ', placeholder: '今日わかったこと、まだ曖昧なことを一言で' }); ta.value = S.notes[key] || '';
    const tomorrow = Object.values(S.cards).filter(c => c.due <= Date.now() + 86400000).length;
    el.replaceChildren(h('section', { class: 'sheet' }, h('h2', { style: 'margin-top:0' }, '今日の振り返り'),
      h('div', { class: 'grid2' }, h('div', { class: 'stat' }, h('b', {}, fmtMin(Math.max(1, (Date.now() - t0) / 60000))), h('span', {}, '学習時間')), h('div', { class: 'stat' }, h('b', {}, logs.length ? `${ok} / ${logs.length}` : '—'), h('span', {}, '正解'))),
      h('p', { class: 'small muted' }, `明日までに復習時期が来る項目：${tomorrow} 件`), h('label', {}, 'ひとことメモ（任意）'), ta,
      h('button', { class: 'primary big', type: 'button', style: 'margin-top:12px', onclick: async () => { if (ta.value.trim()) { S.notes[key] = ta.value.trim(); await store.saveKV(['notes']); } go('#/home'); } }, '学習を終える')));
  }
  step();
}

// ---------- 実習・実務体験 ----------
export function sim(root, name) {
  const info = VIZ_INFO.find(v => v[0] === name); if (!info) return root.replaceChildren(h('p', {}, '見つかりません。'));
  root.replaceChildren(h('a', { class: 'btn ghost sm', href: '#/learn' }, '← 学習へ戻る'), h('h1', {}, info[1]), h('p', { class: 'muted' }, info[2]), mountViz(name));
}
export function scenario(root, id) {
  const sc = SCENARIOS.find(s => s.id === id), S = st(); if (!sc) return root.replaceChildren(h('p', {}, '見つかりません。'));
  let k = 0, miss = 0; const body = h('div');
  root.replaceChildren(h('a', { class: 'btn ghost sm', href: '#/learn' }, '← 学習へ戻る'), h('h1', {}, sc.title), h('p', {}, sc.intro), body);
  const show = () => {
    if (k >= sc.steps.length) {
      const first = !S.progress['sc:' + id]; S.progress['sc:' + id] = { done: Date.now() }; if (first) S.profile.xp += XP_SCENARIO; store.saveKV(['progress', 'profile']);
      return body.replaceChildren(h('section', { class: 'sheet' }, h('h2', { style: 'margin-top:0' }, 'まとめ'), h('p', {}, sc.wrap), h('p', { class: 'small muted' }, `判断ミス ${miss} 回。関連する出題範囲：${sc.fields.map(fieldName).join('、')}`), h('div', { class: 'row' }, sc.lesson && h('a', { class: 'btn', href: `#/lesson/${sc.lesson}` }, '関連教材を開く'), h('a', { class: 'btn primary', href: '#/learn' }, '終了する'))));
    }
    const s = sc.steps[k], fb = h('div', { 'aria-live': 'polite' });
    body.replaceChildren(h('section', { class: 'sheet' }, h('div', { class: 'step-h' }, `判断 ${k + 1} / ${sc.steps.length}`), h('p', { class: 'stem' }, s.ask),
      h('div', { class: 'choices' }, shuffle(s.opts).map(([t, ok, why]) => h('button', { class: 'choice', type: 'button', onclick: e => { e.currentTarget.classList.add(ok ? 'right' : 'wrong'); if (!ok) miss++; fb.replaceChildren(h('div', { class: 'verdict ' + (ok ? 'ok' : 'ng') }, ok ? '✓ 適切な判断です' : '✕ 別の対応を考えましょう'), h('p', {}, why), ok ? h('button', { class: 'primary', type: 'button', onclick: () => { k++; show(); } }, '次へ') : null); } }, t))), fb));
  };
  show();
}
