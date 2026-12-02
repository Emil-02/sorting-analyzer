/* Interpreter AST + penghitung eksekusi per baris.
   mode 'dosen'   : assignment & perbandingan di badan loop dihitung, header for tidak,
                    kondisi while dihitung hanya saat bernilai benar (badan dijalankan).
   mode 'lengkap' : semua dihitung termasuk init/cek/update for dan cek terakhir yang gagal.
   forceWorst     : perbandingan yang melibatkan data array dipaksa bernilai benar. */
(function (G) {
  const SA = G.SA || (G.SA = {});
  const REL = new Set(['<', '<=', '>', '>=', '==', '!=']);
  const LOOPS = new Set(['For', 'While', 'DoWhile']);

  class RunError extends Error {
    constructor(msg, line) { super(line ? `Baris ${line}: ${msg}` : msg); this.line = line; }
  }

  function containsLoop(s) {
    let found = false;
    walkStmt(s, x => { if (LOOPS.has(x.type)) found = true; });
    return found;
  }

  function walkStmt(s, fn) {
    if (!s) return;
    fn(s);
    switch (s.type) {
      case 'Program': case 'Block': s.body.forEach(b => walkStmt(b, fn)); break;
      case 'Func': walkStmt(s.body, fn); break;
      case 'For': case 'While': case 'DoWhile': walkStmt(s.body, fn); break;
      case 'If': walkStmt(s.cons, fn); walkStmt(s.alt, fn); break;
      default: break;
    }
  }

  // Tentukan daftar statement yang dieksekusi (isi fungsi sorting bila kode berupa fungsi).
  function entryStatements(program) {
    const top = program.body.filter(s => s.type !== 'Func');
    if (top.some(containsLoop)) return top;
    const funcs = program.body.filter(s => s.type === 'Func' && containsLoop(s.body));
    const pick = funcs.find(f => f.name !== 'main') || funcs[0];
    if (pick) return pick.body.body;
    return top;
  }

  function firstLoop(stmts) {
    for (const s of stmts) {
      let found = null;
      walkStmt(s, x => { if (!found && LOOPS.has(x.type)) found = x; });
      if (found) return found;
    }
    return null;
  }

  function loopVarName(loop) {
    if (loop.type !== 'For' || !loop.init) return null;
    const init = loop.init;
    if (init.type === 'Assign' && init.target.type === 'Var') return init.target.name;
    if (init.type === 'Decl' && init.decls[0]) return init.decls[0].name;
    if (init.type === 'Seq' && init.exprs[0].type === 'Assign' && init.exprs[0].target.type === 'Var') return init.exprs[0].target.name;
    return null;
  }

  function stmtOps(e) {
    if (!e) return 0;
    if (e.type === 'Seq') return e.exprs.reduce((a, x) => a + stmtOps(x), 0);
    if (e.type === 'Decl') return e.decls.filter(d => d.init).length;
    if (e.type === 'Call' && /^(swap|tukar)$/i.test(e.name)) return 3;
    return 1;
  }

  function run(program, opts) {
    const mode = opts.mode || 'dosen';
    const force = !!opts.forceWorst;
    const n = opts.n;
    const maxSteps = opts.maxSteps || 3000000;
    const trace = opts.trace ? [] : null;
    const maxTrace = opts.maxTrace || 20000;

    const counts = Object.create(null);
    const warnings = new Set();
    const vars = Object.create(null);
    vars.n = { v: n, d: false };
    const arrays = Object.create(null);
    const arrayOrder = [];
    let pendingData = opts.data ? opts.data.slice() : null;
    let steps = 0;
    let cmpCount = 0, forcedHit = false;
    let reads = [], writes = [], lastCmp = null;
    let iterBucket = null;
    const perIter = [];
    const outside = Object.create(null);
    const innerPerIter = [];
    let curIterIdx = -1;

    const stmts = entryStatements(program);
    const outerLoop = firstLoop(stmts);
    let innerLoop = null;
    if (outerLoop) {
      const inner = [];
      walkStmt(outerLoop.body, x => { if (LOOPS.has(x.type)) inner.push(x); });
      innerLoop = inner[0] || null;
    }
    const outerVar = outerLoop ? loopVarName(outerLoop) : null;

    if (n == null) throw new RunError('Nilai n belum ditentukan');

    function add(line, k) {
      if (!k) return;
      counts[line] = (counts[line] || 0) + k;
      const b = iterBucket || outside;
      b[line] = (b[line] || 0) + k;
    }

    function tick(line) {
      if (++steps > maxSteps) throw new RunError('Terlalu banyak langkah — kemungkinan loop tidak pernah berhenti', line);
    }

    function emit(line, kind, info) {
      if (!trace) { reads = []; writes = []; return; }
      if (trace.length >= maxTrace) { warnings.add('Simulasi dipotong karena terlalu panjang.'); reads = []; writes = []; return; }
      const snapArrays = {};
      for (const name of arrayOrder) snapArrays[name] = arrays[name].data.slice();
      const snapVars = {};
      for (const k of Object.keys(vars)) snapVars[k] = vars[k].v;
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      trace.push({
        line, kind, info: info || null, arrays: snapArrays, vars: snapVars,
        reads, writes, counts: Object.assign({}, counts), total, iter: curIterIdx, cmp: lastCmp
      });
      reads = []; writes = []; lastCmp = null;
    }

    function getArray(name, line) {
      let a = arrays[name];
      if (!a) {
        let data;
        if (pendingData) { data = pendingData; pendingData = null; }
        else data = new Array(n).fill(0);
        a = arrays[name] = { data, size: data.length };
        arrayOrder.push(name);
        if (vars[name]) delete vars[name];
      }
      return a;
    }

    function idxVal(e) {
      const r = ev(e.index);
      const i = r.v;
      if (typeof i !== 'number' || !Number.isInteger(i)) throw new RunError(`Indeks array ${SA.exprStr(e)} bukan bilangan bulat`, e.line);
      return i;
    }

    function readIndex(e) {
      const a = getArray(e.name, e.line);
      const i = idxVal(e);
      if (i < 0 || i >= a.size) warnings.add(`Kode mengakses ${e.name}[${i}] padahal indeks array hanya 0..${a.size - 1} (n = ${a.size}). Bagian ini berada di luar array.`);
      reads.push({ arr: e.name, idx: i });
      return { v: a.data[i], d: true };
    }

    function write(target, val) {
      if (target.type === 'Var') {
        if (target.name === 'n') warnings.add('Kode mengubah nilai n — hasil analisis bisa tidak tepat.');
        vars[target.name] = { v: val.v, d: val.d };
      } else if (target.type === 'Index') {
        const a = getArray(target.name, target.line);
        const i = idxVal(target);
        if (i < 0) throw new RunError(`Menulis ke indeks negatif ${target.name}[${i}]`, target.line);
        if (i >= a.size) warnings.add(`Kode menulis ke ${target.name}[${i}] padahal indeks array hanya 0..${a.size - 1}.`);
        a.data[i] = val.v;
        writes.push({ arr: target.name, idx: i });
      } else if (target.type === 'Unary' && target.op === '*') {
        write(target.arg, val);
      } else throw new RunError('Target assignment tidak didukung', target.line);
    }

    function readTarget(t) {
      if (t.type === 'Var') return readVar(t);
      if (t.type === 'Index') return readIndex(t);
      if (t.type === 'Unary' && t.op === '*') return readTarget(t.arg);
      throw new RunError('Target tidak valid', t.line);
    }

    function readVar(e) {
      const v = vars[e.name];
      if (v) return v;
      if (arrays[e.name]) return { v: 0, d: false };
      vars[e.name] = { v: 0, d: false };
      warnings.add(`Variabel '${e.name}' dipakai sebelum diberi nilai (dianggap 0).`);
      return vars[e.name];
    }

    function arith(op, a, b, line) {
      if (a === undefined || b === undefined) return undefined;
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': if (b === 0) throw new RunError('Pembagian dengan nol', line);
          return Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b;
        case '%': if (b === 0) throw new RunError('Modulo dengan nol', line); return a % b;
        default: throw new RunError(`Operator ${op} tidak didukung`, line);
      }
    }

    function ev(e) {
      switch (e.type) {
        case 'Num': return { v: e.value, d: false };
        case 'Str': return { v: 0, d: false };
        case 'Var': return readVar(e);
        case 'Index': return readIndex(e);
        case 'Assign': {
          const r = ev(e.value);
          let val = r;
          if (e.op !== '=') {
            const cur = readTarget(e.target);
            val = { v: arith(e.op[0], cur.v, r.v, e.line), d: cur.d || r.d };
          }
          write(e.target, val);
          return val;
        }
        case 'Update': {
          const cur = readTarget(e.target);
          const nv = { v: cur.v + (e.op === '++' ? 1 : -1), d: cur.d };
          write(e.target, nv);
          return e.prefix ? nv : cur;
        }
        case 'Binary': {
          const l = ev(e.left), r = ev(e.right);
          if (REL.has(e.op)) {
            cmpCount++;
            const data = l.d || r.d;
            let res;
            if (force && data) { res = true; forcedHit = true; }
            else {
              const a = l.v, b = r.v;
              switch (e.op) {
                case '<': res = a < b; break; case '<=': res = a <= b; break;
                case '>': res = a > b; break; case '>=': res = a >= b; break;
                case '==': res = a === b; break; case '!=': res = a !== b; break;
              }
            }
            lastCmp = { expr: SA.exprStr(e), left: l.v, right: r.v, res, forced: force && data, data };
            return { v: res ? 1 : 0, d: false };
          }
          return { v: arith(e.op, l.v, r.v, e.line), d: l.d || r.d };
        }
        case 'Logical': {
          const l = ev(e.left);
          if (e.op === '&&') { if (!l.v) return { v: 0, d: false }; return { v: ev(e.right).v ? 1 : 0, d: false }; }
          if (l.v) return { v: 1, d: false };
          return { v: ev(e.right).v ? 1 : 0, d: false };
        }
        case 'Unary': {
          if (e.op === '&' || e.op === '*') return ev(e.arg);
          const a = ev(e.arg);
          if (e.op === '-') return { v: a.v === undefined ? undefined : -a.v, d: a.d };
          if (e.op === '+') return a;
          if (e.op === '!') return { v: a.v ? 0 : 1, d: false };
          break;
        }
        case 'Seq': { let r = { v: 0, d: false }; for (const x of e.exprs) r = ev(x); return r; }
        case 'Cond': return ev(ev(e.test).v ? e.a : e.b);
        case 'Call': {
          if (/^(swap|tukar)$/i.test(e.name) && e.args.length === 2) {
            const unwrap = x => (x.type === 'Unary' && (x.op === '&' || x.op === '*')) ? x.arg : x;
            const a = unwrap(e.args[0]), b = unwrap(e.args[1]);
            const va = readTarget(a), vb = readTarget(b);
            write(a, vb); write(b, va);
            return { v: 0, d: false };
          }
          return { v: 0, d: false };
        }
        case 'Decl': {
          for (const d of e.decls) declare(d, e.line);
          return { v: 0, d: false };
        }
        default: break;
      }
      throw new RunError(`Ekspresi '${e.type}' tidak didukung`, e.line);
    }

    function declare(d, line) {
      if (d.isArray) {
        if (d.list && !arrays[d.name] && !opts.ignoreArrayInit) {
          const data = d.list.map(x => ev(x).v);
          arrays[d.name] = { data, size: data.length };
          arrayOrder.push(d.name);
        }
        return;
      }
      if (d.init) write({ type: 'Var', name: d.name, line }, ev(d.init));
      else if (!vars[d.name]) vars[d.name] = { v: 0, d: false };
    }

    function cond(test) {
      cmpCount = 0; forcedHit = false;
      const r = ev(test);
      return { truth: !!r.v, cmps: Math.max(cmpCount, 1), forced: forcedHit };
    }

    const BRK = { k: 'break' }, CNT = { k: 'continue' }, RET = { k: 'return' };

    function execList(list) {
      for (const s of list) { const r = exec(s); if (r) return r; }
      return null;
    }

    function enterIter(loop) {
      if (loop !== outerLoop) return null;
      curIterIdx++;
      const label = outerVar && vars[outerVar] ? `${outerVar} = ${vars[outerVar].v}` : `iterasi ${curIterIdx + 1}`;
      const rec = { label, value: outerVar && vars[outerVar] ? vars[outerVar].v : curIterIdx, buckets: Object.create(null) };
      perIter.push(rec);
      innerPerIter.push(0);
      const prev = iterBucket;
      iterBucket = rec.buckets;
      return prev;
    }
    function leaveIter(loop, prev) {
      if (loop !== outerLoop) return;
      iterBucket = prev;
    }
    function bodyRun(loop) {
      if (loop === innerLoop && innerPerIter.length) innerPerIter[innerPerIter.length - 1]++;
      const prev = enterIter(loop);
      const r = exec(loop.body);
      leaveIter(loop, prev);
      return r;
    }

    function exec(s) {
      if (!s) return null;
      switch (s.type) {
        case 'Empty': case 'Func': return null;
        case 'Block': return execList(s.body);
        case 'ExprStmt': {
          tick(s.line);
          ev(s.expr);
          add(s.line, stmtOps(s.expr));
          emit(s.line, 'stmt', SA.exprStr(s.expr));
          return null;
        }
        case 'Decl': {
          tick(s.line);
          for (const d of s.decls) declare(d, s.line);
          add(s.line, s.decls.filter(d => d.init && !d.isArray).length);
          emit(s.line, 'stmt', SA.exprStr(s));
          return null;
        }
        case 'If': {
          tick(s.line);
          const c = cond(s.test);
          add(s.line, c.cmps);
          emit(s.line, 'cond', { expr: SA.exprStr(s.test), truth: c.truth, forced: c.forced });
          if (c.truth) return exec(s.cons);
          if (s.alt) return exec(s.alt);
          return null;
        }
        case 'While': {
          for (;;) {
            tick(s.line);
            const c = cond(s.test);
            if (mode === 'lengkap' || c.truth) add(s.line, c.cmps);
            emit(s.line, 'cond', { expr: SA.exprStr(s.test), truth: c.truth, forced: c.forced, loop: true });
            if (!c.truth) break;
            const r = bodyRun(s);
            if (r === BRK) break;
            if (r === RET) return RET;
          }
          return null;
        }
        case 'DoWhile': {
          for (;;) {
            tick(s.line);
            const r = bodyRun(s);
            if (r === BRK) break;
            if (r === RET) return RET;
            const c = cond(s.test);
            if (mode === 'lengkap' || c.truth) add(s.testLine, c.cmps);
            emit(s.testLine, 'cond', { expr: SA.exprStr(s.test), truth: c.truth, forced: c.forced, loop: true });
            if (!c.truth) break;
          }
          return null;
        }
        case 'For': {
          tick(s.line);
          if (s.init) {
            ev(s.init);
            if (mode === 'lengkap') add(s.line, stmtOps(s.init));
            emit(s.line, 'init', SA.exprStr(s.init));
          }
          for (;;) {
            tick(s.line);
            let truth = true;
            if (s.test) {
              const c = cond(s.test);
              truth = c.truth;
              if (mode === 'lengkap') add(s.line, c.cmps);
              emit(s.line, 'cond', { expr: SA.exprStr(s.test), truth, forced: c.forced, loop: true });
            }
            if (!truth) break;
            const r = bodyRun(s);
            if (r === BRK) break;
            if (r === RET) return RET;
            if (s.update) {
              ev(s.update);
              if (mode === 'lengkap') add(s.line, stmtOps(s.update));
              emit(s.line, 'update', SA.exprStr(s.update));
            }
          }
          return null;
        }
        case 'Break': tick(s.line); emit(s.line, 'stmt', 'break'); return BRK;
        case 'Continue': tick(s.line); emit(s.line, 'stmt', 'continue'); return CNT;
        case 'Return': tick(s.line); if (s.arg) ev(s.arg); emit(s.line, 'stmt', 'return'); return RET;
        default: throw new RunError(`Statement '${s.type}' tidak didukung`, s.line);
      }
    }

    if (opts.arrayName) getArray(opts.arrayName);
    if (opts.trace) emit(stmts[0] ? stmts[0].line : 1, 'start', 'mulai');
    execList(stmts);
    if (opts.trace) emit(null, 'end', 'selesai');

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const finalArrays = {};
    for (const name of arrayOrder) finalArrays[name] = arrays[name].data.slice();
    return {
      counts, total, perIter, outside, innerPerIter, trace,
      warnings: [...warnings], arrays: finalArrays, arrayOrder,
      outerLine: outerLoop ? outerLoop.line : null,
      innerLine: innerLoop ? innerLoop.line : null,
      outerVar
    };
  }

  SA.run = run;
  SA.RunError = RunError;
  SA.walkStmt = walkStmt;
  SA.entryStatements = entryStatements;
  SA.LOOPS = LOOPS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
