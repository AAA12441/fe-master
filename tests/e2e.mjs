// ブラウザ結合テスト（Playwright + Chrome）。実行: BASE=http://localhost:8765/ node tests/e2e.mjs
// playwright はこのプロジェクトに同梱していない。PLAYWRIGHT=<playwright の node_modules パス> で指定する。
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/shots'; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ja-JP', timezoneId: 'Asia/Shanghai', acceptDownloads: true });
const p = await ctx.newPage(); const errs = [], results = []; let fails = 0;
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fails++; };
const shot = n => p.screenshot({ path: `${OUT}/${n}.png` });
const nav = async h => { await p.goto(BASE + h); await p.waitForTimeout(250); ok(`不要な文字列なし ${h}`, !/undefined|\bNaN\b|\[object/.test(await p.locator('main').innerText())); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`表示 ${h}`, (await p.locator('main').innerText()).length > 20 && !(await p.locator('main .warn', { hasText: '画面を表示できません' }).count())); ok(`横スクロールなし ${h}`, ov <= 0, `overflow=${ov}`); };
const answer = async (pick = 0, rating = '普通に思い出せた') => { // 1問解く。term カードにも対応
  if (await p.locator('.redsheet[aria-label="答えを表示"]').count()) await p.locator('.redsheet').last().click();
  else { await p.locator('.choice:not([disabled])').nth(pick).click(); await p.getByRole('button', { name: '自信あり' }).click(); }
  const r = p.locator('.rate button:not([disabled])'); const want = r.filter({ hasText: rating }); await ((await want.count()) ? want : r.first()).first().click(); await p.waitForTimeout(120);
};
// 1. 初回起動→初期設定
await p.goto(BASE); await p.waitForTimeout(500);
ok('初回は初期設定へ', p.url().includes('#/onboard')); ok('初期値 平日60分', await p.locator('#f-weekdayMin').inputValue() === '60'); ok('初期値 休日120分', await p.locator('#f-holidayMin').inputValue() === '120');
const d = new Date(Date.now() + 100 * 86400000).toISOString().slice(0, 10); await p.locator('#f-date').fill(d); await shot('01-onboard');
await p.getByRole('button', { name: '学習計画を作る' }).click(); await p.waitForTimeout(300);
ok('ホームに残り日数', /あと\s*(99|100|101)\s*日/.test(await p.locator('main').innerText())); await shot('02-home');
// 2. 今日の学習：教材→確認テスト
await p.locator('button.big', { hasText: '今日の学習を始める' }).click(); await p.waitForTimeout(300);
ok('学習中はタブを隠す', await p.locator('#tabs').isHidden()); ok('最初の教材が出る', (await p.locator('main').innerText()).includes('予備問題'));
await p.locator('.redsheet').first().click(); await shot('03-lesson-pre');
for (let i = 0; i < 8 && await p.getByRole('button', { name: /^次へ$/ }).isVisible(); i++) { await p.getByRole('button', { name: /^次へ$/ }).click(); await p.waitForTimeout(150); if (i === 0) await shot('04-lesson-viz'); }
ok('確認テストに到達', (await p.locator('main').innerText()).includes('確認テスト')); await shot('05-quiz');
await p.locator('.choice').first().click(); await p.getByRole('button', { name: '自信あり' }).click(); await p.waitForTimeout(150); await shot('06-feedback');
ok('不要な文字列が出ない', !/undefined|false|null|NaN/.test(await p.locator('main').innerText())); ok('正誤と解説を表示', await p.locator('.verdict').count() === 1 && await p.locator('.choice .why').count() === 4);
const r0 = p.locator('.rate button:not([disabled])'); await r0.first().click(); await p.waitForTimeout(150);
for (let i = 0; i < 3; i++) await answer(i % 4);
await p.locator('button:visible', { hasText: '教材を完了する' }).first().click(); await p.waitForTimeout(400);
ok('確認問題ステージへ進む', (await p.locator('main').innerText()).includes('確認問題'));
for (let i = 0; i < 12 && await p.locator('.choice:not([disabled])').count(); i++) await answer(1);
await p.getByRole('button', { name: '次へ進む' }).click(); await p.waitForTimeout(200);
ok('振り返りを表示', (await p.locator('main').innerText()).includes('今日の振り返り')); await shot('07-reflect');
await p.getByRole('button', { name: '学習を終える' }).click(); await p.waitForTimeout(200);
// 3. 保存の確認（再読み込み）
const snap = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('fe-master'); r.onsuccess = () => { const t = r.result.transaction(['logs', 'cards', 'kv']); const out = {}; t.objectStore('logs').count().onsuccess = e => out.logs = e.target.result; t.objectStore('cards').count().onsuccess = e => out.cards = e.target.result; t.objectStore('kv').get('profile').onsuccess = e => out.xp = e.target.result.xp; t.objectStore('kv').get('progress').onsuccess = e => out.done = Object.values(e.target.result).filter(x => x.done).length; t.oncomplete = () => res(out); }; }));
const s1 = await snap(); ok('解答履歴が保存される', s1.logs >= 5 && s1.cards >= 5, JSON.stringify(s1)); ok('教材完了とXPが保存される', s1.done === 1 && s1.xp >= 30);
await p.reload(); await p.waitForTimeout(400); const s2 = await snap(); ok('再読み込み後も残る', JSON.stringify(s1) === JSON.stringify(s2));
// 4. 各画面
for (const h of ['#/home', '#/learn', '#/review', '#/analysis', '#/me', '#/search/公開鍵', '#/exam/A', '#/exam/B', '#/scenario/s-net', '#/drill/terms', '#/drill/mix', '#/session/5',
  ...['sort', 'search', 'radix', 'logic', 'stackq', 'handshake', 'pki', 'subnet', 'avail', 'bep', 'pseudo', 'sql'].map(v => '#/sim/' + v), ...['l-radix', 'l-logic', 'l-search', 'l-sort', 'l-stack', 'l-subnet', 'l-tcp', 'l-pki', 'l-db', 'l-avail', 'l-bep', 'l-pseudo'].map(l => '#/lesson/' + l)]) await nav(h);
for (const [h, n] of [['#/learn', '08-learn'], ['#/review', '09-review'], ['#/analysis', '10-analysis'], ['#/me', '11-me']]) { await p.goto(BASE + h); await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true }); }
ok('グラフが描画される', await (async () => { await p.goto(BASE + '#/analysis'); await p.waitForTimeout(200); return await p.locator('.chart svg').count() >= 4; })());
// 5. 図解の操作
await p.goto(BASE + '#/sim/sort'); await p.waitForTimeout(200); const note0 = await p.locator('.note').innerText(); await p.getByRole('button', { name: '1ステップ進む' }).click(); const note1 = await p.locator('.note').innerText();
ok('ステップ送り', note0 !== note1); await p.getByRole('button', { name: '1ステップ戻る' }).click(); ok('ステップ戻し', await p.locator('.note').innerText() === note0);
await p.getByRole('button', { name: '再生' }).click(); await p.waitForTimeout(1200); await p.getByRole('button', { name: '一時停止' }).click(); ok('再生・一時停止', await p.locator('.note').innerText() !== note0); await shot('12-sort');
await p.locator('input[aria-label^="入力値"]').fill('9,1,5'); await p.locator('input[aria-label^="入力値"]').dispatchEvent('change'); ok('入力値変更', await p.locator('.bar').count() === 3);
await p.goto(BASE + '#/sim/sql'); await p.waitForTimeout(1500); ok('SQL実行結果', await p.locator('.viz tbody tr').count() === 7); await p.getByRole('button', { name: '集計' }).click(); await p.waitForTimeout(300); ok('GROUP BY', await p.locator('.viz tbody tr').count() === 4); await shot('13-sql');
await p.goto(BASE + '#/sim/pseudo'); await p.waitForTimeout(300); ok('擬似言語の実行', (await p.locator('.viz').innerText()).includes('戻り値 15')); await shot('14-pseudo');
await p.goto(BASE + '#/sim/subnet'); await p.waitForTimeout(200); ok('Ping 失敗（別ネットワーク）', (await p.locator('.verdict').innerText()).includes('失敗')); await p.locator('input[aria-label^="PC-B"]').fill('192.168.10.150'); ok('Ping 成功（同一ネットワーク）', (await p.locator('.verdict').innerText()).includes('成功')); await shot('15-subnet');
await p.goto(BASE + '#/sim/handshake'); await p.waitForTimeout(200); await p.getByRole('button', { name: '1ステップ進む' }).click(); await p.getByRole('button', { name: '1ステップ進む' }).click(); await shot('16-handshake');
// 6. 模擬試験
await p.goto(BASE + '#/exam/B'); await p.waitForTimeout(200); await p.getByRole('button', { name: /開始する/ }).click(); await p.waitForTimeout(200);
await p.locator('.choice').first().click(); await p.getByRole('button', { name: 'あとで見直す' }).click(); await p.getByRole('button', { name: '次へ', exact: true }).click(); await p.locator('.choice').nth(1).click();
await p.locator('summary', { hasText: '問題一覧' }).click(); ok('回答済み・フラグ表示', await p.locator('.qnav .answered').count() === 2 && await p.locator('.qnav .flag').count() === 1); await shot('17-exam');
await p.getByRole('button', { name: /採点/ }).click(); await p.getByRole('button', { name: /採点/ }).click(); await p.waitForTimeout(500);
const res = await p.locator('main').innerText(); ok('採点結果と注意書き', res.includes('採点結果') && res.includes('評価点ではありません')); await shot('18-exam-result');
const s3 = await snap(); ok('模擬試験の解答も履歴に入る', s3.logs === s2.logs + 2);
// 7. バックアップ→全消去→復元
await p.goto(BASE + '#/me'); await p.waitForTimeout(200); const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'ファイルに書き出す' }).click()]); const file = `${OUT}/backup.json`; await dl.saveAs(file);
const bk = JSON.parse(fs.readFileSync(file, 'utf8')); ok('バックアップの中身', bk.app === 'fe-master' && bk.logs.length === s3.logs && bk.mocks.length === 1);
await p.getByRole('button', { name: '全データを消去' }).click(); await p.getByRole('button', { name: /もう一度押すと全データ/ }).click(); await p.waitForTimeout(400); ok('消去後は初期設定へ', p.url().includes('#/onboard'));
await p.evaluate(() => { const s = JSON.parse(JSON.stringify({ onboarded: true })); }); await p.locator('#f-date').fill(d); await p.getByRole('button', { name: '学習計画を作る' }).click(); await p.waitForTimeout(500); await p.goto(BASE + '#/me'); await p.waitForTimeout(200);
await p.locator('input[type=file]').setInputFiles(file); await p.waitForTimeout(600); const s4 = await snap(); ok('復元で元に戻る', s4.logs === s3.logs && s4.cards === s3.cards && s4.xp === s3.xp, JSON.stringify(s4));
// 8. 日付またぎ：時計を進めると復習期限が来る
await p.clock.install({ time: new Date(Date.now() + 3 * 86400000) }); await p.goto(BASE + '#/review'); await p.waitForTimeout(300); const dueTxt = await p.locator('.stat b').first().innerText(); ok('3日後に復習期限が来る', parseInt(dueTxt) > 0, dueTxt); await shot('19-due');
await p.getByRole('button', { name: '復習を始める' }).click(); await p.waitForTimeout(200); await answer(0); const s5 = await snap(); ok('復習の解答を記録', s5.logs === s4.logs + 1);
// 9. ダークモード・文字サイズ・PC幅
await p.goto(BASE + '#/me'); await p.getByRole('button', { name: 'ダーク' }).click(); await p.getByRole('button', { name: '特大' }).click(); await p.goto(BASE + '#/home'); await p.waitForTimeout(200); await shot('20-dark-large');
ok('ダークモード適用', await p.evaluate(() => document.documentElement.dataset.theme === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(15, 24, 32)'));
ok('特大でも横スクロールなし', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.setViewportSize({ width: 1280, height: 800 }); await p.goto(BASE + '#/analysis'); await p.waitForTimeout(200); await shot('21-desktop'); await p.setViewportSize({ width: 390, height: 844 });
// 10. タップ領域・ラベル
await p.goto(BASE + '#/home'); await p.waitForTimeout(200);
const small = await p.evaluate(() => [...document.querySelectorAll('button, a.btn, #tabs a, .item')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 40)).map(e => e.textContent.slice(0, 12)));
ok('タップ領域 40px 以上', small.length === 0, small.join('|'));
const unl = await p.evaluate(() => [...document.querySelectorAll('button, a, input, select, textarea')].filter(e => e.offsetParent && !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.length)).length); ok('操作要素に名前がある', unl === 0, String(unl));
// 11. オフライン
await p.goto(BASE); await p.waitForTimeout(1500); const sw = await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())); ok('Service Worker 登録', sw);
await p.waitForTimeout(800); await ctx.setOffline(true); await p.reload().catch(() => {}); await p.waitForTimeout(600); ok('オフラインで起動', (await p.locator('main').innerText().catch(() => '')).includes('今日の学習'));
await p.goto(BASE + '#/sim/sql').catch(() => {}); await p.waitForTimeout(1500); ok('オフラインで SQL 実習', await p.locator('.viz tbody tr').count() === 7); await shot('22-offline'); await ctx.setOffline(false);
ok('コンソールエラーなし', errs.length === 0, errs.slice(0, 5).join(' / '));
console.log(results.filter(r => r.startsWith('FAIL')).join('\n') || '(失敗なし)'); console.log(`合計 ${results.length} 件 / 失敗 ${fails} 件`);
fs.writeFileSync(`${OUT}/results.txt`, results.join('\n')); await b.close(); process.exit(fails ? 1 : 0);
