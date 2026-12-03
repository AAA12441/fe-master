import test from 'node:test'; import assert from 'node:assert/strict';
import { QUESTIONS, questionById } from '../js/data/questions.js'; import { LESSONS, TERMS, SCENARIOS, lessonById } from '../js/data/lessons.js';
import { fieldById } from '../js/data/syllabus.js'; import { run, fmt } from '../js/core/pseudo.js';
const norm = s => String(s).replace(/−/g, '-');
test('問題データ: ID重複なし・4択・選択肢重複なし・解説あり・分野が有効', () => {
  const ids = new Set(), stems = new Set();
  for (const q of QUESTIONS) {
    assert.ok(!ids.has(q.id), 'ID重複 ' + q.id); ids.add(q.id); assert.ok(!stems.has(q.stem + (q.code || '')), '問題文重複 ' + q.id); stems.add(q.stem + (q.code || ''));
    assert.ok(fieldById[q.field], q.id); assert.equal(q.choices.length, 4, q.id); assert.equal(new Set(q.choices.map(c => c.t)).size, 4, q.id);
    assert.ok(q.choices.every(c => c.t && c.why) && q.explain, q.id); assert.equal(q.source, 'original'); assert.ok(q.level >= 1 && q.level <= 5);
    if (q.lesson) assert.ok(lessonById[q.lesson], q.id + ' の関連教材');
  }
});
test('教材データ: 参照する問題・前提教材が存在する', () => {
  for (const l of LESSONS) {
    assert.ok(fieldById[l.field]); l.prereq.forEach(p => assert.ok(lessonById[p], l.id));
    for (const s of l.steps) if (s.k === 'quiz') s.ids.forEach(id => assert.ok(questionById[id], `${l.id} → ${id}`));
    assert.ok(l.steps.some(s => s.k === 'viz') && l.steps.some(s => s.k === 'quiz') && l.steps[0].k === 'pre', l.id + ' は予備問題・図解・確認テストを持つ');
  }
  assert.equal(new Set(TERMS.map(t => t.id)).size, TERMS.length); TERMS.forEach(t => assert.ok(fieldById[t.field]));
  for (const s of SCENARIOS) s.steps.forEach(st => assert.equal(st.opts.filter(o => o[1]).length, 1, s.id));
});
test('科目B: 擬似言語の問題は実際に実行した結果と正解が一致する', () => {
  const bs = QUESTIONS.filter(q => q.check); assert.ok(bs.length >= 8);
  for (const q of bs) { const r = run(q.code, q.check); assert.equal(r.error, null, q.id + ': ' + r.error); assert.equal(fmt(r.result), norm(q.choices[0].t), q.id); assert.equal(q.verify, 'auto'); }
});
test('科目A: 計算問題の検算', () => {
  const bin = n => n.toString(2), ip = s => s.split('.').reduce((a, o) => a * 256 + +o, 0) >>> 0, toIp = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
  const sim = (ops, lifo) => { const st = [], out = []; for (const o of ops) o === 'x' ? out.push(lifo ? st.pop() : st.shift()) : st.push(o); return out.join(', '); };
  const bubblePass = a => { a = a.slice(); for (let j = 0; j < a.length - 1; j++) if (a[j] > a[j + 1]) [a[j], a[j + 1]] = [a[j + 1], a[j]]; return `[${a.join(', ')}]`; };
  const expect = {
    a001: bin(45), a002: String(parseInt('2F', 16)), a003: bin(256 - 5), a004: bin(0b1011 + 0b0110),
    a010: String(Math.floor(Math.log2(1000)) + 1), a011: sim([1, 2, 3, 'x', 4, 'x', 'x'], true), a012: sim([1, 2, 3, 'x', 4, 'x', 'x'], false), a015: bubblePass([5, 3, 8, 1]),
    a020: String(Math.round(10 * 0.9 + 100 * 0.1)), a021: String(2e9 / 4 / 1e6), a030: String(+(0.9 * 0.9).toFixed(4)), a031: String(+(1 - 0.1 * 0.1).toFixed(4)), a032: String(190 / 200),
    a060: toIp((ip('192.168.10.130') & ip('255.255.255.192')) >>> 0), a061: String(2 ** 6 - 2), a072: String(10 * 9 / 2), a090: String(3 + Math.max(4, 6) + 2),
    a120: String(Math.round(300 / (1 - 0.4))), a121: String(Math.round(300 / (1 - 600 / 1000)))
  };
  for (const [id, v] of Object.entries(expect)) assert.equal(questionById[id].choices[0].t, v, id);
  for (const [A, B] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.equal(!(A && B), !A || !B); // a006 ド・モルガン
  const autos = QUESTIONS.filter(q => q.verify === 'auto' && !q.check).map(q => q.id).sort();
  assert.deepEqual(autos, [...Object.keys(expect), 'a006'].sort(), "verify:'auto' の問題はすべてここで検算する");
});
test('擬似言語: 制御構文・配列・エラー検出', () => {
  const r = run('整数型の配列: a ← {3, 1, 2}\n整数型: i, s ← 0\nfor (i を aの要素数 から 1 まで 1 ずつ減らす)\n  s ← s × 10 + a[i]\nendfor\ns を出力する');
  assert.equal(r.error, null); assert.deepEqual(r.out, ['213']); assert.ok(r.steps.length > 5 && r.steps.at(-1).vars.s === 213);
  assert.match(run('整数型の配列: a ← {1}\na[2] ← 5').error, /範囲外/); assert.match(run('整数型: x ← 1\nwhile (x > 0)\n  x ← x + 1\nendwhile').error, /ステップ/);
  const d = run('整数型: n ← 0\ndo\n  n ← n + 1\nwhile (n < 3)\nif (n ＝ 3 and not (n ≠ 3))\n  "ok" を出力する\nelse\n  "ng" を出力する\nendif'); assert.deepEqual(d.out, ['ok']);
  assert.equal(run('7 ÷ 2 を出力する').out[0], '3.5'); assert.equal(run('7 ÷ 2 の商 を出力する').out[0], '3'); assert.equal(run('7 mod 2 を出力する').out[0], '1');
});
