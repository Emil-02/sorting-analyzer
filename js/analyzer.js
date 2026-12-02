/* Analisis lengkap: rumus per baris, deret per iterasi, penurunan T(n). */
(function (G) {
  const SA = G.SA || (G.SA = {});
  const { Frac } = SA;
  const Pm = SA.poly;
  const NS = [5, 6, 7, 8, 9, 10, 11, 12];

  const desc = n => Array.from({ length: n }, (_, i) => n - i);

  function runAll(ast, mode, shift = 0) {
    return NS.map(n => SA.run(ast, { n: n - shift, mode, forceWorst: true, data: desc(Math.max(n - shift, 0)), ignoreArrayInit: true }));
  }

  // g(n, k) = a + b·n + c·k  (k = indeks iterasi luar, mulai 0)
  function fitDeret(runs, line) {
    const pts = [];
    runs.slice(0, 5).forEach((r, ri) => {
      r.perIter.forEach((it, k) => pts.push({ n: NS[ri], k, v: it.buckets[line] || 0 }));
    });
    const get = (n, k) => { const p = pts.find(q => q.n === n && q.k === k); return p ? new Frac(p.v) : null; };
    const g00 = get(NS[0], 0), g01 = get(NS[0], 1), g10 = get(NS[1], 0);
    if (!g00 || !g01 || !g10) return null;
    const c = g01.sub(g00);
    const b = g10.sub(g00).div(NS[1] - NS[0]);
    const a = g00.sub(b.mul(NS[0]));
    for (const p of pts) if (!a.add(b.mul(p.n)).add(c.mul(p.k)).eq(p.v)) return null;
    return { a, b, c };
  }

  function termPoly(g, kPoly) {
    // a + b n + c·kPoly(n)
    return Pm.addPoly(Pm.P(g.a, g.b), Pm.scalePoly(kPoly, g.c));
  }

  function buildDeret(g, K) {
    if (!g || !K || Pm.deg(K) > 1) return null;
    const t0 = Pm.P(g.a, g.b);
    const t1 = termPoly(g, Pm.P(1));
    const t2 = termPoly(g, Pm.P(2));
    const last = termPoly(g, Pm.addPoly(K, Pm.P(-1)));
    const f = p => Pm.fmtNice(p);
    const w = p => Pm.wrap(f(p));
    let text;
    if (g.c.isZero()) text = `${w(t0)} + ${w(t0)} + ... + ${w(t0)}  (sebanyak ${f(K)} suku)`;
    else text = `${w(t0)} + ${w(t1)} + ${w(t2)} + ... + ${w(last)}`;
    let sumStep;
    if (g.c.isZero()) sumStep = `${w(K)} × ${w(t0)}`;
    else sumStep = `${w(K)} × (${f(t0)} + ${f(last)}) / 2`;
    return { text, sumStep, first: t0, last, K };
  }

  function analyze(code, opts = {}) {
    const mode = opts.mode || 'dosen';
    const sampleN = opts.sampleN || 5;
    const ast = SA.parse(code);
    const srcLines = code.replace(/\r\n?/g, '\n').split('\n');
    const detection = SA.detect(ast);
    const runs = runAll(ast, mode);
    const sample = SA.run(ast, { n: sampleN, mode, forceWorst: true, data: desc(sampleN), ignoreArrayInit: true });

    const lineSet = new Set();
    runs.forEach(r => Object.keys(r.counts).forEach(l => lineSet.add(+l)));
    const lines = [...lineSet].sort((a, b) => a - b);

    const K = Pm.fitVerify(NS, runs.map(r => r.perIter.length));
    const rows = lines.map(line => {
      const ys = runs.map(r => r.counts[line] || 0);
      const poly = Pm.fitVerify(NS, ys);
      const g = fitDeret(runs, line);
      const inOuter = runs[0].perIter.some(it => it.buckets[line]);
      const deret = poly && inOuter && runs[0].perIter.length >= 3 ? buildDeret(g, K) : null;
      return {
        line, code: (srcLines[line - 1] || '').trim(), poly,
        nice: poly ? Pm.fmtNice(poly) : null,
        expanded: poly ? Pm.fmtPoly(poly) : null,
        deret, sample: sample.counts[line] || 0, values: ys
      };
    });

    const totalYs = runs.map(r => r.total);
    const total = Pm.fitVerify(NS, totalYs);

    // Interpretasi alternatif bila kode mengakses indeks di luar array.
    const oob = sample.warnings.some(w => /di luar array|indeks array hanya/.test(w));
    let alt = null;
    if (oob && total) {
      const altPoly = Pm.fit(NS.slice(0, 5), NS.slice(0, 5).map(n => Pm.evalPoly(total, n - 1)));
      alt = {
        poly: altPoly, nice: Pm.fmtNice(altPoly), expanded: Pm.fmtPoly(altPoly),
        sample: Pm.evalPoly(altPoly, sampleN).toString(),
        rows: rows.filter(r => r.poly).map(r => {
          const p = Pm.fit(NS.slice(0, 5), NS.slice(0, 5).map(n => Pm.evalPoly(r.poly, n - 1)));
          return { line: r.line, nice: Pm.fmtNice(p), poly: p };
        })
      };
    }

    let steps = null;
    if (total) {
      const parts = rows.filter(r => r.poly).map(r => Pm.wrap(r.nice));
      const tally = {};
      rows.forEach(r => { const b = r.poly && Pm.niceBasis(r.poly); if (b) tally[b] = (tally[b] || 0) + 1; });
      const prefer = Object.keys(tally).sort((x, y) => tally[y] - tally[x])[0];
      const nice = Pm.fmtNice(total, prefer);
      steps = [
        { label: 'Jumlahkan eksekusi semua baris', expr: `T(n) = ${parts.join(' + ')}` },
        { label: 'Kelompokkan suku sejenis', expr: `T(n) = ${nice}` },
        { label: 'Bentuk polinomial', expr: `T(n) = ${Pm.fmtPoly(total)}` },
        { label: 'Kompleksitas waktu (worst case)', expr: Pm.bigO(total) },
        { label: `Substitusi n = ${sampleN}`, expr: `T(${sampleN}) = ${Pm.substitute(nice, sampleN)} = ${Pm.evalPoly(total, sampleN)}` }
      ];
    }

    const perIterOrder = lines.filter(l => sample.perIter.some(it => it.buckets[l]));
    const outsideLines = lines.filter(l => sample.outside[l]);
    const perIter = sample.perIter.map(it => {
      const vals = perIterOrder.map(l => it.buckets[l] || 0);
      return { label: it.label, vals, sum: vals.reduce((a, b) => a + b, 0) };
    });

    return {
      mode, sampleN, ast, detection, rows, total,
      totalNice: steps ? steps[1].expr.replace('T(n) = ', '') : null,
      totalExpanded: total ? Pm.fmtPoly(total) : null,
      bigO: total ? Pm.bigO(total) : null,
      totalSample: sample.total,
      K, Knice: K ? Pm.fmtNice(K) : null,
      steps, alt, oob,
      warnings: sample.warnings,
      perIter, perIterOrder, outsideLines, outside: sample.outside,
      outerVar: sample.outerVar, outerLine: sample.outerLine,
      innerPerIter: sample.innerPerIter,
      srcLines
    };
  }

  SA.analyze = analyze;
  SA.descArray = desc;
})(typeof globalThis !== 'undefined' ? globalThis : this);
