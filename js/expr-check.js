/* Parser rumus jawaban mahasiswa + cek ekuivalensi dengan polinomial kunci. */
(function (G) {
  const SA = G.SA || (G.SA = {});
  const { Frac } = SA;

  function tokenize(s) {
    s = s.replace(/^\s*T\s*\(\s*n\s*\)\s*=/i, '')
      .replace(/[·×∙⋅]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
      .replace(/²/g, '^2').replace(/³/g, '^3').replace(/,/g, '.');
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9]/.test(c)) {
        let j = i; while (j < s.length && /[0-9]/.test(s[j])) j++;
        toks.push({ t: 'num', v: Number(s.slice(i, j)) }); i = j; continue;
      }
      if (c === 'n' || c === 'N') { toks.push({ t: 'n' }); i++; continue; }
      if ('+-*/^()[]'.includes(c)) { toks.push({ t: c === '[' ? '(' : c === ']' ? ')' : c }); i++; continue; }
      throw new Error(`Karakter '${c}' tidak dikenali (gunakan n, angka, + - * / ^ dan kurung)`);
    }
    // perkalian implisit: 2n, 2(…), n(…), )(, )n, n n
    const out = [];
    toks.forEach((tk, idx) => {
      const prev = out[out.length - 1];
      const endsOperand = prev && (prev.t === 'num' || prev.t === 'n' || prev.t === ')');
      const startsOperand = tk.t === 'n' || tk.t === '(' || (tk.t === 'num' && prev && prev.t !== 'num');
      if (endsOperand && startsOperand && !(prev.t === '^')) out.push({ t: '*' });
      out.push(tk);
    });
    return out;
  }

  function parseFormula(str) {
    const toks = tokenize(str);
    if (!toks.length) throw new Error('Rumus kosong');
    let p = 0;
    const peek = () => toks[p] || { t: 'eof' };
    function expr() {
      let l = term();
      while (peek().t === '+' || peek().t === '-') { const op = toks[p++].t; const r = term(); const L = l; l = op === '+' ? x => L(x).add(r(x)) : x => L(x).sub(r(x)); }
      return l;
    }
    function term() {
      let l = unary();
      while (peek().t === '*' || peek().t === '/') { const op = toks[p++].t; const r = unary(); const L = l; l = op === '*' ? x => L(x).mul(r(x)) : x => L(x).div(r(x)); }
      return l;
    }
    function unary() {
      if (peek().t === '-') { p++; const a = unary(); return x => a(x).neg(); }
      if (peek().t === '+') { p++; return unary(); }
      return power();
    }
    function power() {
      const base = primary();
      if (peek().t === '^') {
        p++;
        const e = peek();
        if (e.t !== 'num') throw new Error('Pangkat harus berupa angka bulat');
        p++;
        return x => { let r = new Frac(1); const b = base(x); for (let i = 0; i < e.v; i++) r = r.mul(b); return r; };
      }
      return base;
    }
    function primary() {
      const tk = toks[p++];
      if (!tk) throw new Error('Rumus tidak lengkap');
      if (tk.t === 'num') return () => new Frac(tk.v);
      if (tk.t === 'n') return x => new Frac(x);
      if (tk.t === '(') { const e = expr(); if ((toks[p++] || {}).t !== ')') throw new Error('Kurung tidak seimbang'); return e; }
      throw new Error(`Simbol '${tk.t}' tidak di tempat yang benar`);
    }
    const f = expr();
    if (p < toks.length) throw new Error('Ada sisa simbol yang tidak dipahami');
    return f;
  }

  // Bandingkan rumus mahasiswa dengan polinomial kunci di beberapa nilai n.
  function checkFormula(str, poly) {
    let f;
    try { f = parseFormula(str); } catch (e) { return { ok: false, error: e.message }; }
    try {
      for (let n = 3; n <= 12; n++) if (!f(n).eq(SA.poly.evalPoly(poly, n))) return { ok: false };
    } catch (e) { return { ok: false, error: 'Rumus tidak bisa dihitung (pembagian nol?)' }; }
    return { ok: true };
  }

  SA.parseFormula = parseFormula;
  SA.checkFormula = checkFormula;
})(typeof globalThis !== 'undefined' ? globalThis : this);
