/* Deteksi jenis algoritma sorting dari struktur AST (heuristik). */
(function (G) {
  const SA = G.SA || (G.SA = {});
  const S = e => SA.exprStr(e).replace(/\s+/g, '');
  const LOOPS = new Set(['For', 'While', 'DoWhile']);

  function hasIndex(e) {
    let f = false;
    (function w(x) {
      if (!x || typeof x !== 'object') return;
      if (x.type === 'Index') f = true;
      for (const k of Object.keys(x)) if (k !== 'line' && typeof x[k] === 'object') w(x[k]);
    })(e);
    return f;
  }
  function findIndexes(e, out = []) {
    if (!e || typeof e !== 'object') return out;
    if (e.type === 'Index') out.push(e);
    for (const k of Object.keys(e)) if (k !== 'line' && typeof e[k] === 'object') findIndexes(e[k], out);
    return out;
  }
  // relasi indeks: "j+1" vs "j" -> +1
  function idxOffset(a, b) {
    const sa = S(a), sb = S(b);
    if (sa === sb + '+1' || sa === '1+' + sb) return 1;
    if (sa === sb + '-1') return -1;
    if (sb === sa + '+1' || sb === '1+' + sa) return -1;
    if (sb === sa + '-1') return 1;
    return null;
  }
  function loopDir(loop) {
    if (loop.type === 'For' && loop.update) {
      const u = S(loop.update);
      if (/--|-=|=\w+-1$/.test(u)) return -1;
      if (/\+\+|\+=|=\w+\+1$/.test(u)) return 1;
    }
    return 0;
  }

  function collect(stmts) {
    const f = { assigns: [], swaps: [], loops: [], ifs: [] };
    function exprAssign(e, ctx, stmt) {
      if (!e) return;
      if (e.type === 'Seq') return e.exprs.forEach(x => exprAssign(x, ctx, stmt));
      if (e.type === 'Assign' && e.op === '=') f.assigns.push(Object.assign({ target: e.target, value: e.value, stmt }, ctx));
      if (e.type === 'Call' && /^(swap|tukar)$/i.test(e.name) && e.args.length === 2) {
        const un = x => (x.type === 'Unary' && (x.op === '&' || x.op === '*')) ? x.arg : x;
        f.swaps.push(Object.assign({ a: un(e.args[0]), b: un(e.args[1]) }, ctx));
      }
    }
    function block(list, ctx) {
      list.forEach((s, i) => {
        visit(s, ctx);
        // pola swap 3 baris: t = X; X = Y; Y = t;
        const a = list[i], b = list[i + 1], c = list[i + 2];
        const asg = s => s && s.type === 'ExprStmt' && s.expr.type === 'Assign' && s.expr.op === '=' ? s.expr : null;
        const d0 = a && a.type === 'Decl' && a.decls.length === 1 && a.decls[0].init ? { target: { type: 'Var', name: a.decls[0].name }, value: a.decls[0].init } : null;
        const x = asg(a) || d0, y = asg(b), z = asg(c);
        if (x && y && z && x.target.type === 'Var' && S(y.target) === S(x.value) && S(z.target) === S(y.value) && S(z.value) === S(x.target)) {
          f.swaps.push(Object.assign({ a: y.target, b: z.target }, ctx));
        }
      });
    }
    function visit(s, ctx) {
      if (!s) return;
      switch (s.type) {
        case 'Block': block(s.body, ctx); break;
        case 'ExprStmt': exprAssign(s.expr, ctx, s); break;
        case 'Decl': s.decls.forEach(d => { if (d.init) f.assigns.push(Object.assign({ target: { type: 'Var', name: d.name }, value: d.init, stmt: s }, ctx)); }); break;
        case 'If': {
          f.ifs.push(Object.assign({ node: s }, ctx));
          const c2 = Object.assign({}, ctx, { inIf: s });
          visit(s.cons, c2); visit(s.alt, c2); break;
        }
        case 'For': case 'While': case 'DoWhile': {
          const rec = { node: s, depth: ctx.depth + 1, parent: ctx.loop, dir: loopDir(s) };
          f.loops.push(rec);
          const c2 = { depth: ctx.depth + 1, loop: rec, inIf: null };
          if (s.type === 'For' && s.init && s.init.type !== 'Decl') exprAssign(s.init, Object.assign({}, ctx, { forInit: true }), s);
          visit(s.body, c2);
          break;
        }
        default: break;
      }
    }
    block(stmts, { depth: 0, loop: null, inIf: null });
    return f;
  }

  function detect(program) {
    const stmts = SA.entryStatements(program);
    const f = collect(stmts);
    const res = { bubble: { score: 0, reasons: [] }, selection: { score: 0, reasons: [] }, insertion: { score: 0, reasons: [] } };
    const outer = f.loops.find(l => l.depth === 1);
    const inner = f.loops.find(l => l.depth === 2);
    if (!outer) return { type: null, name: 'Tidak dikenali', reasons: ['Tidak ditemukan loop.'], confidence: 0 };
    if (!inner) {
      return { type: null, name: 'Tidak dikenali', reasons: ['Hanya ada 1 loop; ketiga algoritma sorting ini memakai loop bersarang.'], confidence: 0 };
    }

    // --- Bubble: swap di dalam loop dalam, di bawah if yang membandingkan data
    const innerSwaps = f.swaps.filter(s => s.depth >= 2);
    const outerSwaps = f.swaps.filter(s => s.depth === 1);
    const swapInIf = innerSwaps.find(s => s.inIf && hasIndex(s.inIf.test));
    let bubbleKind = null;
    if (swapInIf) {
      res.bubble.score += 4;
      res.bubble.reasons.push(`Pertukaran (swap) ${S(swapInIf.a)} ↔ ${S(swapInIf.b)} terjadi di dalam loop dalam, tiap kali kondisi if bernilai benar.`);
      const off = idxOffset(swapInIf.a.index, swapInIf.b.index);
      if (off !== null) { bubbleKind = 'adjacent'; res.bubble.score += 1; res.bubble.reasons.push('Yang ditukar adalah elemen bersebelahan (indeks berbeda 1), ciri bubble sort klasik.'); }
      else { bubbleKind = 'exchange'; res.bubble.reasons.push('Yang ditukar adalah A[i] dan A[j] (elemen posisi i dibandingkan dengan semua elemen sesudahnya): varian bubble/exchange sort seperti di papan.'); }
    }

    // --- Selection: min = i, if (...) min = j, swap setelah loop dalam
    const on = outer.node;
    const ov = on.type === 'For' && on.init && on.init.type === 'Assign' && on.init.target.type === 'Var' ? on.init.target.name : null;
    const bodyVarAssign = a => a.depth === 1 && !a.forInit && a.target.type === 'Var' && a.value.type === 'Var';
    const minInit2 = f.assigns.find(a => bodyVarAssign(a) && a.value.name === ov) ||
      f.assigns.find(a => bodyVarAssign(a) && /^(min|max|idx|pos|m|minIdx|maxIdx|imin|kecil|besar)/i.test(a.target.name));
    if (minInit2) {
      const M = minInit2.target.name;
      res.selection.score += 1;
      res.selection.reasons.push(`Variabel ${M} = ${S(minInit2.value)} disiapkan sebelum loop dalam (menyimpan posisi elemen terkecil/terbesar).`);
      const upd = f.assigns.find(a => a.depth >= 2 && a.inIf && a.target.type === 'Var' && a.target.name === M);
      if (upd) { res.selection.score += 2; res.selection.reasons.push(`Di loop dalam, ${M} diperbarui (${M} = ${S(upd.value)}) jika ditemukan elemen yang lebih kecil/besar.`); }
      const sw = outerSwaps.find(s => S(s.a).includes(`[${M}]`) || S(s.b).includes(`[${M}]`));
      if (sw) { res.selection.score += 2; res.selection.reasons.push(`Setelah loop dalam selesai, dilakukan satu kali pertukaran ${S(sw.a)} ↔ ${S(sw.b)}.`); }
    }

    // --- Insertion: key = A[i], geser A[j+1] = A[j] di loop dalam, A[j+1] = key
    const shift = f.assigns.find(a => a.depth >= 2 && a.target.type === 'Index' && a.value.type === 'Index' && a.target.name === a.value.name && idxOffset(a.target.index, a.value.index) !== null);
    if (shift) {
      res.insertion.score += 3;
      res.insertion.reasons.push(`Di loop dalam ada pergeseran elemen ${S(shift.target)} = ${S(shift.value)} (elemen digeser satu posisi).`);
      const keyA = f.assigns.find(a => a.depth === 1 && a.target.type === 'Var' && a.value.type === 'Index');
      if (keyA) {
        res.insertion.score += 1;
        res.insertion.reasons.push(`Elemen yang akan disisipkan disimpan dulu: ${S(keyA.target)} = ${S(keyA.value)}.`);
        const put = f.assigns.find(a => a.depth === 1 && a.target.type === 'Index' && S(a.value) === S(keyA.target));
        if (put) { res.insertion.score += 1; res.insertion.reasons.push(`Setelah pergeseran, elemen disisipkan ke posisinya: ${S(put.target)} = ${S(put.value)}.`); }
      }
      if (inner.node.type === 'While' || inner.dir < 0) { res.insertion.score += 1; res.insertion.reasons.push('Loop dalam berjalan mundur (j berkurang) sambil membandingkan data.'); }
    }
    // Insertion varian swap: loop dalam mundur, kondisi data di header loop, swap bersebelahan tanpa if
    const swapNoIf = innerSwaps.find(s => !s.inIf);
    if (swapNoIf && (inner.dir < 0 || inner.node.type === 'While') && inner.node.test && hasIndex(inner.node.test)) {
      res.insertion.score += 5;
      res.insertion.reasons.push('Loop dalam mundur dengan kondisi membandingkan data, dan elemen ditukar dengan tetangganya. Ini insertion sort versi swap.');
    }

    const order = ['insertion', 'selection', 'bubble'];
    let bestK = null;
    for (const k of order) if (!bestK || res[k].score > res[bestK].score) bestK = k;
    const max = { bubble: 5, selection: 5, insertion: 6 }[bestK];
    if (res[bestK].score === 0) {
      return { type: null, name: 'Tidak dikenali', reasons: ['Pola khas bubble/selection/insertion tidak ditemukan.'], confidence: 0, scores: res };
    }
    const names = { bubble: 'Bubble Sort', selection: 'Selection Sort', insertion: 'Insertion Sort' };
    let name = names[bestK];
    if (bestK === 'bubble' && bubbleKind === 'exchange') name = 'Bubble Sort (varian exchange: A[i] vs A[j])';
    return {
      type: bestK, name, reasons: res[bestK].reasons,
      confidence: Math.min(1, res[bestK].score / max), scores: res
    };
  }

  SA.detect = detect;
})(typeof globalThis !== 'undefined' ? globalThis : this);
