// DOMヘルパーとアイコン
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', learn: 'M4 5h7a3 3 0 013 3v12a2 2 0 00-2-2H4zM20 5h-3a3 3 0 00-3 3', review: 'M4 12a8 8 0 0114-5l2-2v6h-6l2-2a5 5 0 10.9 6',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-9', me: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18',
  play: 'M7 5l12 7-12 7z', pause: 'M7 5v14M17 5v14', next: 'M6 5l9 7-9 7zM18 5v14', prev: 'M18 5l-9 7 9 7zM6 5v14', reset: 'M4 4v6h6M5 13a8 8 0 108-9 8 8 0 00-6 3', star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.3 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', flag: 'M5 21V4h11l-2 4 2 4H5', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', dot: 'M12 12m-4 0a4 4 0 108 0 4 4 0 10-8 0'
};
export const icon = (n, size = 20) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<path d="${P[n]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`; return s; };
let tt;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); }
export const chips = (opts, cur, onPick, { multi = false } = {}) => {
  const box = h('div', { class: 'chips', role: 'group' });
  const sel = new Set(multi ? cur : [cur]);
  for (const o of opts) {
    const v = o.v ?? o, b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(sel.has(v)), onclick: () => {
      if (multi) { sel.has(v) ? sel.delete(v) : sel.add(v); b.setAttribute('aria-pressed', String(sel.has(v))); onPick([...sel]); }
      else { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); onPick(v); }
    } }, o.label ?? o);
    box.append(b);
  }
  return box;
};
