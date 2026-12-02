/* Logika simulasi: jalankan kode dengan data nyata dan rekam setiap langkah. */
(function (G) {
  const SA = G.SA || (G.SA = {});

  function firstArrayName(ast) {
    let name = null;
    SA.entryStatements(ast).forEach(s => (function w(x) {
      if (name || !x || typeof x !== 'object') return;
      if (x.type === 'Index') { name = x.name; return; }
      for (const k of Object.keys(x)) if (k !== 'line' && typeof x[k] === 'object') w(x[k]);
    })(s));
    return name;
  }

  function simulate(code, data, opts = {}) {
    const ast = SA.parse(code);
    return SA.run(ast, {
      n: data.length, data: data.slice(), mode: opts.mode || 'dosen', arrayName: firstArrayName(ast),
      forceWorst: !!opts.forceWorst, trace: true, maxTrace: 20000
    });
  }

  function permutations(arr) {
    const out = [];
    const a = arr.slice();
    const used = new Array(a.length).fill(false);
    const cur = [];
    const seen = new Set();
    (function rec() {
      if (cur.length === a.length) {
        const key = cur.join(',');
        if (!seen.has(key)) { seen.add(key); out.push(cur.slice()); }
        return;
      }
      for (let i = 0; i < a.length; i++) {
        if (used[i]) continue;
        used[i] = true; cur.push(a[i]); rec(); cur.pop(); used[i] = false;
      }
    })();
    return out;
  }

  // Cari susunan data yang menghasilkan T terbesar (worst case nyata).
  function worstOrder(code, values, mode) {
    const ast = SA.parse(code);
    const sortedDesc = values.slice().sort((a, b) => b - a);
    const cands = values.length <= 7 ? permutations(sortedDesc) : [sortedDesc, sortedDesc.slice().reverse()];
    let best = null;
    for (const c of cands) {
      const r = SA.run(ast, { n: c.length, data: c.slice(), mode: mode || 'dosen' });
      if (!best || r.total > best.total) best = { data: c, total: r.total };
    }
    return best;
  }

  SA.simulate = simulate;
  SA.worstOrder = worstOrder;
})(typeof globalThis !== 'undefined' ? globalThis : this);
