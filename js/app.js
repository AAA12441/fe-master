// 起動・ルーティング
import { h, icon, $ } from './ui/dom.js';
import { st, store, initSrs, dueQueue } from './ui/ctx.js';
import * as V from './ui/views.js';
import * as V2 from './ui/views2.js';

// replaceChildren / append に null/false/配列を渡せるようにする（条件付き描画を簡潔に書くため）
const rc = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...kids) { return rc.apply(this, kids.flat(Infinity).filter(k => k != null && k !== false)); };
const ap = Element.prototype.append;
Element.prototype.append = function (...kids) { return ap.apply(this, kids.flat(Infinity).filter(k => k != null && k !== false)); };

const TABS = [['home', 'ホーム', 'home'], ['learn', '学習', 'learn'], ['review', '復習', 'review'], ['analysis', '実力分析', 'chart'], ['me', 'マイページ', 'me']];
const ROUTES = {
  home: [V.home, 'home'], learn: [V.learn, 'learn'], lesson: [V.lesson, 'learn', true], sim: [V.sim, 'learn'], scenario: [V.scenario, 'learn'],
  review: [V.review, 'review'], drill: [V.drill, 'review', true], session: [V.session, 'home', true], exam: [V2.exam, 'review'],
  analysis: [V2.analysis, 'analysis'], me: [V2.me, 'me'], search: [V2.search, 'me'], onboard: [V2.onboard, 'home', true]
};
function render() {
  const [name = 'home', ...args] = location.hash.replace(/^#\/?/, '').split('/');
  if (!st().settings.onboarded && name !== 'onboard') { location.replace('#/onboard'); return; }
  const [view, tab, focus] = ROUTES[name] || ROUTES.home, main = $('#main');
  document.body.classList.toggle('focus', !!focus); // 学習中はナビゲーションを隠して集中できるようにする
  $('#tabs').replaceChildren(TABS.map(([id, label, ic]) => h('a', { href: `#/${id}`, 'aria-current': id === tab ? 'page' : null }, icon(ic, 24), label)));
  const due = dueQueue().total; $('#top-right').textContent = due ? `復習 ${due} 件` : '';
  main.replaceChildren();
  try { view(main, ...args.map(decodeURIComponent)); } catch (e) { console.error(e); main.replaceChildren(h('p', { class: 'warn' }, '画面を表示できませんでした：' + e.message), h('a', { class: 'btn', href: '#/home' }, 'ホームへ戻る')); }
  window.scrollTo({ top: 0 }); document.title = `${TABS.find(t => t[0] === tab)[1]} — FE Master`;
}
async function boot() {
  try { await store.load(); } catch (e) { $('#main').replaceChildren(h('p', { class: 'warn' }, '学習データを読み込めませんでした（プライベートブラウズではデータを保存できない場合があります）：' + e.message)); }
  initSrs(); V2.applyPrefs();
  window.addEventListener('hashchange', render); render();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {}); // ブラウザによる自動削除を防ぐ要求
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(e => console.warn('オフライン対応を有効にできませんでした', e));
}
boot();
