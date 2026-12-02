/* Pecahan rasional, fitting polinomial eksak, dan pemformatan rumus. */
(function (G) {
  const SA = G.SA || (G.SA = {});

  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a || 1; }

  class Frac {
    constructor(n, d = 1) {
      if (d === 0) throw new Error('penyebut nol');
      if (d < 0) { n = -n; d = -d; }
      const g = gcd(n, d);
      this.n = n / g; this.d = d / g;
    }
    static of(x) { return x instanceof Frac ? x : new Frac(x, 1); }
    add(o) { o = Frac.of(o); return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
    sub(o) { o = Frac.of(o); return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
    mul(o) { o = Frac.of(o); return new Frac(this.n * o.n, this.d * o.d); }
    div(o) { o = Frac.of(o); return new Frac(this.n * o.d, this.d * o.n); }
    neg() { return new Frac(-this.n, this.d); }
    abs() { return new Frac(Math.abs(this.n), this.d); }
    isZero() { return this.n === 0; }
    isInt() { return this.d === 1; }
    eq(o) { o = Frac.of(o); return this.n === o.n && this.d === o.d; }
    sign() { return Math.sign(this.n); }
    num() { return this.n / this.d; }
    toString() { return this.d === 1 ? String(this.n) : `${this.n}/${this.d}`; }
  }

  // ---- polinomial: array Frac, indeks = pangkat ----
  function trim(p) { p = p.slice(); while (p.length > 1 && p[p.length - 1].isZero()) p.pop(); if (!p.length) p = [new Frac(0)]; return p; }
  function deg(p) { p = trim(p); return p.length === 1 && p[0].isZero() ? -1 : p.length - 1; }
  function evalPoly(p, x) { let r = new Frac(0); for (let i = p.length - 1; i >= 0; i--) r = r.mul(x).add(p[i]); return r; }
  function addPoly(a, b) {
    const m = Math.max(a.length, b.length), r = [];
    for (let i = 0; i < m; i++) r.push((a[i] || new Frac(0)).add(b[i] || new Frac(0)));
    return trim(r);
  }
  function scalePoly(a, k) { return trim(a.map(c => c.mul(k))); }
  function mulPoly(a, b) {
    const r = new Array(a.length + b.length - 1).fill(null).map(() => new Frac(0));
    a.forEach((x, i) => b.forEach((y, j) => { r[i + j] = r[i + j].add(x.mul(y)); }));
    return trim(r);
  }
  const P = (...cs) => trim(cs.map(c => Frac.of(c)));

  // Interpolasi eksak lewat eliminasi Gauss pada matriks Vandermonde.
  function fit(xs, ys) {
    const m = xs.length;
    const M = xs.map((x, r) => {
      const row = [];
      for (let c = 0; c < m; c++) row.push(new Frac(Math.pow(x, c)));
      row.push(Frac.of(ys[r]));
      return row;
    });
    for (let c = 0; c < m; c++) {
      let piv = c;
      while (piv < m && M[piv][c].isZero()) piv++;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = 0; r < m; r++) {
        if (r === c || M[r][c].isZero()) continue;
        const f = M[r][c].div(M[c][c]);
        for (let k = c; k <= m; k++) M[r][k] = M[r][k].sub(M[c][k].mul(f));
      }
    }
    return trim(M.map((row, i) => row[m].div(row[i])));
  }

  // Fit dengan sebagian titik, lalu verifikasi dengan sisanya.
  function fitVerify(xs, ys, nFit = 5) {
    const p = fit(xs.slice(0, nFit), ys.slice(0, nFit));
    for (let i = nFit; i < xs.length; i++) if (!evalPoly(p, xs[i]).eq(ys[i])) return null;
    return p;
  }

  // ---- format ----
  function coefTerm(c, pow, v = 'n') {
    // c sudah positif (tanda ditangani pemanggil)
    const vp = pow === 0 ? '' : pow === 1 ? v : `${v}${pow === 2 ? '²' : pow === 3 ? '³' : '^' + pow}`;
    if (pow === 0) return c.toString();
    const num = c.n === 1 ? vp : `${c.n}${vp}`;
    return c.d === 1 ? num : `${num}/${c.d}`;
  }

  function joinSigned(parts) {
    // parts: [{neg:bool, s:string}]
    let out = '';
    parts.forEach((p, i) => {
      if (i === 0) out = (p.neg ? '-' : '') + p.s;
      else out += (p.neg ? ' - ' : ' + ') + p.s;
    });
    return out || '0';
  }

  function fmtPoly(p, v = 'n') {
    p = trim(p);
    const parts = [];
    for (let i = p.length - 1; i >= 0; i--) {
      if (p[i].isZero()) continue;
      parts.push({ neg: p[i].sign() < 0, s: coefTerm(p[i].abs(), i, v) });
    }
    return joinSigned(parts);
  }

  // Bentuk linear b·n + c sebagai daftar suku bertanda; dipadatkan ke β(n + k) bila rapi.
  function linearParts(p) {
    p = trim(p);
    const c = p[0] || new Frac(0), b = p[1] || new Frac(0);
    if (b.isZero()) return c.isZero() ? [] : [{ neg: c.sign() < 0, s: c.abs().toString() }];
    if (c.isZero()) return [{ neg: b.sign() < 0, s: coefTerm(b.abs(), 1) }];
    const k = c.div(b);
    if (k.isInt() && Math.abs(k.n) <= 5) {
      const ab = b.abs();
      const inner = `n ${k.sign() < 0 ? '-' : '+'} ${Math.abs(k.n)}`;
      let s;
      if (ab.n === 1 && ab.d === 1) s = b.sign() < 0 ? `(${inner})` : inner;
      else s = `${ab.n === 1 ? '' : ab.n}(${inner})${ab.d === 1 ? '' : '/' + ab.d}`;
      return [{ neg: b.sign() < 0, s }];
    }
    return [{ neg: b.sign() < 0, s: coefTerm(b.abs(), 1) }, { neg: c.sign() < 0, s: c.abs().toString() }];
  }

  function fmtLinear(p) { return joinSigned(linearParts(p)); }

  const QBASES = [
    { s: 'n(n - 1)/2', p: P(0, new Frac(-1, 2), new Frac(1, 2)), half: true },
    { s: 'n(n + 1)/2', p: P(0, new Frac(1, 2), new Frac(1, 2)), half: true },
    { s: 'n(n - 1)', p: P(0, -1, 1) },
    { s: 'n(n + 1)', p: P(0, 1, 1) },
    { s: '(n - 1)²', p: P(1, -2, 1) },
    { s: 'n²', p: P(0, 0, 1), plain: true }
  ];

  function niceParts(p, prefer) {
    p = trim(p);
    const d = deg(p);
    if (d <= 1) return linearParts(p);
    if (d > 2) {
      const parts = [];
      for (let i = p.length - 1; i >= 0; i--) if (!p[i].isZero()) parts.push({ neg: p[i].sign() < 0, s: coefTerm(p[i].abs(), i) });
      return parts;
    }
    let best = null;
    QBASES.forEach((q, qi) => {
      const alpha = p[2].div(q.p[2]);
      const rem = addPoly(p, scalePoly(q.p, alpha.neg()));
      const lp = linearParts(rem);
      const score = lp.length * 10 + (alpha.isInt() ? 0 : 30) + qi - (prefer === q.s ? 15 : 0);
      const a = alpha.abs();
      let qs;
      if (q.plain) qs = coefTerm(a, 2);
      else if (a.n === 1 && a.d === 1) qs = q.s;
      else if (a.isInt()) qs = q.half ? `${a.n}·${q.s}` : `${a.n}${q.s}`;
      else qs = `(${a})·${q.s}`;
      const parts = [{ neg: alpha.sign() < 0, s: qs }].concat(lp);
      if (!best || score < best.score) best = { score, parts, basis: q.s };
    });
    niceParts.lastBasis = best.basis;
    return best.parts;
  }

  function fmtNice(p, prefer) { return joinSigned(niceParts(p, prefer)); }
  function niceBasis(p) { if (deg(p) !== 2) return null; niceParts(p); return niceParts.lastBasis; }

  // Beri kurung hanya bila ada + / - di tingkat teratas.
  function wrap(s) {
    let depth = 0;
    for (let i = 1; i < s.length; i++) {
      const c = s[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (depth === 0 && (c === '+' || c === '-') && s[i - 1] === ' ') return `(${s})`;
    }
    return s;
  }

  function bigO(p) {
    const d = deg(p);
    if (d <= 0) return 'O(1)';
    if (d === 1) return 'O(n)';
    return `O(n${d === 2 ? '²' : d === 3 ? '³' : '^' + d})`;
  }

  // Substitusi angka ke bentuk rumus (mis. "4·n(n + 1)/2" -> "4·5(5 + 1)/2").
  function substitute(str, x) {
    return str.replace(/(\d)n/g, '$1·n').replace(/n/g, String(x));
  }

  SA.Frac = Frac;
  SA.poly = { P, trim, deg, evalPoly, addPoly, scalePoly, mulPoly, fit, fitVerify, fmtPoly, fmtLinear, fmtNice, niceBasis, wrap, bigO, substitute };
})(typeof globalThis !== 'undefined' ? globalThis : this);
