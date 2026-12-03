// 図解・シミュレーター。各関数は (親要素, パラメータ) を受け取り、その中に描画する。
import { h, icon } from './dom.js';
import { run, fmt } from '../core/pseudo.js';

/** 共通ステッパー：再生・一時停止・1ステップ進む/戻る・速度変更・リセット */
function stepper(box, render) {
  let steps = [], i = 0, timer = null, speed = 900;
  const pos = h('span', { class: 'small muted num', 'aria-live': 'off' });
  const playB = h('button', { type: 'button', 'aria-label': '再生', onclick: () => timer ? stop() : play() }, icon('play'));
  const show = () => { pos.textContent = steps.length ? `${i + 1} / ${steps.length}` : ''; if (steps.length) render(steps[i], i); };
  const stop = () => { clearInterval(timer); timer = null; playB.replaceChildren(icon('play')); playB.setAttribute('aria-label', '再生'); };
  const play = () => { if (i >= steps.length - 1) i = 0; playB.replaceChildren(icon('pause')); playB.setAttribute('aria-label', '一時停止'); show(); timer = setInterval(() => { if (i >= steps.length - 1) return stop(); i++; show(); }, speed); };
  const go = d => { stop(); i = Math.max(0, Math.min(steps.length - 1, i + d)); show(); };
  box.append(h('div', { class: 'ctrl' },
    h('button', { type: 'button', 'aria-label': '1ステップ戻る', onclick: () => go(-1) }, icon('prev')), playB,
    h('button', { type: 'button', 'aria-label': '1ステップ進む', onclick: () => go(1) }, icon('next')),
    h('button', { type: 'button', 'aria-label': 'リセット', onclick: () => { stop(); i = 0; show(); } }, icon('reset')),
    h('select', { 'aria-label': '再生速度', onchange: e => { speed = +e.target.value; if (timer) { stop(); play(); } } },
      h('option', { value: 1600 }, 'ゆっくり'), h('option', { value: 900, selected: true }, '標準'), h('option', { value: 350 }, '速い')), pos));
  return { set(s) { stop(); steps = s; i = 0; show(); } };
}
const parseNums = (s, max = 10) => s.split(/[\s,、]+/).map(Number).filter(n => Number.isFinite(n)).slice(0, max);
const barsEl = () => h('div', { class: 'bars-wrap' }, h('div', { class: 'bars' }));
function drawBars(wrap, st) {
  const max = Math.max(...st.a, 1), box = wrap.firstChild;
  box.replaceChildren(...st.a.map((v, k) => h('div', { class: 'bar ' + (st.swap?.includes(k) ? 'swap' : st.cmp?.includes(k) ? 'cmp' : st.fixed?.includes(k) ? 'fix' : '') + (st.dim?.includes(k) ? ' dim' : ''), style: `height:${Math.max(8, v / max * 100)}%` }, h('span', {}, v), h('em', {}, st.tags?.[k] ?? `[${k + 1}]`))));
}

// ---- 整列 ----
export function sortSteps(kind, input) {
  const a = input.slice(), n = a.length, S = []; let cmps = 0, swaps = 0; const fixed = [];
  const push = (o) => S.push({ a: a.slice(), fixed: fixed.slice(), cmps, swaps, ...o });
  push({ note: '初期状態' });
  if (kind === 'bubble') for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) { cmps++; push({ cmp: [j, j + 1], note: `${a[j]} と ${a[j + 1]} を比較` + (a[j] > a[j + 1] ? ' → 左が大きいので交換する' : ' → そのまま') }); if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; swaps++; push({ swap: [j, j + 1], note: '交換した' }); } }
    fixed.push(n - 1 - i); push({ note: `${i + 1}回目の走査が終了。${a[n - 1 - i]} の位置が確定` });
  }
  if (kind === 'select') for (let i = 0; i < n - 1; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) { cmps++; push({ cmp: [m, j], note: `暫定の最小値 ${a[m]} と ${a[j]} を比較` + (a[j] < a[m] ? ' → 最小値を更新' : '') }); if (a[j] < a[m]) m = j; }
    if (m !== i) { [a[i], a[m]] = [a[m], a[i]]; swaps++; push({ swap: [i, m], note: `最小値 ${a[i]} を未整列部分の先頭と交換` }); }
    fixed.push(i); push({ note: `${a[i]} の位置が確定` });
  }
  if (kind === 'insert') for (let i = 1; i < n; i++) {
    let j = i; push({ cmp: [i], note: `${a[i]} を、左側の整列済み部分に挿入する` });
    while (j > 0) { cmps++; push({ cmp: [j - 1, j], note: `${a[j - 1]} と ${a[j]} を比較` + (a[j - 1] > a[j] ? ' → 左が大きいので入れ替えて左へ進む' : ' → 挿入位置が決まった') }); if (a[j - 1] <= a[j]) break; [a[j - 1], a[j]] = [a[j], a[j - 1]]; swaps++; push({ swap: [j - 1, j], note: '入れ替えた' }); j--; }
  }
  fixed.splice(0, fixed.length, ...a.map((_, k) => k)); push({ note: `整列完了（比較 ${cmps} 回、交換 ${swaps} 回）` });
  return S;
}
function sort(box) {
  const wrap = barsEl(), note = h('div', { class: 'note', 'aria-live': 'polite' }), cnt = h('div', { class: 'small muted num' });
  const kind = h('select', { 'aria-label': '整列法' }, h('option', { value: 'bubble' }, 'バブルソート'), h('option', { value: 'select' }, '選択ソート'), h('option', { value: 'insert' }, '挿入ソート'));
  const inp = h('input', { value: '5, 3, 8, 1, 6, 2', inputmode: 'numeric', 'aria-label': '入力値（カンマ区切り、最大10個）' });
  box.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, kind), h('div', { class: 'grow' }, inp)), wrap,
    h('div', { class: 'legend' }, h('span', {}, h('i', { style: 'background:var(--blue)' }), '比較中'), h('span', {}, h('i', { style: 'background:var(--red)' }), '交換'), h('span', {}, h('i', { style: 'background:var(--green)' }), '位置確定')), note, cnt);
  const st = stepper(box, s => { drawBars(wrap, s); note.textContent = s.note; cnt.textContent = `比較 ${s.cmps} 回 ／ 交換 ${s.swaps} 回`; });
  const reload = () => { const a = parseNums(inp.value); if (a.length >= 2) st.set(sortSteps(kind.value, a)); };
  kind.onchange = reload; inp.onchange = reload; reload();
}
// ---- 探索 ----
export function searchSteps(kind, a, x) {
  const S = []; let c = 0; const all = a.map((_, k) => k);
  if (kind === 'linear') { for (let i = 0; i < a.length; i++) { c++; const hit = a[i] === x; S.push({ a, cmp: [i], dim: all.filter(k => k < i), c, note: `${i + 1}番目の ${a[i]} と比較` + (hit ? ' → 一致。探索終了' : ' → 不一致。次へ') }); if (hit) return S; } S.push({ a, dim: all, c, note: '最後まで見つからなかった' }); return S; }
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; c++; const tags = a.map((_, k) => [k === lo && 'low', k === mid && 'mid', k === hi && 'high'].filter(Boolean).join('/') || `[${k + 1}]`);
    const dim = all.filter(k => k < lo || k > hi);
    if (a[mid] === x) { S.push({ a, cmp: [mid], dim, tags, c, note: `中央 [${mid + 1}] の ${a[mid]} と比較 → 一致。探索終了` }); return S; }
    S.push({ a, cmp: [mid], dim, tags, c, note: `中央 [${mid + 1}] の ${a[mid]} と比較 → ${a[mid] < x ? '探す値の方が大きい。low ← mid + 1' : '探す値の方が小さい。high ← mid − 1'}` });
    if (a[mid] < x) lo = mid + 1; else hi = mid - 1; }
  S.push({ a, dim: all, c, note: 'low > high になった。見つからなかった' }); return S;
}
function search(box) {
  const wrap = barsEl(), note = h('div', { class: 'note', 'aria-live': 'polite' }), cnt = h('div', { class: 'small muted num' });
  const kind = h('select', { 'aria-label': '探索法' }, h('option', { value: 'binary' }, '二分探索'), h('option', { value: 'linear' }, '線形探索'));
  const arr = h('input', { value: '2, 5, 8, 12, 16, 23, 38, 41, 47', 'aria-label': 'データ（自動で昇順に並べ替えます）' }), x = h('input', { value: '16', inputmode: 'numeric', 'aria-label': '探す値' });
  box.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, kind), h('div', { style: 'width:6em' }, x)), arr, wrap, note, cnt);
  const st = stepper(box, s => { drawBars(wrap, s); note.textContent = s.note; cnt.textContent = `比較回数 ${s.c} 回`; });
  const reload = () => { const a = parseNums(arr.value).sort((p, q) => p - q); arr.value = a.join(', '); if (a.length) st.set(searchSteps(kind.value, a, Number(x.value))); };
  kind.onchange = arr.onchange = x.onchange = reload; reload();
}
// ---- 2進数・16進数 ----
function radix(box) {
  let v = 45; const bits = h('div', { class: 'bits' }), out = h('div', { class: 'grid2', style: 'margin-top:10px' });
  const draw = () => {
    bits.replaceChildren(...Array.from({ length: 8 }, (_, k) => { const w = 1 << (7 - k), on = !!(v & w); return h('button', { class: 'bit', type: 'button', 'aria-pressed': String(on), 'aria-label': `重み${w}のビット`, onclick: () => { v ^= w; draw(); } }, on ? '1' : '0', h('small', {}, w)); }));
    const ones = [128, 64, 32, 16, 8, 4, 2, 1].filter(w => v & w);
    out.replaceChildren(stat('10進数', v), stat('16進数', v.toString(16).toUpperCase().padStart(2, '0')), stat('2進数（4ビット区切り）', v.toString(2).padStart(8, '0').replace(/(....)/, '$1 ')), stat('2の補数として読むと', v >= 128 ? v - 256 : v),
      h('p', { class: 'small muted', style: 'grid-column:1/-1' }, ones.length ? `${ones.join(' + ')} = ${v}` : 'すべて 0'));
  };
  box.append(bits, out); draw();
}
const stat = (label, val) => h('div', { class: 'stat' }, h('b', {}, String(val)), h('span', {}, label));
// ---- 論理回路 ----
function logic(box) {
  let A = 1, B = 0; const tb = h('tbody'), tog = h('div', { class: 'row' });
  const G = [['AND', (a, b) => a & b], ['OR', (a, b) => a | b], ['XOR', (a, b) => a ^ b], ['NAND', (a, b) => 1 - (a & b)], ['NOR', (a, b) => 1 - (a | b)], ['NOT A', a => 1 - a]];
  const draw = () => {
    tog.replaceChildren(...[['A', A], ['B', B]].map(([n, val]) => h('button', { class: 'bit grow', type: 'button', 'aria-pressed': String(!!val), onclick: () => { n === 'A' ? A ^= 1 : B ^= 1; draw(); } }, `${n} = ${val}`, h('small', {}, 'タップで切替'))));
    tb.replaceChildren(...[[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => h('tr', { class: a === A && b === B ? 'on' : '' }, h('td', { class: 'n' }, a), h('td', { class: 'n' }, b), ...G.map(([, f]) => h('td', { class: 'n' }, f(a, b))))));
  };
  box.append(tog, h('p', { class: 'small muted' }, '真理値表（現在の入力の行に蛍光ペン）'), h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { class: 'n' }, 'A'), h('th', { class: 'n' }, 'B'), ...G.map(([n]) => h('th', { class: 'n' }, n)))), tb))); draw();
}
// ---- スタックとキュー ----
function stackq(box) {
  const s = [], q = []; let n = 1; const log = h('div', { class: 'note' }), view = h('div', { class: 'grid2' });
  const cell = v => h('span', { class: 'badge', style: 'font-size:1rem;padding:4px 12px' }, v);
  const draw = () => view.replaceChildren(
    h('div', {}, h('h3', {}, 'スタック（上から取り出す）'), h('div', { style: 'display:flex;flex-direction:column-reverse;gap:4px;min-height:120px;align-items:flex-start' }, s.map(cell))),
    h('div', {}, h('h3', {}, 'キュー（左から取り出す）'), h('div', { class: 'row', style: 'gap:4px;min-height:120px;align-items:flex-start' }, q.map(cell))));
  box.append(view, h('div', { class: 'ctrl' },
    h('button', { type: 'button', onclick: () => { if (s.length < 6) { s.push(n); q.push(n); log.textContent = `${n} を両方に入れた（push / enqueue）`; n++; draw(); } } }, `${'値'}を入れる`),
    h('button', { type: 'button', onclick: () => { if (!s.length) return log.textContent = '空です'; log.textContent = `取り出し：スタックからは ${s.pop()}（最後に入れた値）、キューからは ${q.shift()}（最初に入れた値）`; draw(); } }, '1つ取り出す')), log);
  log.textContent = '値を3つ入れてから取り出してみましょう。'; draw();
}
// ---- TCP 3ウェイハンドシェイク ----
function handshake(box) {
  const S = [
    { y: 0, note: '接続前。クライアントがサーバーの 443 番ポートへ接続しようとしている。', cs: 'CLOSED', ss: 'LISTEN' },
    { y: 1, dir: 1, seg: 'SYN', d: 'seq=100', note: '① クライアント→サーバー：SYN（接続要求）。「これから送ります。私の開始番号は 100」', cs: 'SYN送信済み', ss: 'LISTEN' },
    { y: 2, dir: -1, seg: 'SYN+ACK', d: 'seq=300, ack=101', note: '② サーバー→クライアント：SYN+ACK。「受け取りました(ack=101)。こちらの開始番号は 300」', cs: 'SYN送信済み', ss: 'SYN受信済み' },
    { y: 3, dir: 1, seg: 'ACK', d: 'ack=301', note: '③ クライアント→サーバー：ACK。「受け取りました(ack=301)」', cs: '確立', ss: 'SYN受信済み' },
    { y: 3, note: '双方向の確認が完了し、コネクションが確立した。以降データを送受信できる。', cs: '確立', ss: '確立' }
  ];
  const fig = h('div'), note = h('div', { class: 'note', 'aria-live': 'polite' }); box.append(fig, note);
  stepper(box, (s, i) => {
    let g = `<rect x="14" y="8" width="92" height="30" rx="6" fill="none" stroke="var(--ink)"/><text x="60" y="27" text-anchor="middle" style="font-size:12px;fill:var(--ink)">クライアント</text><rect x="214" y="8" width="92" height="30" rx="6" fill="none" stroke="var(--ink)"/><text x="260" y="27" text-anchor="middle" style="font-size:12px;fill:var(--ink)">サーバー</text><line x1="60" y1="38" x2="60" y2="200" class="ax"/><line x1="260" y1="38" x2="260" y2="200" class="ax"/>`;
    S.slice(1, i + 1).filter(t => t.seg).forEach((t, k) => { const y1 = 60 + (t.y - 1) * 44, y2 = y1 + 26, x1 = t.dir > 0 ? 60 : 260, x2 = t.dir > 0 ? 260 : 60, cur = t === s; const col = cur ? 'var(--red)' : 'var(--sub)';
      g += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${cur ? 2.5 : 1.5}"/><polygon points="${x2},${y2} ${x2 - t.dir * 9},${y2 - 6} ${x2 - t.dir * 7},${y2 + 3}" fill="${col}"/><text x="160" y="${y1 + 6}" text-anchor="middle" style="font-size:12px;font-weight:700;fill:${col}">${t.seg}</text><text x="160" y="${y1 + 30}" text-anchor="middle">${t.d}</text>`; });
    g += `<text x="60" y="216" text-anchor="middle">状態: ${s.cs}</text><text x="260" y="216" text-anchor="middle">状態: ${s.ss}</text>`;
    fig.innerHTML = `<svg class="chart" viewBox="0 0 320 224" role="img" aria-label="3ウェイハンドシェイクのシーケンス図">${g}</svg>`; note.textContent = s.note;
  }).set(S);
}
// ---- 公開鍵暗号と署名 ----
function pki(box) {
  const M = {
    enc: [['A さんは B さんの「公開鍵」を入手する（誰でも入手できる）', 'B公開鍵', 1], ['A さんは B さんの公開鍵で平文を暗号化する', '暗号文', 1], ['暗号文を送る。途中で盗聴されても読めない', '暗号文', 2], ['B さんは自分だけが持つ「秘密鍵」で復号する', 'B秘密鍵', 3]],
    sign: [['A さんは文書のハッシュ値を計算する', 'ハッシュ', 1], ['ハッシュ値を A さんの「秘密鍵」で変換し、署名を作る', 'A秘密鍵', 1], ['文書と署名を送る（文書自体は暗号化されていない）', '文書+署名', 2], ['B さんは A さんの「公開鍵」で署名を検証し、文書のハッシュ値と比べる。一致すれば「A さん本人が作成」「改ざんなし」', 'A公開鍵', 3]]
  };
  let mode = 'enc'; const fig = h('div'), note = h('div', { class: 'note', 'aria-live': 'polite' });
  const sel = h('select', { 'aria-label': '表示する仕組み', onchange: e => { mode = e.target.value; st.set(M[mode]); } }, h('option', { value: 'enc' }, '暗号化（秘密に送る）'), h('option', { value: 'sign' }, 'デジタル署名（本人確認・改ざん検知）'));
  box.append(sel, fig, note);
  const st = stepper(box, ([text, tag, at], i) => {
    const x = [0, 60, 160, 260][at];
    fig.innerHTML = `<svg class="chart" viewBox="0 0 320 120" role="img" aria-label="${mode === 'enc' ? '公開鍵暗号' : 'デジタル署名'}の流れ"><circle cx="60" cy="40" r="22" fill="none" stroke="var(--ink)"/><text x="60" y="44" text-anchor="middle" style="font-size:13px;fill:var(--ink)">A</text><text x="60" y="78" text-anchor="middle">送信者</text><circle cx="260" cy="40" r="22" fill="none" stroke="var(--ink)"/><text x="260" y="44" text-anchor="middle" style="font-size:13px;fill:var(--ink)">B</text><text x="260" y="78" text-anchor="middle">受信者</text><line x1="84" y1="40" x2="236" y2="40" class="ax" stroke-dasharray="4 4"/><text x="160" y="30" text-anchor="middle">ネットワーク（盗聴の可能性）</text><rect x="${x - 38}" y="90" width="76" height="22" rx="4" fill="var(--red)"/><text x="${x}" y="105" text-anchor="middle" style="fill:#fff;font-weight:700;font-size:11px">${tag}</text></svg>`;
    note.textContent = `${'①②③④'[i]} ${text}`;
  }); st.set(M[mode]);
}
// ---- サブネット（2台のPCが同じネットワークか／Ping） ----
export const ipToInt = s => { const p = s.trim().split('.').map(Number); if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null; return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0; };
export const intToIp = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
export function subnetInfo(ip, prefix) {
  const n = ipToInt(ip); if (n == null) return null;
  const mask = prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0, net = (n & mask) >>> 0, bc = (net | ~mask) >>> 0;
  return { mask: intToIp(mask), net: intToIp(net), bc: intToIp(bc), hosts: prefix >= 31 ? 0 : 2 ** (32 - prefix) - 2, first: intToIp(net + 1), last: intToIp(bc - 1), isNet: n === net, isBc: n === bc, n, netN: net };
}
function subnet(box) {
  const a = h('input', { value: '192.168.10.130', inputmode: 'decimal', 'aria-label': 'PC-A の IP アドレス' }), b = h('input', { value: '192.168.10.200', inputmode: 'decimal', 'aria-label': 'PC-B の IP アドレス' });
  const pf = h('select', { 'aria-label': 'サブネットマスク（プレフィックス長）' }, [24, 25, 26, 27, 28, 29, 30].map(p => h('option', { value: p, selected: p === 26 }, `/${p}（${subnetInfo('0.0.0.0', p).mask}）`)));
  const out = h('div');
  const bin = (n, p) => { const s = n.toString(2).padStart(32, '0'); return `<b>${s.slice(0, p).replace(/(.{8})/g, '$1 ')}</b><span class="muted">${s.slice(p).replace(/(.{8})/g, '$1 ')}</span>`; };
  const draw = () => {
    const p = +pf.value, A = subnetInfo(a.value, p), B = subnetInfo(b.value, p);
    if (!A || !B) return out.replaceChildren(h('p', { class: 'warn' }, 'IP アドレスは 0〜255 の数値4つを「.」で区切って入力してください。'));
    const same = A.netN === B.netN, bad = [A, B].find(x => x.isNet || x.isBc);
    out.replaceChildren(
      h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'PC-A'), h('th', {}, 'PC-B'))), h('tbody', {},
        h('tr', {}, h('th', {}, 'ネットワークアドレス'), h('td', {}, A.net), h('td', {}, B.net)), h('tr', {}, h('th', {}, 'ホストの範囲'), h('td', {}, `${A.first}〜${A.last}`), h('td', {}, `${B.first}〜${B.last}`)),
        h('tr', {}, h('th', {}, 'ブロードキャスト'), h('td', {}, A.bc), h('td', {}, B.bc))))),
      h('p', { class: 'small', style: 'font-family:ui-monospace,monospace;overflow-x:auto;white-space:nowrap', html: `PC-A: ${bin(A.n, p)}<br>PC-B: ${bin(B.n, p)}` }), h('p', { class: 'small muted' }, `太字が先頭 ${p} ビット（ネットワーク部）。ホスト数は最大 ${A.hosts} 台。`),
      h('div', { class: 'verdict ' + (same && !bad ? 'ok' : 'ng') }, bad ? '✕ ネットワークアドレス／ブロードキャストアドレスはホストに設定できません' : same ? '✓ Ping 成功：同じネットワークなので、スイッチ経由で直接通信できます' : '✕ Ping 失敗：ネットワークが異なります。通信にはルータ（デフォルトゲートウェイ）が必要です'));
  };
  box.append(h('div', { class: 'grid2' }, h('div', {}, h('label', {}, 'PC-A'), a), h('div', {}, h('label', {}, 'PC-B'), b)), h('label', {}, 'サブネットマスク（共通）'), pf, out);
  a.oninput = b.oninput = pf.onchange = draw; draw();
}
// ---- 稼働率 ----
function avail(box) {
  let a = 0.9, b = 0.9, par = false; const out = h('div');
  const sl = (label, get, set) => { const v = h('b', { class: 'num' }, get().toFixed(2)); return h('div', {}, h('label', {}, label, ' ', v), h('input', { type: 'range', min: 0.5, max: 0.99, step: 0.01, value: get(), 'aria-label': label, oninput: e => { set(+e.target.value); v.textContent = get().toFixed(2); draw(); } })); };
  const draw = () => {
    const r = par ? 1 - (1 - a) * (1 - b) : a * b;
    const fig = par ? `<line x1="20" y1="50" x2="70" y2="50" class="ax"/><line x1="70" y1="22" x2="70" y2="78" class="ax"/><line x1="250" y1="22" x2="250" y2="78" class="ax"/><line x1="250" y1="50" x2="300" y2="50" class="ax"/><line x1="70" y1="22" x2="120" y2="22" class="ax"/><line x1="200" y1="22" x2="250" y2="22" class="ax"/><line x1="70" y1="78" x2="120" y2="78" class="ax"/><line x1="200" y1="78" x2="250" y2="78" class="ax"/><rect x="120" y="8" width="80" height="28" rx="4" fill="none" stroke="var(--ink)"/><text x="160" y="27" text-anchor="middle">装置1 ${a.toFixed(2)}</text><rect x="120" y="64" width="80" height="28" rx="4" fill="none" stroke="var(--ink)"/><text x="160" y="83" text-anchor="middle">装置2 ${b.toFixed(2)}</text>`
      : `<line x1="20" y1="50" x2="300" y2="50" class="ax"/><rect x="60" y="36" width="80" height="28" rx="4" fill="var(--card)" stroke="var(--ink)"/><text x="100" y="55" text-anchor="middle">装置1 ${a.toFixed(2)}</text><rect x="180" y="36" width="80" height="28" rx="4" fill="var(--card)" stroke="var(--ink)"/><text x="220" y="55" text-anchor="middle">装置2 ${b.toFixed(2)}</text>`;
    out.replaceChildren(h('div', { html: `<svg class="chart" viewBox="0 0 320 100" role="img" aria-label="${par ? '並列' : '直列'}接続の構成図">${fig}</svg>` }),
      h('p', {}, par ? `1 − (1 − ${a.toFixed(2)}) × (1 − ${b.toFixed(2)}) = ` : `${a.toFixed(2)} × ${b.toFixed(2)} = `, h('b', { class: 'num hl' }, r.toFixed(4))),
      h('p', { class: 'small muted' }, `年間（8,760時間）の停止時間の目安：約 ${Math.round((1 - r) * 8760)} 時間`));
  };
  box.append(h('select', { 'aria-label': '接続方法', onchange: e => { par = e.target.value === 'p'; draw(); } }, h('option', { value: 's' }, '直列（両方必要）'), h('option', { value: 'p' }, '並列（どちらか動けばよい）')), sl('装置1の稼働率', () => a, v => a = v), sl('装置2の稼働率', () => b, v => b = v), out); draw();
}
// ---- 損益分岐点 ----
function bep(box) {
  let fixed = 300, vr = 0.4; const out = h('div');
  const sl = (label, min, max, step, get, set, f) => { const v = h('b', { class: 'num' }, f(get())); return h('div', {}, h('label', {}, label, ' ', v), h('input', { type: 'range', min, max, step, value: get(), 'aria-label': label, oninput: e => { set(+e.target.value); v.textContent = f(get()); draw(); } })); };
  const draw = () => {
    const be = fixed / (1 - vr), max = 1500, X = s => 34 + s / max * 276, Y = c => 150 - c / max * 135, inRange = be <= max;
    out.replaceChildren(h('div', { html: `<svg class="chart" viewBox="0 0 320 172" role="img" aria-label="損益分岐点グラフ。固定費${fixed}万円、変動費率${vr}、損益分岐点売上高${Math.round(be)}万円">
      <line class="ax" x1="34" y1="150" x2="310" y2="150"/><line class="ax" x1="34" y1="15" x2="34" y2="150"/><text x="310" y="166" text-anchor="end">売上高（万円）</text><text x="36" y="12">金額</text>
      ${[500, 1000, 1500].map(t => `<text x="${X(t)}" y="162" text-anchor="middle">${t}</text><text x="30" y="${Y(t) + 3}" text-anchor="end">${t}</text>`).join('')}
      <line x1="${X(0)}" y1="${Y(0)}" x2="${X(max)}" y2="${Y(max)}" stroke="var(--blue)" stroke-width="2"/><text x="${X(max) - 4}" y="${Y(max) + 14}" text-anchor="end" style="fill:var(--blue)">売上高</text>
      <line x1="${X(0)}" y1="${Y(fixed)}" x2="${X(max)}" y2="${Y(fixed + vr * max)}" stroke="var(--red)" stroke-width="2"/><text x="${X(max) - 4}" y="${Y(fixed + vr * max) + 14}" text-anchor="end" style="fill:var(--red)">総費用</text>
      <line x1="${X(0)}" y1="${Y(fixed)}" x2="${X(max)}" y2="${Y(fixed)}" class="ax" stroke-dasharray="4 3"/><text x="${X(max)}" y="${Y(fixed) - 3}" text-anchor="end">固定費</text>
      ${inRange ? `<circle cx="${X(be)}" cy="${Y(be)}" r="5" fill="var(--ink)"/><line x1="${X(be)}" y1="${Y(be)}" x2="${X(be)}" y2="150" stroke="var(--ink)" stroke-dasharray="3 3"/>` : ''}</svg>` }),
      h('p', {}, `損益分岐点売上高 = ${fixed} ÷ (1 − ${vr.toFixed(2)}) = `, h('b', { class: 'num hl' }, `${Math.round(be).toLocaleString()} 万円`), inRange ? '' : '（グラフの範囲外）'),
      h('p', { class: 'small muted' }, '交点より右は 売上高 > 総費用（黒字）、左は赤字。'));
  };
  box.append(sl('固定費（万円）', 100, 600, 10, () => fixed, v => fixed = v, v => v), sl('変動費率', 0.1, 0.8, 0.05, () => vr, v => vr = v, v => v.toFixed(2)), out); draw();
}
// ---- 擬似言語トレーサ ----
const SAMPLE = '○整数型: total(整数型: n)\n  整数型: i, s ← 0\n  for (i を 1 から n まで 1 ずつ増やす)\n    s ← s + i\n  endfor\n  return s';
function pseudo(box, p = {}) {
  const src = h('textarea', { rows: 9, spellcheck: 'false', 'aria-label': '擬似言語プログラム', style: 'font-family:ui-monospace,monospace;font-size:.82rem' }), call = h('input', { value: p.call || 'total(5)', 'aria-label': '呼び出す関数と引数（例: total(5)）。空欄ならトップレベルの文を実行' });
  src.value = p.code || SAMPLE;
  const view = h('div', { class: 'codeview' }), vars = h('div', { class: 'tscroll' }), note = h('div', { class: 'note', 'aria-live': 'polite' }), err = h('div');
  const st = stepper(box, s => {
    view.querySelectorAll('div').forEach((d, k) => d.classList.toggle('on', k + 1 === s.line));
    view.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    vars.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '変数'), h('th', {}, '値'))), h('tbody', {}, Object.entries(s.vars).map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', { class: 'n' }, fmt(v)))))));
    note.textContent = `${s.line}行目：${s.note}（${s.fn}${s.depth > 2 ? `・呼出しの深さ ${s.depth - 1}` : ''}）` + (s.out.length ? ` ／ 出力: ${s.out.join(', ')}` : '');
  });
  const exec = () => {
    err.replaceChildren(); view.replaceChildren(...src.value.split('\n').map((l, k) => h('div', {}, h('i', {}, k + 1), l)));
    let r; const m = call.value.trim().match(/^(\w+)\s*\((.*)\)$/);
    try { const args = m && m[2].trim() ? run(`__r ← {${m[2]}}`).steps.at(-1).vars.__r : []; r = run(src.value, m ? { entry: m[1], args } : {}); } catch (e) { r = { steps: [], error: e.message }; }
    if (r.error) err.replaceChildren(h('p', { class: 'warn' }, 'エラー：' + r.error));
    else err.replaceChildren(h('p', {}, '実行結果：', h('b', { class: 'hl num' }, r.result !== undefined ? `戻り値 ${fmt(r.result)}` : `出力 ${r.out.join(', ') || 'なし'}`), `（${r.steps.length} ステップ）`));
    if (r.steps.length) st.set(r.steps);
  };
  box.insertBefore(h('div', {}, h('details', {}, h('summary', { class: 'small' }, 'プログラムを編集する'), src, h('p', { class: 'small muted' }, '対応構文：代入(←)、if/elseif/else、while、do〜while、for、配列（要素番号は1から）、関数・再帰。ブラウザ内の専用インタプリタで安全に実行します。')), h('label', {}, '呼出し'), h('div', { class: 'row' }, h('div', { class: 'grow' }, call), h('button', { type: 'button', class: 'primary', onclick: exec }, '実行')), err, view, vars, note), box.firstChild);
  exec();
}
// ---- SQL 実習（sql.js / SQLite をブラウザ内で実行） ----
let sqlReady;
const loadSql = () => sqlReady ??= new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/sql-wasm.js'; s.onload = () => window.initSqlJs({ locateFile: f => 'vendor/' + f }).then(res, rej); s.onerror = () => rej(new Error('SQLエンジンを読み込めませんでした')); document.head.append(s); });
const SEED = `CREATE TABLE 部署(部署ID INTEGER PRIMARY KEY, 部署名 TEXT NOT NULL);
CREATE TABLE 社員(社員ID INTEGER PRIMARY KEY, 氏名 TEXT NOT NULL, 部署ID INTEGER REFERENCES 部署(部署ID), 給与 INTEGER);
INSERT INTO 部署 VALUES (1,'営業'),(2,'開発'),(3,'総務');
INSERT INTO 社員 VALUES (101,'佐藤',1,320000),(102,'鈴木',2,410000),(103,'高橋',2,380000),(104,'田中',1,290000),(105,'伊藤',3,300000),(106,'渡辺',2,450000),(107,'山本',NULL,270000);`;
const PRESETS = [['全件', 'SELECT * FROM 社員;'], ['条件', 'SELECT 氏名, 給与 FROM 社員 WHERE 給与 >= 350000 ORDER BY 給与 DESC;'], ['集計', 'SELECT 部署ID, COUNT(*) AS 人数, AVG(給与) AS 平均給与 FROM 社員 GROUP BY 部署ID;'], ['内部結合', 'SELECT 社員.氏名, 部署.部署名 FROM 社員 JOIN 部署 ON 社員.部署ID = 部署.部署ID;'], ['外部結合', 'SELECT 社員.氏名, 部署.部署名 FROM 社員 LEFT JOIN 部署 ON 社員.部署ID = 部署.部署ID;']];
function sql(box) {
  const ta = h('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'SQL 文', style: 'font-family:ui-monospace,monospace;font-size:.85rem' }), out = h('div', { 'aria-live': 'polite' }); ta.value = PRESETS[0][1];
  let dbi;
  const table = r => h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, r.columns.map(c => h('th', {}, c)))), h('tbody', {}, r.values.map(row => h('tr', {}, row.map(v => h('td', { class: typeof v === 'number' ? 'n' : '' }, v === null ? 'NULL' : String(v))))))));
  const exec = async () => {
    out.replaceChildren(h('p', { class: 'muted small' }, '実行中…'));
    try { const SQL = await loadSql(); if (!dbi) { dbi = new SQL.Database(); dbi.run(SEED); }
      const res = dbi.exec(ta.value); out.replaceChildren(...(res.length ? res.map(r => h('div', {}, table(r), h('p', { class: 'small muted' }, `${r.values.length} 行`))) : [h('p', { class: 'small' }, '実行しました（結果の行はありません）。')]));
    } catch (e) { out.replaceChildren(h('p', { class: 'warn' }, 'エラー：' + e.message)); }
  };
  box.append(h('p', { class: 'small muted' }, '表：社員(社員ID, 氏名, 部署ID, 給与)、部署(部署ID, 部署名)。データはこの画面内だけの仮のもので、「初期化」で元に戻せます。'),
    h('div', { class: 'chips' }, PRESETS.map(([n, q]) => h('button', { class: 'chip sm', type: 'button', onclick: () => { ta.value = q; exec(); } }, n))), ta,
    h('div', { class: 'ctrl' }, h('button', { class: 'primary', type: 'button', onclick: exec }, '実行'), h('button', { type: 'button', onclick: () => { dbi?.close(); dbi = null; exec(); } }, '初期化')), out);
  exec();
}

export const VIZ = { sort, search, radix, logic, stackq, handshake, pki, subnet, avail, bep, pseudo, sql };
export const VIZ_INFO = [
  ['sort', '整列アルゴリズム', 'バブル・選択・挿入ソートの動きをステップ実行'], ['search', '探索アルゴリズム', '線形探索と二分探索の比較'], ['pseudo', '擬似言語トレーサ', '1行ずつ実行して変数の変化を追う'],
  ['sql', 'SQL 実習', 'サンプルデータベースに SQL を実行'], ['subnet', 'サブネットと Ping', 'IP 設定を変えて通信可否を確認'], ['logic', '論理回路', '入力を切り替えて出力と真理値表を確認'],
  ['radix', '2進数・16進数', 'ビットを切り替えて基数変換'], ['handshake', 'TCP 3ウェイハンドシェイク', 'コネクション確立の流れ'], ['pki', '公開鍵暗号と署名', 'どの鍵をどちらが使うか'],
  ['stackq', 'スタックとキュー', '取り出し順の違い'], ['avail', '稼働率', '直列・並列の稼働率計算'], ['bep', '損益分岐点', '固定費・変動費率と交点']
];
export function mountViz(name, params) { const box = h('div', { class: 'viz' }); try { VIZ[name](box, params); } catch (e) { box.append(h('p', { class: 'warn' }, '図解を表示できませんでした：' + e.message)); } return box; }
