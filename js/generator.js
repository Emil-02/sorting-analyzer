/* Generator soal latihan: variasi kode bubble / selection / insertion sort. */
(function (G) {
  const SA = G.SA || (G.SA = {});

  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

  // Node: string (statement) atau { h: header, body: [...], brace: bool }
  function render(nodes, style, ind = 0) {
    const pad = '    '.repeat(ind);
    const out = [];
    for (const nd of nodes) {
      if (typeof nd === 'string') { out.push(pad + nd); continue; }
      if (nd.brace === false) {
        out.push(pad + nd.h);
        out.push(...render(nd.body, style, ind + 1));
        continue;
      }
      if (style === 'kr') {
        out.push(pad + nd.h + ' {');
        out.push(...render(nd.body, style, ind + 1));
        out.push(pad + '}');
      } else {
        out.push(pad + nd.h);
        out.push(pad + '{');
        out.push(...render(nd.body, style, ind + 1));
        out.push(pad + '}');
      }
    }
    return out;
  }

  function swap3(A, x, y, t) { return [`${t} = ${A}[${x}];`, `${A}[${x}] = ${A}[${y}];`, `${A}[${y}] = ${t};`]; }

  const VARIANTS = {
    bubble: [
      { id: 'bubble-adj-shrink', desc: 'Bubble sort klasik (elemen bersebelahan, batas loop dalam menyusut)',
        build: (o) => [{ h: `for (i = 0; i < n - 1; i++)`, body: [{ h: `for (j = 0; j < n - 1 - i; j++)`, body: [{ h: `if (${o.A}[j] ${o.cmp} ${o.A}[j + 1])`, body: swap3(o.A, 'j', 'j + 1', o.t) }] }] }] },
      { id: 'bubble-adj-full', desc: 'Bubble sort tanpa optimasi (loop dalam selalu penuh)',
        build: (o) => [{ h: `for (i = 0; i < n - 1; i++)`, body: [{ h: `for (j = 0; j < n - 1; j++)`, body: [{ h: `if (${o.A}[j] ${o.cmp} ${o.A}[j + 1])`, body: swap3(o.A, 'j', 'j + 1', o.t) }] }] }] },
      { id: 'bubble-adj-i1', desc: 'Bubble sort dengan i mulai dari 1',
        build: (o) => [{ h: `for (i = 1; i < n; i++)`, body: [{ h: `for (j = 0; j < n - i; j++)`, body: [{ h: `if (${o.A}[j] ${o.cmp} ${o.A}[j + 1])`, body: swap3(o.A, 'j', 'j + 1', o.t) }] }] }] },
      { id: 'bubble-exchange', desc: 'Bubble sort varian exchange (A[i] dibandingkan dengan A[j], j > i)',
        build: (o) => [{ h: `for (i = 0; i < n - 1; i++)`, body: [{ h: `for (j = i + 1; j < n; j++)`, body: [{ h: `if (${o.A}[j] ${o.cmp} ${o.A}[i])`, body: swap3(o.A, 'j', 'i', o.t) }] }] }] },
      { id: 'bubble-board', desc: 'Bubble sort seperti di papan (i <= n-1, j <= n)',
        build: (o) => [{ h: `for (i = 0; i <= n - 1; i++)`, body: [{ h: `for (j = i + 1; j <= n; j++)`, body: [{ h: `if (${o.A}[j] ${o.cmp} ${o.A}[i])`, body: swap3(o.A, 'j', 'i', o.t) }] }] }] }
    ],
    selection: [
      { id: 'sel-min', desc: 'Selection sort (cari minimum)',
        build: (o) => [{ h: `for (i = 0; i < n - 1; i++)`, body: [`${o.m} = i;`, { h: `for (j = i + 1; j < n; j++)`, body: [{ h: `if (${o.A}[j] < ${o.A}[${o.m}])`, brace: o.oneLineIf ? false : undefined, body: [`${o.m} = j;`] }] }, ...swap3(o.A, 'i', o.m, o.t)] }] },
      { id: 'sel-board', desc: 'Selection sort seperti di papan (i <= n-1, j <= n)',
        build: (o) => [{ h: `for (i = 0; i <= n - 1; i++)`, body: [`${o.m} = i;`, { h: `for (j = i + 1; j <= n; j++)`, body: [{ h: `if (${o.A}[${o.m}] > ${o.A}[j])`, brace: o.oneLineIf ? false : undefined, body: [`${o.m} = j;`] }] }, ...swap3(o.A, 'i', o.m, o.t)] }] },
      { id: 'sel-max', desc: 'Selection sort (cari maksimum, urut menurun)',
        build: (o) => [{ h: `for (i = 0; i < n - 1; i++)`, body: [`${o.mx} = i;`, { h: `for (j = i + 1; j < n; j++)`, body: [{ h: `if (${o.A}[j] > ${o.A}[${o.mx}])`, brace: o.oneLineIf ? false : undefined, body: [`${o.mx} = j;`] }] }, ...swap3(o.A, 'i', o.mx, o.t)] }] },
      { id: 'sel-full', desc: 'Selection sort dengan loop luar n kali',
        build: (o) => [{ h: `for (i = 0; i < n; i++)`, body: [`${o.m} = i;`, { h: `for (j = i + 1; j < n; j++)`, body: [{ h: `if (${o.A}[j] < ${o.A}[${o.m}])`, brace: o.oneLineIf ? false : undefined, body: [`${o.m} = j;`] }] }, ...swap3(o.A, 'i', o.m, o.t)] }] }
    ],
    insertion: [
      { id: 'ins-board', desc: 'Insertion sort seperti di papan',
        build: (o) => [{ h: `for (i = 1; i < n; i++)`, body: [`${o.k} = ${o.A}[i];`, `j = i - 1;`, { h: `while ((j >= 0) && (${o.A}[j] ${o.cmp} ${o.k}))`, body: [`${o.A}[j + 1] = ${o.A}[j];`, `j = j - 1;`] }, `${o.A}[j + 1] = ${o.k};`] }] },
      { id: 'ins-le', desc: 'Insertion sort dengan i <= n-1 dan j--',
        build: (o) => [{ h: `for (i = 1; i <= n - 1; i++)`, body: [`${o.k} = ${o.A}[i];`, `j = i - 1;`, { h: `while (j >= 0 && ${o.A}[j] ${o.cmp} ${o.k})`, body: [`${o.A}[j + 1] = ${o.A}[j];`, `j--;`] }, `${o.A}[j + 1] = ${o.k};`] }] },
      { id: 'ins-j0', desc: 'Insertion sort dengan j mulai dari i',
        build: (o) => [{ h: `for (i = 1; i < n; i++)`, body: [`${o.k} = ${o.A}[i];`, `j = i;`, { h: `while (j > 0 && ${o.A}[j - 1] ${o.cmp} ${o.k})`, body: [`${o.A}[j] = ${o.A}[j - 1];`, `j = j - 1;`] }, `${o.A}[j] = ${o.k};`] }] }
    ]
  };

  function generate(seed, forceType) {
    const r = rng(seed || Date.now());
    const type = forceType || pick(r, ['bubble', 'selection', 'insertion']);
    const v = pick(r, VARIANTS[type]);
    const o = {
      A: pick(r, ['A', 'A', 'A', 'arr', 'data', 'a']),
      t: pick(r, ['t', 't', 'temp', 'tmp']),
      cmp: pick(r, ['>', '>', '<']),
      m: pick(r, ['min', 'min', 'minIdx', 'kecil']),
      mx: pick(r, ['max', 'maxIdx', 'besar']),
      k: pick(r, ['k', 'key', 'kunci']),
      oneLineIf: r() < 0.5
    };
    const style = pick(r, ['kr', 'allman']);
    const code = render(v.build(o), style).join('\n');
    const nSample = 4 + Math.floor(r() * 4);
    return { type, variant: v.id, desc: v.desc, code, nSample };
  }

  SA.generator = { generate, VARIANTS, render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
