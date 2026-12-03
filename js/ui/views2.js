// 画面：実力分析 / マイページ / 初期設定 / 模擬試験 / 検索
import { h, icon, toast, chips } from './dom.js';
import { ctx, st, store, plan, stats, dueQueue, itemById, fieldName, initSrs, ALL_ITEMS, QUESTIONS, LESSONS, TERMS, FIELDS, lessonById, questionById, fieldById } from './ctx.js';
import { go, tips, tipList } from './views.js';
import { metaLine } from './quiz.js';
import { lineChart, barChart, radar, donut, curveChart, heatmap } from './charts.js';
import { daily, forecast, retention, readiness } from '../core/analysis.js';
import { levelOf, titleOf, badges, streak } from '../core/gamify.js';
import { EXAM_CONFIGS, APP_VERSION, RATINGS } from '../core/config.js';
import { dayKey, addDays, shuffle, shuffleChoices, fmtMin, pct } from '../core/util.js';
import { REFS } from '../data/refs.js';
import { VIZ_INFO } from './viz.js';

const md = k => k.slice(5).replace('-', '/');
// ---------- 実力分析 ----------
export function analysis(root) {
  const S = st(), s = stats(), now = Date.now(), d14 = daily(S.logs, S.studyTime, 14), fc = forecast(S.cards, 14), ret = retention(S.cards, ctx.srs);
  const rd = readiness({ logs: S.logs, cards: S.cards, mocks: S.mocks, questions: QUESTIONS, lessons: LESSONS, progress: S.progress, srs: ctx.srs });
  const seen = Object.values(S.cards).filter(c => c.reps > 0), solid = seen.filter(c => c.state === 2 && (ctx.srs.retrievability(c, now) ?? 0) >= 0.9).length;
  const doneL = LESSONS.filter(l => S.progress[l.id]?.done).length, total = S.logs.length, okAll = S.logs.filter(l => l.ok).length;
  const prog = sub => { const qs = QUESTIONS.filter(q => q.subject === sub); return `${qs.filter(q => S.cards[q.id]).length} / ${qs.length} 問`; };
  const stabs = seen.map(c => c.stability).sort((a, b) => a - b), q = p => stabs[Math.floor((stabs.length - 1) * p)];
  const series = stabs.length ? [...new Set([q(0.1), q(0.5), q(0.9)])].map((sv, i, arr) => ({ label: arr.length === 1 ? `安定性 ${sv.toFixed(1)}日` : ['忘れやすい項目', '中央の項目', '定着した項目'][i] + `（${sv.toFixed(1)}日）`, fn: t => ctx.srs.curve(sv, t) })) : [];
  const ranked = Object.values(s).filter(x => x.answers > 0).sort((a, b) => (b.weak ?? -1) - (a.weak ?? -1));
  const days84 = Array.from({ length: 84 }, (_, i) => { const k = addDays(dayKey(), i - 83); return { day: k, min: Math.round(S.studyTime[k] || 0) }; });
  root.replaceChildren(h('h1', {}, '実力分析'),
    h('section', { class: 'sheet' }, h('h2', { style: 'margin-top:0' }, '合格までの準備度'),
      rd.status === 'unknown' ? h('p', {}, h('b', {}, '判定不能'), `：データが不足しています（解答 ${rd.answers} 件。科目Aの初見解答15件・合計30件以上で暫定評価を表示します）。`)
        : h('div', {}, h('div', { class: 'row' }, h('b', { class: 'num', style: 'font-size:2.4rem;line-height:1' }, rd.score), h('span', {}, '/ 100', rd.status === 'provisional' ? h('span', { class: 'badge st-due', style: 'margin-left:8px' }, '暫定評価') : null)), h('div', { class: 'progress', style: 'margin:8px 0' }, h('i', { style: `width:${rd.score}%` }))),
      h('p', { class: 'warn' }, 'これは学習状況を要約した独自の指標で、合格確率ではありません。収録済み教材に対する値であり、IPA の評価点とも無関係です。'),
      h('details', {}, h('summary', { class: 'small' }, '内訳を見る'), h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '要素'), h('th', { class: 'n' }, '値'), h('th', { class: 'n' }, '重み'))), h('tbody', {}, rd.comps.map(c => h('tr', {}, h('td', {}, c.key), h('td', { class: 'n' }, c.v == null ? 'データなし' : pct(c.v, 1) + '%'), h('td', { class: 'n' }, c.w)))))))),
    h('section', { class: 'grid2' }, stat(fmtMin(Object.values(S.studyTime).reduce((a, b) => a + b, 0)), '累計学習時間'), stat(`${streak(S.logs)} 日`, '連続学習日数'), stat(total ? pct(okAll, total) + '%' : '—', `正答率（全 ${total} 解答）`), stat(ret == null ? '—' : pct(ret, 1) + '%', '推定記憶定着度（モデル推定）'), stat(prog('A'), '科目A 着手'), stat(prog('B'), '科目B 着手')),
    h('p', { class: 'small muted' }, `収録教材 ${doneL} / ${LESSONS.length} 完了。試験範囲全体に対する網羅率ではありません（マイページ「収録状況」を参照）。`),
    sec('学習の進み具合', donut([{ label: '定着（想起90%以上）', v: solid, color: 'var(--green)' }, { label: '学習中・復習待ち', v: seen.length - solid, color: 'var(--blue)' }, { label: '未着手', v: ALL_ITEMS.length - seen.length, color: 'var(--rule)' }], '学習項目の内訳', `${seen.length}/${ALL_ITEMS.length}`)),
    sec('正答率の推移（14日）', lineChart(d14.map(d => ({ x: md(d.day), v: d.acc })), '日別正答率')),
    sec('学習時間（14日・分）', barChart(d14.map(d => ({ x: md(d.day), v: d.min })), '日別学習時間', '分')),
    sec('分野別レーダー（理解して正解できた割合）', h('div', {}, radar(Object.values(s).filter(x => x.total).map(x => ({ label: (x.field[0] === 'b' ? 'B:' : '') + fieldName(x.field).slice(0, 6), v: x.answers ? x.solidAcc : null })), '分野別'), h('p', { class: 'small muted' }, '「勘」と申告した正解は含めていません。白抜きは未解答の分野。'))),
    sec('忘却曲線の推定', h('div', {}, curveChart(series, 30, '推定忘却曲線'), h('p', { class: 'small muted' }, 'あなたの復習履歴から FSRS が推定した記憶の安定性にもとづく曲線です。実測値ではありません。'))),
    sec('今後の復習予定（14日）', barChart(fc.map(d => ({ x: md(d.day), v: d.n })), '日別の復習予定数', '件', 'var(--amber)')),
    sec('模擬試験の成績', S.mocks.length ? lineChart(S.mocks.map(m => ({ x: md(dayKey(m.ts)), v: m.rate })), '模擬試験の正答率', 'var(--blue)') : h('p', { class: 'muted small' }, '模擬試験を受けると推移が表示されます。')),
    sec('学習カレンダー（12週間）', heatmap(days84)),
    h('h2', {}, '弱点分析'), h('div', { class: 'sheet' }, ranked.length ? h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['分野', '初回', '復習時', '理解して正解', '勘の正解', '同じ誤り', '最終学習'].map((t, i) => h('th', { class: i ? 'n' : '' }, t)))), h('tbody', {}, ranked.map(x => h('tr', {}, h('td', {}, fieldName(x.field), x.weak >= 0.4 ? h('span', { class: 'badge st-due', style: 'margin-left:6px' }, '要補強') : null), ...[x.firstAcc, x.reviewAcc, x.solidAcc, x.luckyRate].map(v => h('td', { class: 'n' }, v == null ? '—' : pct(v, 1) + '%')), h('td', { class: 'n' }, x.repeatMiss + '問'), h('td', { class: 'n' }, x.daysSince == null ? '—' : x.daysSince === 0 ? '今日' : x.daysSince + '日前')))))) : h('p', { class: 'muted small' }, '解答データがたまると、分野ごとの弱点が表示されます。'),
      h('p', { class: 'small muted' }, '正答率だけでなく、自信度・復習時の正答率・同じ誤りの反復を組み合わせて判定します（各分野5解答以上で判定）。')),
    h('h2', {}, '学習アドバイス'), h('div', { class: 'sheet' }, tipList(tips())));
}
const stat = (v, l) => h('div', { class: 'stat' }, h('b', {}, v), h('span', {}, l));
const sec = (t, el) => h('section', {}, h('h2', {}, t), h('div', { class: 'sheet' }, el));

// ---------- 初期設定 ----------
function settingsForm(S, { onSave, saveLabel }) {
  const v = { ...S.settings };
  const num = (k, label, min, max) => h('div', {}, h('label', { for: 'f-' + k }, label), h('input', { id: 'f-' + k, type: 'number', min, max, step: 5, value: v[k], inputmode: 'numeric', onchange: e => v[k] = Math.max(min, Math.min(max, +e.target.value || min)) }));
  return h('form', { onsubmit: e => { e.preventDefault(); onSave(v); } },
    h('label', { for: 'f-date' }, '受験予定日'), h('input', { id: 'f-date', type: 'date', value: v.examDate || '', min: dayKey(), onchange: e => v.examDate = e.target.value || null }), h('p', { class: 'small muted' }, '未定の場合は空欄のままで構いません（後から設定できます）。'),
    h('label', {}, '現在の IT 知識'), chips([{ v: 'beginner', label: '初めて学ぶ' }, { v: 'some', label: '少し知っている' }, { v: 'exp', label: '実務・学習経験あり' }], v.level, x => v.level = x),
    h('div', { class: 'grid2' }, num('weekdayMin', '平日の学習時間（分）', 5, 300), num('holidayMin', '休日の学習時間（分）', 5, 600)),
    h('label', {}, '苦手だと感じる分野（任意・複数可）'), chips(FIELDS.filter(f => LESSONS.some(l => l.field === f.id)).map(f => ({ v: f.id, label: (f.subject === 'B' ? '科目B ' : '') + f.name.replace(/（.*）/, '') })), v.weakFields, x => v.weakFields = x, { multi: true }),
    h('label', {}, '目標'), chips([{ v: 'pass', label: '合格ラインを確実に' }, { v: 'high', label: '余裕をもって合格' }], v.goal, x => v.goal = x),
    h('button', { class: 'primary big', type: 'submit', style: 'margin-top:18px' }, saveLabel));
}
export function onboard(root) {
  const S = st();
  root.replaceChildren(h('h1', {}, 'はじめに'), h('p', {}, '学習計画を作るために、いくつか教えてください。あとからいつでも変更できます。'),
    h('div', { class: 'sheet' }, settingsForm(S, { saveLabel: '学習計画を作る', onSave: async v => { S.settings = { ...v, onboarded: true }; await store.saveKV(['settings']); initSrs(); toast('学習計画を作成しました'); go('#/home'); } })),
    h('p', { class: 'small muted' }, 'データはこの端末のブラウザ内にのみ保存されます。外部には送信されません。'));
}

// ---------- マイページ ----------
export function me(root) {
  const S = st(), lv = levelOf(S.profile.xp), p = plan(), bs = badges(S), cfg = EXAM_CONFIGS[S.settings.examConfig];
  const last = {}; S.logs.forEach(l => last[l.id] = l); const wrong = ALL_ITEMS.filter(i => last[i.id] && !last[i.id].ok), marks = Object.keys(S.bookmarks).map(itemById).filter(Boolean), notes = Object.entries(S.notes).filter(([, t]) => t);
  const fields = FIELDS.filter(f => f.subject === 'A'), covered = fields.filter(f => LESSONS.some(l => l.field === f.id)), qcov = fields.filter(f => QUESTIONS.some(q => q.field === f.id));
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; try { await store.importData(await f.text()); initSrs(); applyPrefs(); toast('バックアップを復元しました'); go('#/home'); } catch (err) { toast('復元できませんでした：' + err.message); } } });
  const itemList = arr => arr.length ? h('ul', { class: 'list' }, arr.map(i => h('li', {}, h('details', {}, h('summary', { class: 'item' }, h('span', { class: 'grow' }, i.stem || i.term, h('span', { class: 'small muted', style: 'display:block' }, fieldName(i.field)))), h('div', { style: 'padding:0 2px 12px' }, i.type === 'term' ? h('p', {}, i.def) : h('div', {}, i.code && h('pre', { class: 'code' }, i.code), h('p', {}, h('b', {}, '正解：'), i.choices[i.answer].t), h('p', {}, i.explain)))))))
    : h('p', { class: 'muted small' }, 'まだありません。');
  const group = arr => { const by = {}; arr.forEach(i => (by[i.field] ||= []).push(i)); return Object.entries(by).map(([f, a]) => h('div', {}, h('h3', {}, fieldName(f)), itemList(a))); };
  root.replaceChildren(h('h1', {}, 'マイページ'),
    h('section', { class: 'sheet' }, h('div', { class: 'row between' }, h('div', { class: 'stat' }, h('b', {}, `Lv.${lv}　${titleOf(lv)}`), h('span', {}, `${S.profile.xp} XP`)), h('a', { class: 'btn sm', href: '#/search' }, icon('search', 16), '検索')),
      bs.length ? h('div', { class: 'chips', style: 'margin-top:10px' }, bs.map(b => h('span', { class: 'badge st-done' }, '★ ', b.label))) : h('p', { class: 'small muted' }, '実績バッジは、復習や教材の完了に応じて付与されます。')),
    h('h2', {}, '自分専用の参考書'), h('div', { class: 'sheet' },
      h('details', {}, h('summary', {}, h('b', {}, `追加した項目（${marks.length}）`)), group(marks)), h('details', {}, h('summary', {}, h('b', {}, `間違えた問題・苦手な用語（${wrong.length}）`)), group(wrong)),
      h('details', {}, h('summary', {}, h('b', {}, `自分のメモ（${notes.length}）`)), notes.length ? h('ul', { class: 'list' }, notes.map(([k, t]) => { const [kind, a] = k.split(':'); return h('li', { style: 'padding:8px 0' }, h('span', { class: 'small muted' }, kind === 'explain' ? `教材「${lessonById[a]?.title}」の自己説明` : `${a} の振り返り`), h('p', { style: 'margin:0;white-space:pre-wrap' }, t)); })) : h('p', { class: 'muted small' }, 'まだありません。')),
      h('details', {}, h('summary', {}, h('b', {}, '重要ポイント・公式（学習済み教材）')), LESSONS.filter(l => S.progress[l.id]?.done).map(l => h('div', {}, h('h3', {}, h('a', { href: `#/lesson/${l.id}` }, l.title)), h('ul', { class: 'keys' }, l.steps.filter(s => s.k === 'key').flatMap(s => s.items).map(t => h('li', {}, t))))))),
    h('h2', {}, '学習計画'), h('div', { class: 'sheet' },
      p.hasDate ? h('div', {}, h('p', {}, `推定必要時間 約${fmtMin(p.needMin)}（収録教材分）／試験日までの学習可能時間 約${fmtMin(p.availMin)}`, p.feasible ? '' : h('b', {}, '　→ 時間が不足しています')),
        h('h3', {}, 'ロードマップ'), h('ul', { class: 'keys' }, p.phases.map(ph => h('li', {}, h('b', {}, ph.name), `：${md(ph.from)}〜${md(ph.to)}　${ph.note}`))),
        p.weekly.length ? h('div', {}, h('h3', {}, '週間計画'), h('ul', { class: 'keys' }, p.weekly.map(w => h('li', {}, `${md(w.from)} の週：`, w.lessons.map(id => lessonById[id].title).join('、'))))) : null,
        h('h3', {}, '模擬試験の予定'), h('p', {}, p.mockDates.length ? p.mockDates.map(md).join('、') : '日程が短いため未設定'), h('p', { class: 'small muted' }, '学習できない日があっても、開くたびに残り日数から自動で引き直します。休日は土日のみ判定します（祝日は未対応）。'))
        : h('p', { class: 'muted' }, '受験予定日を設定すると、ロードマップと週間計画が表示されます。'),
      h('details', {}, h('summary', {}, h('b', {}, '設定を変更する')), settingsForm(S, { saveLabel: '保存して計画を更新', onSave: async v => { S.settings = { ...S.settings, ...v }; await store.saveKV(['settings']); toast('保存しました'); me(root); } }))),
    h('h2', {}, '表示'), h('div', { class: 'sheet' }, h('label', {}, 'テーマ'), chips([{ v: 'auto', label: '端末に合わせる' }, { v: 'light', label: 'ライト' }, { v: 'dark', label: 'ダーク' }], S.settings.theme, async x => { S.settings.theme = x; applyPrefs(); await store.saveKV(['settings']); }),
      h('label', {}, '文字サイズ'), chips([{ v: 0.9, label: '小' }, { v: 1, label: '標準' }, { v: 1.15, label: '大' }, { v: 1.3, label: '特大' }], S.settings.fontScale, async x => { S.settings.fontScale = x; applyPrefs(); await store.saveKV(['settings']); }),
      h('label', {}, '復習の目標想起率（高いほど復習回数が増えます）'), chips([{ v: 0.85, label: '85%' }, { v: 0.9, label: '90%（標準）' }, { v: 0.95, label: '95%' }], S.settings.retention, async x => { S.settings.retention = x; initSrs(); await store.saveKV(['settings']); })),
    h('h2', {}, 'バックアップ'), h('div', { class: 'sheet' }, h('p', { class: 'small muted' }, '学習データは自動でこの端末に保存されます。機種変更やブラウザのデータ消去に備えて、ときどきファイルに書き出してください。'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'grow', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([store.exportData()], { type: 'application/json' })), download: `fe-master-backup-${dayKey()}.json` }); document.body.append(a); a.click(); a.remove(); toast('バックアップを書き出しました'); } }, 'ファイルに書き出す'), h('button', { type: 'button', class: 'grow', onclick: () => file.click() }, 'ファイルから復元'), file),
      h('p', { class: 'small muted' }, '復元すると、現在のデータはファイルの内容で置き換わります。')),
    h('h2', {}, '試験制度の設定'), h('div', { class: 'sheet' }, h('p', {}, h('b', {}, cfg.label)), h('ul', { class: 'keys' }, Object.values(cfg.subjects).map(s => h('li', {}, `${s.name}：${s.questions}問・${s.minutes}分（${s.format}）`)), h('li', {}, cfg.syllabus), h('li', {}, `確認日 ${cfg.checkedAt}`)),
      h('p', { class: 'warn' }, `${EXAM_CONFIGS['fe-2027-draft'].label}：IPA は 2027年度からの新制度移行を予定していますが、区分・出題範囲は案の段階です。確定するまで本アプリは現行制度のみを扱います。`)),
    h('h2', {}, '収録状況と品質'), h('div', { class: 'sheet' }, h('ul', { class: 'keys' },
      h('li', {}, `教材 ${LESSONS.length} 本（科目Aの中分類 ${fields.length} のうち ${covered.length} 分野）`), h('li', {}, `練習問題 ${QUESTIONS.length} 問（科目A ${QUESTIONS.filter(q => q.subject === 'A').length}・科目B ${QUESTIONS.filter(q => q.subject === 'B').length}。中分類 ${qcov.length}/${fields.length} 分野）`),
      h('li', {}, `自動検算済み ${QUESTIONS.filter(q => q.verify === 'auto').length} 問／未監修 ${QUESTIONS.filter(q => q.verify === 'draft').length} 問`), h('li', {}, `用語カード ${TERMS.length} 枚、図解・実習 ${VIZ_INFO.length} 種`)),
      h('p', { class: 'small muted' }, 'すべて独自作成です。IPA 公開問題は収録していません（下記リンクから公式PDFを参照してください）。教材と「未監修」の問題は AI が作成し、人による監修を受けていません。誤りに気づいた場合は公式資料を優先してください。')),
    h('h2', {}, '参考資料'), h('div', { class: 'sheet' }, REFS.map(g => h('div', {}, h('h3', {}, g.title), h('ul', { class: 'keys' }, g.items.map(([t, u, n]) => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener' }, t), n ? h('span', { class: 'small muted' }, '　' + n) : null)))))),
    h('p', { class: 'small muted' }, `FE Master v${APP_VERSION}`, '　', h('button', { class: 'ghost sm', type: 'button', onclick: async e => { if (e.currentTarget.dataset.sure) { await store.resetAll(); applyPrefs(); go('#/onboard'); } else { e.currentTarget.dataset.sure = 1; e.currentTarget.textContent = 'もう一度押すと全データを消去します（元に戻せません）'; } } }, '全データを消去')));
}
export function applyPrefs() { const s = st().settings; document.documentElement.dataset.theme = s.theme; document.documentElement.style.setProperty('--fs', s.fontScale); }

// ---------- 検索 ----------
export function search(root, q0 = '') {
  const inp = h('input', { type: 'search', value: decodeURIComponent(q0), placeholder: '用語・教材・問題を検索', 'aria-label': '検索語', oninput: () => run() }), out = h('div', { 'aria-live': 'polite' });
  const strip = s => String(s).replace(/<[^>]+>/g, '');
  const run = () => {
    const q = inp.value.trim().toLowerCase(); if (!q) return out.replaceChildren(h('p', { class: 'muted small' }, '例：「公開鍵」「正規化」「サブネット」'));
    const hit = s => strip(s).toLowerCase().includes(q);
    const ts = TERMS.filter(t => hit(t.term) || hit(t.def)), ls = LESSONS.filter(l => hit(l.title) || l.steps.some(s => hit(JSON.stringify(s)))), qs = QUESTIONS.filter(x => hit(x.stem) || hit(x.explain) || x.choices.some(c => hit(c.t)));
    const fs = new Set([...ts, ...ls, ...qs].map(x => x.field)), vz = VIZ_INFO.filter(v => hit(v[1]) || hit(v[2]) || ls.some(l => l.steps.some(s => s.name === v[0])));
    const related = TERMS.filter(t => fs.has(t.field) && !ts.includes(t)).slice(0, 6);
    const blk = (t, arr, f) => arr.length ? h('section', {}, h('h2', {}, `${t}（${arr.length}）`), h('div', { class: 'sheet' }, h('ul', { class: 'list' }, arr.slice(0, 20).map(f)))) : null;
    out.replaceChildren(
      blk('用語', ts, t => h('li', { style: 'padding:8px 0' }, h('b', {}, t.term), h('p', { style: 'margin:0' }, t.def))), blk('教材', ls, l => h('li', {}, h('a', { class: 'item', href: `#/lesson/${l.id}` }, h('span', { class: 'grow' }, h('b', {}, l.title), h('span', { class: 'small muted' }, fieldName(l.field)))))),
      blk('図解・実習', vz, v => h('li', {}, h('a', { class: 'item', href: `#/sim/${v[0]}` }, h('span', { class: 'grow' }, h('b', {}, v[1]), h('span', { class: 'small muted' }, v[2]))))),
      blk('問題', qs, x => h('li', {}, h('details', {}, h('summary', { class: 'item' }, h('span', { class: 'grow' }, x.stem)), h('p', {}, h('b', {}, '正解：'), x.choices[x.answer].t), h('p', {}, x.explain)))),
      blk('関連用語', related, t => h('li', { style: 'padding:8px 0' }, h('b', {}, t.term), h('span', { class: 'small muted' }, '　' + t.def))),
      !(ts.length + ls.length + qs.length + vz.length) ? h('p', { class: 'muted' }, `「${inp.value}」に一致する項目はありません。別の言葉で試してください。`) : null);
  };
  root.replaceChildren(h('h1', {}, '検索'), inp, out); run(); inp.focus();
}

// ---------- 模擬試験 ----------
export function exam(root, sub) {
  const S = st(), cfg = EXAM_CONFIGS[S.settings.examConfig], sc = cfg.subjects?.[sub]; if (!sc) return root.replaceChildren(h('p', {}, 'この試験設定では模擬試験を実施できません。'));
  const pool = QUESTIONS.filter(q => q.subject === sub), n = Math.min(pool.length, sc.questions), full = n === sc.questions, minutes = Math.max(5, Math.round(sc.minutes * n / sc.questions));
  const past = S.mocks.filter(m => m.subject === sub);
  root.replaceChildren(h('a', { class: 'btn ghost sm', href: '#/review' }, '← 復習へ戻る'), h('h1', {}, `模擬試験　${sc.name}`),
    h('div', { class: 'sheet' }, h('p', {}, `本試験の形式：${sc.questions}問・${sc.minutes}分（${sc.format}）`),
      full ? null : h('p', { class: 'warn' }, `収録問題が ${pool.length} 問のため、同じ時間配分に縮小した ${n}問・${minutes}分 で実施します。本試験と同じ規模の模擬試験ではありません。`),
      h('p', { class: 'small muted' }, cfg.scoringNote + ' 結果は「正答率」として表示します。'),
      h('button', { class: 'primary big', type: 'button', onclick: start }, `開始する（${n}問・${minutes}分）`)),
    past.length ? h('div', {}, h('h2', {}, '履歴'), h('div', { class: 'sheet tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '日付'), h('th', { class: 'n' }, '正解'), h('th', { class: 'n' }, '正答率'), h('th', { class: 'n' }, '所要'))), h('tbody', {}, past.slice().reverse().map(m => h('tr', {}, h('td', {}, dayKey(m.ts)), h('td', { class: 'n' }, `${m.correct}/${m.n}`), h('td', { class: 'n' }, pct(m.rate, 1) + '%'), h('td', { class: 'n' }, fmtMin(m.usedMin))))))))
      : null);
  function start() {
    document.body.classList.add('focus');
    const qs = shuffle(pool).slice(0, n).map(q => ({ q, order: shuffleChoices(q).order })), ans = Array(n).fill(null), flags = new Set(), spent = Array(n).fill(0);
    let cur = 0, tq = Date.now(); const t0 = Date.now(), end = t0 + minutes * 60000;
    const clock = h('b', { class: 'num', role: 'timer' }), body = h('div'), grid = h('div', { class: 'qnav' }), listBox = h('details', { class: 'sheet' }, h('summary', {}, h('b', {}, '問題一覧')), grid);
    const tick = () => { const r = Math.max(0, end - Date.now()); clock.textContent = `残り ${Math.floor(r / 60000)}:${String(Math.floor(r / 1000) % 60).padStart(2, '0')}`; if (r <= 0) finish(); };
    const timer = setInterval(tick, 1000); const leave = () => { clearInterval(timer); document.body.classList.remove('focus'); window.removeEventListener('hashchange', leave); }; window.addEventListener('hashchange', leave);
    const move = k => { spent[cur] += Date.now() - tq; tq = Date.now(); cur = Math.max(0, Math.min(n - 1, k)); draw(); };
    const draw = () => {
      const { q, order } = qs[cur], left = ans.filter(a => a == null).length;
      grid.replaceChildren(...qs.map((_, k) => h('button', { type: 'button', class: [ans[k] != null && 'answered', flags.has(k) && 'flag', k === cur && 'cur'].filter(Boolean).join(' '), 'aria-label': `問${k + 1} ${ans[k] != null ? '回答済み' : '未回答'}${flags.has(k) ? ' 見直し' : ''}`, onclick: () => move(k) }, k + 1)));
      body.replaceChildren(h('div', { class: 'sheet' }, h('div', { class: 'row between small muted' }, h('span', {}, `問 ${cur + 1} / ${n}`), h('span', {}, `未回答 ${left}`)), h('p', { class: 'stem' }, q.stem), q.code && h('pre', { class: 'code' }, q.code),
        h('div', { class: 'choices' }, order.map((ci, pos) => h('button', { class: 'choice', type: 'button', 'aria-pressed': String(ans[cur] === ci), onclick: () => { ans[cur] = ci; draw(); } }, h('span', { class: 'k' }, 'アイウエ'[pos]), h('span', { class: 'grow' }, q.choices[ci].t)))),
        h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { type: 'button', disabled: cur === 0, onclick: () => move(cur - 1) }, '前へ'), h('button', { type: 'button', 'aria-pressed': String(flags.has(cur)), class: 'grow', onclick: () => { flags.has(cur) ? flags.delete(cur) : flags.add(cur); draw(); } }, icon('flag', 16), flags.has(cur) ? '見直しフラグを外す' : 'あとで見直す'), h('button', { type: 'button', class: 'primary', disabled: cur === n - 1, onclick: () => move(cur + 1) }, '次へ'))));
    };
    const endB = h('button', { type: 'button', onclick: () => { const left = ans.filter(a => a == null).length; if (endB.dataset.sure) finish(); else { endB.dataset.sure = 1; endB.textContent = left ? `未回答が ${left} 問あります。もう一度押すと採点します` : 'もう一度押すと採点します'; } } }, '試験を終了して採点');
    root.replaceChildren(h('div', { class: 'row between', style: 'position:sticky;top:52px;background:var(--paper);padding:6px 0;z-index:5' }, h('b', {}, `模擬試験 ${sc.name}`), clock), body, listBox, endB);
    tick(); draw();
    async function finish() {
      spent[cur] += Date.now() - tq; leave();
      const res = qs.map(({ q }, k) => ({ q, a: ans[k], ok: ans[k] === q.answer, ms: spent[k] })), correct = res.filter(r => r.ok).length, byField = {};
      res.forEach(r => { const b = byField[r.q.field] ||= { n: 0, ok: 0 }; b.n++; b.ok += r.ok; });
      const usedMin = Math.max(1, Math.round((Date.now() - t0) / 60000));
      for (const r of res) if (r.a != null) { const x = store.applyAnswer(S, ctx.srs, { id: r.q.id, field: r.q.field, rating: r.ok ? 3 : 1, ok: r.ok, ms: r.ms, conf: 'maybe', mode: 'mock' }); await store.persistAnswer(x); }
      await store.addMock({ ts: Date.now(), subject: sub, n, full, correct, rate: correct / n, usedMin, byField, unanswered: res.filter(r => r.a == null).length });
      const slow = [...res].sort((a, b) => b.ms - a.ms).slice(0, 3);
      root.replaceChildren(h('h1', {}, '採点結果'), h('div', { class: 'sheet' }, h('div', { class: 'grid2' }, stat(`${correct} / ${n}`, '正解数'), stat(pct(correct, n) + '%', '正答率'), stat(fmtMin(usedMin), `所要時間（制限 ${minutes}分）`), stat(`${Math.round(res.reduce((s, r) => s + r.ms, 0) / n / 1000)}秒`, '1問あたり平均')),
        h('p', { class: 'warn' }, '正答率は IPA の評価点ではありません。本試験の合否は IPA の評価方式で決まります。' + (full ? '' : ' また、今回は縮小版のため、本試験の出題比率を再現していません。'))),
        h('h2', {}, '分野別'), h('div', { class: 'sheet tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '分野'), h('th', { class: 'n' }, '正解'), h('th', { class: 'n' }, '正答率'))), h('tbody', {}, Object.entries(byField).map(([f, b]) => h('tr', {}, h('td', {}, fieldName(f)), h('td', { class: 'n' }, `${b.ok}/${b.n}`), h('td', { class: 'n' }, pct(b.ok, b.n) + '%')))))),
        h('h2', {}, '時間をかけた問題'), h('div', { class: 'sheet' }, h('ul', { class: 'keys' }, slow.map(r => h('li', {}, `${Math.round(r.ms / 1000)}秒：${r.q.stem.slice(0, 40)}…${r.ok ? '（正解）' : '（不正解）'}`)))),
        h('h2', {}, '間違えた問題・未回答の問題'), h('div', { class: 'sheet' }, res.some(r => !r.ok) ? h('ul', { class: 'list' }, res.filter(r => !r.ok).map(r => h('li', {}, h('details', {}, h('summary', { class: 'item' }, h('span', { class: 'grow' }, r.q.stem)), r.q.code && h('pre', { class: 'code' }, r.q.code), h('p', {}, h('b', {}, 'あなたの解答：'), r.a == null ? '未回答' : `${r.q.choices[r.a].t}（${r.q.choices[r.a].why}）`), h('p', {}, h('b', {}, '正解：'), r.q.choices[r.q.answer].t), h('p', {}, r.q.explain))))) : h('p', {}, '全問正解です。'), h('p', { class: 'small muted' }, '間違えた問題は復習スケジュールに登録されました。')),
        h('a', { class: 'btn primary big', href: '#/analysis' }, '実力分析を見る'));
      window.scrollTo({ top: 0 });
    }
  }
}
