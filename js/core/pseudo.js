// IPA擬似言語（科目B）のサブセット・インタプリタ。ブラウザ内で完結し、evalや外部実行は使わない。
// 対応: 変数宣言/代入(←)、if/elseif/else/endif、while/endwhile、do〜while、for(増やす/減らす)/endfor、
//       配列(要素番号は1から)、関数(○)と再帰、return、「を出力する」、「の要素数」、「の商」、mod、and/or/not
// 未対応: 構造体・クラス、二次元配列、未定義値、文字列操作の組込み手続
const MAX_STEPS = 5000;
const norm = s => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  .replace(/＋/g, '+').replace(/[−－]/g, '-').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/，/g, ',').replace(/　/g, ' ');

function tokenize(src) {
  const re = /\s*(\d+\.\d+|\d+|"[^"]*"|の要素数|の商|[A-Za-z_][A-Za-z0-9_]*|≦|≧|≠|<=|>=|!=|[+\-×*÷/=＝<>＜＞(){}\[\],]|[^\s])/gy;
  const out = []; let m; re.lastIndex = 0;
  while ((m = re.exec(src)) && m[1] !== undefined) { out.push(m[1]); if (re.lastIndex >= src.length) break; }
  return out;
}
const BIN = { or: 1, and: 2, '=': 3, '＝': 3, '≠': 3, '!=': 3, '<': 4, '＜': 4, '>': 4, '＞': 4, '≦': 4, '<=': 4, '≧': 4, '>=': 4, '+': 5, '-': 5, '×': 6, '*': 6, '÷': 6, '/': 6, mod: 6 };
function parseExpr(tokens) {
  let i = 0; const peek = () => tokens[i], next = () => tokens[i++];
  const expect = t => { if (next() !== t) throw new Error(`「${t}」が必要です`); };
  function primary() {
    const t = next();
    if (t === undefined) throw new Error('式が途中で終わっています');
    let node;
    if (/^\d/.test(t)) node = { k: 'num', v: Number(t) };
    else if (t[0] === '"') node = { k: 'str', v: t.slice(1, -1) };
    else if (t === 'true' || t === 'false') node = { k: 'num', v: t === 'true' };
    else if (t === '(') { node = expr(0); expect(')'); }
    else if (t === '{') { const items = []; if (peek() !== '}') do items.push(expr(0)); while (peek() === ',' && next()); expect('}'); node = { k: 'arr', items }; }
    else if (t === '-') return { k: 'neg', a: unary() };
    else if (/^[A-Za-z_]/.test(t)) {
      if (peek() === '(') { next(); const args = []; if (peek() !== ')') do args.push(expr(0)); while (peek() === ',' && next()); expect(')'); node = { k: 'call', name: t, args }; }
      else node = { k: 'var', name: t };
    } else throw new Error(`解釈できない記号: ${t}`);
    for (;;) {
      if (peek() === '[') { next(); const idx = expr(0); expect(']'); node = { k: 'idx', a: node, i: idx }; }
      else if (peek() === 'の要素数') { next(); node = { k: 'len', a: node }; }
      else break;
    }
    return node;
  }
  function unary() { if (peek() === 'not') { next(); return { k: 'not', a: unary() }; } return primary(); }
  function expr(min) {
    let l = unary();
    for (;;) {
      const op = peek(), p = BIN[op];
      if (!p || p < min) break;
      next(); let r = expr(p + 1);
      if ((op === '÷' || op === '/') && peek() === 'の商') { next(); l = { k: 'bin', op: 'div', l, r }; } else l = { k: 'bin', op, l, r };
    }
    return l;
  }
  const e = expr(0);
  if (i < tokens.length) throw new Error(`余分な記述: ${tokens.slice(i).join(' ')}`);
  return e;
}
const E = s => parseExpr(tokenize(s));

/** ソースを行単位で構文木にする */
export function parse(source) {
  const lines = norm(source).split('\n').map((raw, n) => ({ n: n + 1, t: raw.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '').trim() })).filter(l => l.t);
  let p = 0; const funcs = {};
  const err = (l, m) => { throw new Error(`${l.n}行目: ${m}`); };
  function block(enders) {
    const body = [];
    while (p < lines.length) {
      const l = lines[p], t = l.t;
      if (enders.some(e => t === e || t.startsWith(e + ' ') || t.startsWith(e + '('))) return body;
      if (t.startsWith('○')) return body;
      p++;
      try {
        let m;
        if ((m = t.match(/^if\s*\((.*)\)$/))) {
          const node = { k: 'if', n: l.n, arms: [{ c: E(m[1]), n: l.n, body: block(['elseif', 'else', 'endif']) }], els: null };
          for (;;) {
            const h = lines[p]; if (!h) err(l, 'endif がありません');
            p++;
            if ((m = h.t.match(/^elseif\s*\((.*)\)$/))) node.arms.push({ c: E(m[1]), n: h.n, body: block(['elseif', 'else', 'endif']) });
            else if (h.t === 'else') node.els = block(['endif']);
            else if (h.t === 'endif') break; else err(h, 'endif がありません');
          }
          body.push(node);
        } else if ((m = t.match(/^while\s*\((.*)\)$/))) { const b = block(['endwhile']); if (!lines[p]) err(l, 'endwhile がありません'); p++; body.push({ k: 'while', n: l.n, c: E(m[1]), body: b }); }
        else if (t === 'do') { const b = block(['while']); const h = lines[p++]; const mm = h && h.t.match(/^while\s*\((.*)\)$/); if (!mm) err(l, 'do に対応する while がありません'); body.push({ k: 'dowhile', n: h.n, c: E(mm[1]), body: b }); }
        else if ((m = t.match(/^for\s*\(\s*(\w+)\s*を\s*(.+?)\s*から\s*(.+?)\s*まで\s*(.+?)\s*ずつ(増やす|減らす)\s*\)$/))) {
          const b = block(['endfor']); if (!lines[p]) err(l, 'endfor がありません'); p++;
          body.push({ k: 'for', n: l.n, v: m[1], from: E(m[2]), to: E(m[3]), step: E(m[4]), dir: m[5] === '増やす' ? 1 : -1, body: b });
        }
        else if ((m = t.match(/^return(?:\s+(.*))?$/))) body.push({ k: 'ret', n: l.n, e: m[1] ? E(m[1]) : null });
        else if ((m = t.match(/^(.*?)\s*を出力する$/))) body.push({ k: 'out', n: l.n, e: E(m[1]) });
        else if ((m = t.match(/^[^:←(]*型[^:←]*[:：]\s*(.*)$/))) { // 宣言（初期化付き可）: 整数型: i, s ← 0
          const parts = splitTop(m[1]);
          body.push({ k: 'decl', n: l.n, vars: parts.map(s => { const q = s.split('←'); return { name: q[0].trim(), e: q[1] ? E(q.slice(1).join('←')) : null }; }) });
        }
        else if ((m = t.match(/^(.+?)\s*←\s*(.*)$/))) body.push({ k: 'set', n: l.n, target: E(m[1]), e: E(m[2]) });
        else body.push({ k: 'expr', n: l.n, e: E(t) });
      } catch (e) { if (/^\d+行目/.test(e.message)) throw e; err(l, e.message); }
    }
    return body;
  }
  function splitTop(s) { const out = []; let d = 0, cur = ''; for (const c of s) { if ('{(['.includes(c)) d++; if ('})]'.includes(c)) d--; if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }
  const main = [];
  while (p < lines.length) {
    const l = lines[p];
    if (l.t.startsWith('○')) {
      const m = l.t.match(/^○\s*(?:[^:：]*[:：]\s*)?(\w+)\s*\((.*)\)$/); if (!m) err(l, '関数の宣言を解釈できません');
      p++;
      const params = m[2].trim() ? m[2].split(',').map(s => s.split(/[:：]/).pop().trim()) : [];
      funcs[m[1]] = { name: m[1], params, n: l.n, body: block([]) };
    } else main.push(...block([]));
  }
  return { funcs, main };
}

class Ret { constructor(v) { this.v = v; } }
/** 実行して各ステップのスナップショットを返す。entry: 呼び出す関数名（省略時はトップレベル文） */
export function run(source, { entry, args = [] } = {}) {
  const prog = parse(source);
  const steps = [], out = []; let count = 0; const stack = [];
  const clone = v => Array.isArray(v) ? v.slice() : v;
  const snap = (n, note) => {
    if (++count > MAX_STEPS) throw new Error(`実行が${MAX_STEPS}ステップを超えました（無限ループの可能性）`);
    const f = stack[stack.length - 1];
    steps.push({ line: n, note, depth: stack.length, fn: f.name, vars: Object.fromEntries(Object.entries(f.vars).map(([k, v]) => [k, clone(v)])), out: out.slice() });
  };
  const vars = () => stack[stack.length - 1].vars;
  function ev(e) {
    switch (e.k) {
      case 'num': case 'str': return e.v;
      case 'arr': return e.items.map(ev);
      case 'var': if (!(e.name in vars())) throw new Error(`変数 ${e.name} は未定義です`); return vars()[e.name];
      case 'neg': return -ev(e.a);
      case 'not': return !ev(e.a);
      case 'len': return ev(e.a).length;
      case 'idx': { const a = ev(e.a), i = ev(e.i); if (!Array.isArray(a)) throw new Error('配列ではありません'); if (i < 1 || i > a.length) throw new Error(`要素番号 ${i} は範囲外です（1〜${a.length}）`); return a[i - 1]; }
      case 'call': return call(e.name, e.args.map(ev));
      case 'bin': {
        if (e.op === 'and') return ev(e.l) && ev(e.r);
        if (e.op === 'or') return ev(e.l) || ev(e.r);
        const l = ev(e.l), r = ev(e.r);
        switch (e.op) {
          case '+': return l + r; case '-': return l - r; case '×': case '*': return l * r;
          case '÷': case '/': if (r === 0) throw new Error('0で割ることはできません'); return l / r;
          case 'div': if (r === 0) throw new Error('0で割ることはできません'); return Math.trunc(l / r);
          case 'mod': if (r === 0) throw new Error('0で割ることはできません'); return l % r;
          case '=': case '＝': return l === r; case '≠': case '!=': return l !== r;
          case '<': case '＜': return l < r; case '>': case '＞': return l > r;
          case '≦': case '<=': return l <= r; case '≧': case '>=': return l >= r;
        }
      }
    }
    throw new Error('評価できない式です');
  }
  function assign(target, v) {
    if (target.k === 'var') vars()[target.name] = clone(v);
    else if (target.k === 'idx') { const a = ev(target.a), i = ev(target.i); if (i < 1 || i > a.length) throw new Error(`要素番号 ${i} は範囲外です（1〜${a.length}）`); a[i - 1] = v; }
    else throw new Error('代入先が不正です');
  }
  function exec(body) {
    for (const s of body) {
      switch (s.k) {
        case 'decl': for (const v of s.vars) vars()[v.name] = v.e ? clone(ev(v.e)) : (v.name in vars() ? vars()[v.name] : undefined); snap(s.n, '宣言'); break;
        case 'set': assign(s.target, ev(s.e)); snap(s.n, '代入'); break;
        case 'out': out.push(fmt(ev(s.e))); snap(s.n, '出力'); break;
        case 'expr': ev(s.e); snap(s.n, '呼出し'); break;
        case 'ret': { const v = s.e ? ev(s.e) : undefined; snap(s.n, `return ${fmt(v)}`); throw new Ret(v); }
        case 'if': {
          let done = false;
          for (const a of s.arms) { const c = ev(a.c); snap(a.n, `条件は${c ? '真' : '偽'}`); if (c) { exec(a.body); done = true; break; } }
          if (!done && s.els) exec(s.els); break;
        }
        case 'while': for (;;) { const c = ev(s.c); snap(s.n, `条件は${c ? '真→繰返し' : '偽→終了'}`); if (!c) break; exec(s.body); } break;
        case 'dowhile': for (;;) { exec(s.body); const c = ev(s.c); snap(s.n, `条件は${c ? '真→繰返し' : '偽→終了'}`); if (!c) break; } break;
        case 'for': {
          const to = () => ev(s.to), st = ev(s.step);
          vars()[s.v] = ev(s.from);
          for (;;) { const c = s.dir > 0 ? vars()[s.v] <= to() : vars()[s.v] >= to(); snap(s.n, `${s.v}=${vars()[s.v]} ${c ? '→繰返し' : '→終了'}`); if (!c) break; exec(s.body); vars()[s.v] += s.dir * st; }
          break;
        }
      }
    }
  }
  function call(name, argv) {
    const f = prog.funcs[name]; if (!f) throw new Error(`関数 ${name} は未定義です`);
    if (stack.length > 60) throw new Error('再帰が深すぎます');
    stack.push({ name, vars: Object.fromEntries(f.params.map((p, i) => [p, argv[i]])) }); // 配列は参照渡し
    snap(f.n, `${name}(${argv.map(fmt).join(', ')}) を開始`);
    let v;
    try { exec(f.body); } catch (e) { if (e instanceof Ret) v = e.v; else throw e; } finally { stack.pop(); }
    return v;
  }
  let result, error = null;
  try {
    stack.push({ name: '(main)', vars: {} });
    if (entry) result = call(entry, args); else { try { exec(prog.main); } catch (e) { if (e instanceof Ret) result = e.v; else throw e; } }
  } catch (e) { error = e.message; }
  return { steps, out, result, error };
}
export const fmt = v => Array.isArray(v) ? `{${v.map(fmt).join(', ')}}` : v === undefined ? '未定義' : v === true ? 'true' : v === false ? 'false' : String(v);
