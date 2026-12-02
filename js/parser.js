/* Parser subset C -> AST. Toleran terhadap gaya tulisan di papan:
   titik koma opsional, header for boleh dipisah koma, tipe data opsional. */
(function (G) {
  const SA = G.SA || (G.SA = {});
  const SyntaxErr = SA.SyntaxErr;

  const REL = new Set(['<', '<=', '>', '>=', '==', '!=']);

  class Parser {
    constructor(toks) { this.toks = toks; this.p = 0; }
    get cur() { return this.toks[this.p]; }
    peek(k = 1) { return this.toks[Math.min(this.p + k, this.toks.length - 1)]; }
    is(v, t) { const c = this.cur; return c.v === v && (!t || c.t === t) && c.t !== 'str'; }
    eat(v) {
      if (!this.is(v)) throw new SyntaxErr(`Diharapkan '${v}', ditemukan '${this.cur.v}'`, this.cur.line);
      return this.toks[this.p++];
    }
    opt(v) { if (this.is(v)) { this.p++; return true; } return false; }

    program() {
      const body = [];
      while (this.cur.t !== 'eof') {
        const f = this.tryFunction();
        if (f) body.push(f); else body.push(this.statement());
      }
      return { type: 'Program', body };
    }

    // [tipe] nama ( ... ) { ... }
    tryFunction() {
      const save = this.p;
      let k = 0;
      while (this.peek(k).t === 'type') k++;
      if (k === 0) return null;
      if (this.peek(k).t === 'id' && this.peek(k + 1).v === '(') {
        const line = this.cur.line;
        this.p += k;
        const name = this.cur.v; this.p++;
        let depth = 0;
        do {
          if (this.cur.v === '(') depth++;
          else if (this.cur.v === ')') depth--;
          if (this.cur.t === 'eof') throw new SyntaxErr('Kurung ) tidak ditutup', line);
          this.p++;
        } while (depth > 0);
        if (this.opt(';')) return { type: 'Empty', line };
        if (!this.is('{')) { this.p = save; return null; }
        const body = this.block();
        return { type: 'Func', name, body, line };
      }
      return null;
    }

    block() {
      const line = this.eat('{').line;
      const body = [];
      while (!this.is('}')) {
        if (this.cur.t === 'eof') throw new SyntaxErr("Kurung kurawal '{' tidak ditutup", line);
        body.push(this.statement());
      }
      const endLine = this.eat('}').line;
      return { type: 'Block', body, line, endLine };
    }

    statement() {
      const c = this.cur;
      if (c.v === '{' && c.t === 'op') return this.block();
      if (c.v === ';' && c.t === 'op') { this.p++; return { type: 'Empty', line: c.line }; }
      if (c.t === 'kw') {
        switch (c.v) {
          case 'for': return this.forStmt();
          case 'while': return this.whileStmt();
          case 'do': return this.doStmt();
          case 'if': return this.ifStmt();
          case 'break': case 'continue': this.p++; this.opt(';');
            return { type: c.v === 'break' ? 'Break' : 'Continue', line: c.line };
          case 'return': {
            this.p++;
            let arg = null;
            if (!this.is(';') && !this.is('}')) arg = this.expression();
            this.opt(';');
            return { type: 'Return', arg, line: c.line };
          }
          default: break;
        }
        if (c.v === 'else') throw new SyntaxErr("'else' tanpa 'if'", c.line);
      }
      if (c.t === 'type') return this.declaration(true);
      const expr = this.expression();
      this.opt(';');
      return { type: 'ExprStmt', expr, line: c.line };
    }

    declaration(consumeSemi) {
      const line = this.cur.line;
      while (this.cur.t === 'type') this.p++;
      const decls = [];
      do {
        while (this.opt('*')) { /* pointer */ }
        if (this.cur.t !== 'id') throw new SyntaxErr(`Nama variabel diharapkan, ditemukan '${this.cur.v}'`, this.cur.line);
        const name = this.cur.v; this.p++;
        let isArray = false, size = null, init = null, list = null;
        if (this.opt('[')) {
          isArray = true;
          if (!this.is(']')) size = this.expression();
          this.eat(']');
        }
        if (this.opt('=')) {
          if (this.is('{')) {
            this.p++; list = [];
            while (!this.is('}')) { list.push(this.assign()); if (!this.opt(',')) break; }
            this.eat('}');
          } else init = this.assign();
        }
        decls.push({ name, isArray, size, init, list });
      } while (this.opt(','));
      if (consumeSemi) this.opt(';');
      return { type: 'Decl', decls, line };
    }

    // Ambil token di dalam (...) yang seimbang
    parenTokens() {
      const open = this.eat('(');
      const start = this.p;
      let depth = 1;
      while (depth > 0) {
        if (this.cur.t === 'eof') throw new SyntaxErr("Kurung '(' tidak ditutup", open.line);
        if (this.cur.t === 'op') {
          if (this.cur.v === '(' || this.cur.v === '[') depth++;
          else if (this.cur.v === ')' || this.cur.v === ']') depth--;
        }
        if (depth > 0) this.p++;
      }
      const toks = this.toks.slice(start, this.p);
      this.eat(')');
      return toks;
    }

    static splitTop(toks, sep) {
      const parts = [[]];
      let depth = 0;
      for (const t of toks) {
        if (t.t === 'op' && (t.v === '(' || t.v === '[')) depth++;
        if (t.t === 'op' && (t.v === ')' || t.v === ']')) depth--;
        if (depth === 0 && t.t === 'op' && t.v === sep) parts.push([]);
        else parts[parts.length - 1].push(t);
      }
      return parts;
    }

    static sub(toks, line, kind) {
      if (!toks.length) return null;
      const P = new Parser(toks.concat([{ t: 'eof', v: '<akhir>', line }]));
      const node = kind === 'init' && toks[0].t === 'type' ? P.declaration(false) : P.commaExpr();
      if (P.cur.t !== 'eof') throw new SyntaxErr(`Token tak terduga '${P.cur.v}' di header for`, P.cur.line);
      return node;
    }

    forStmt() {
      const line = this.eat('for').line;
      const toks = this.parenTokens();
      let parts = Parser.splitTop(toks, ';');
      if (parts.length === 1) parts = Parser.splitTop(toks, ',');
      if (parts.length !== 3) throw new SyntaxErr('Header for harus punya 3 bagian: inisialisasi; kondisi; update', line);
      const init = Parser.sub(parts[0], line, 'init');
      const test = Parser.sub(parts[1], line);
      const update = Parser.sub(parts[2], line);
      const body = this.statement();
      return { type: 'For', init, test, update, body, line };
    }

    whileStmt() {
      const line = this.eat('while').line;
      const test = this.condFromParen(line);
      const body = this.statement();
      return { type: 'While', test, body, line };
    }

    doStmt() {
      const line = this.eat('do').line;
      const body = this.statement();
      const wl = this.eat('while').line;
      const test = this.condFromParen(wl);
      this.opt(';');
      return { type: 'DoWhile', test, body, line, testLine: wl };
    }

    condFromParen(line) {
      const toks = this.parenTokens();
      if (!toks.length) throw new SyntaxErr('Kondisi kosong', line);
      return Parser.sub(toks, line);
    }

    ifStmt() {
      const line = this.eat('if').line;
      const test = this.condFromParen(line);
      const cons = this.statement();
      let alt = null;
      if (this.is('else')) { this.p++; alt = this.statement(); }
      return { type: 'If', test, cons, alt, line };
    }

    // ---- ekspresi ----
    expression() { return this.commaExpr(); }
    commaExpr() {
      const first = this.assign();
      if (!this.is(',')) return first;
      const exprs = [first];
      while (this.opt(',')) exprs.push(this.assign());
      return { type: 'Seq', exprs, line: first.line };
    }
    assign() {
      const left = this.ternary();
      const c = this.cur;
      if (c.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(c.v)) {
        if (!['Var', 'Index', 'Unary'].includes(left.type)) throw new SyntaxErr('Sisi kiri assignment tidak valid', c.line);
        this.p++;
        const value = this.assign();
        return { type: 'Assign', op: c.v, target: left, value, line: left.line };
      }
      return left;
    }
    ternary() {
      const test = this.logicOr();
      if (this.is('?')) {
        this.p++;
        const a = this.assign(); this.eat(':'); const b = this.assign();
        return { type: 'Cond', test, a, b, line: test.line };
      }
      return test;
    }
    logicOr() {
      let l = this.logicAnd();
      while (this.is('||') || this.is('|')) { this.p++; l = { type: 'Logical', op: '||', left: l, right: this.logicAnd(), line: l.line }; }
      return l;
    }
    logicAnd() {
      let l = this.equality();
      while (this.is('&&') || this.is('&')) { this.p++; l = { type: 'Logical', op: '&&', left: l, right: this.equality(), line: l.line }; }
      return l;
    }
    equality() {
      let l = this.relational();
      while (this.is('==') || this.is('!=')) { const op = this.cur.v; this.p++; l = { type: 'Binary', op, left: l, right: this.relational(), line: l.line }; }
      return l;
    }
    relational() {
      let l = this.additive();
      while (['<', '<=', '>', '>='].some(o => this.is(o))) { const op = this.cur.v; this.p++; l = { type: 'Binary', op, left: l, right: this.additive(), line: l.line }; }
      return l;
    }
    additive() {
      let l = this.mult();
      while (this.is('+') || this.is('-')) { const op = this.cur.v; this.p++; l = { type: 'Binary', op, left: l, right: this.mult(), line: l.line }; }
      return l;
    }
    mult() {
      let l = this.unary();
      while (this.is('*') || this.is('/') || this.is('%')) { const op = this.cur.v; this.p++; l = { type: 'Binary', op, left: l, right: this.unary(), line: l.line }; }
      return l;
    }
    unary() {
      const c = this.cur;
      if (c.t === 'op' && ['-', '+', '!', '&', '*'].includes(c.v)) {
        this.p++;
        return { type: 'Unary', op: c.v, arg: this.unary(), line: c.line };
      }
      if (c.t === 'op' && (c.v === '++' || c.v === '--')) {
        this.p++;
        const target = this.unary();
        return { type: 'Update', op: c.v, prefix: true, target, line: c.line };
      }
      return this.postfix();
    }
    postfix() {
      let e = this.primary();
      for (;;) {
        if (this.is('[')) {
          this.p++;
          const index = this.expression();
          this.eat(']');
          if (e.type !== 'Var') throw new SyntaxErr('Hanya array 1 dimensi yang didukung', e.line);
          e = { type: 'Index', name: e.name, index, line: e.line };
        } else if (this.is('(') && e.type === 'Var') {
          this.p++;
          const args = [];
          while (!this.is(')')) { args.push(this.assign()); if (!this.opt(',')) break; }
          this.eat(')');
          e = { type: 'Call', name: e.name, args, line: e.line };
        } else if (this.is('++') || this.is('--')) {
          const op = this.cur.v; this.p++;
          e = { type: 'Update', op, prefix: false, target: e, line: e.line };
        } else break;
      }
      return e;
    }
    primary() {
      const c = this.cur;
      if (c.t === 'num') { this.p++; return { type: 'Num', value: c.v, line: c.line }; }
      if (c.t === 'str') { this.p++; return { type: 'Str', value: c.v, line: c.line }; }
      if (c.t === 'id') { this.p++; return { type: 'Var', name: c.v, line: c.line }; }
      if (c.t === 'op' && c.v === '(') {
        this.p++;
        const e = this.expression();
        this.eat(')');
        return e;
      }
      throw new SyntaxErr(`Ekspresi tidak valid di dekat '${c.v}'`, c.line);
    }
  }

  function parse(src) {
    const toks = SA.tokenize(src);
    return new Parser(toks).program();
  }

  // Ubah ekspresi AST kembali menjadi teks kode (tanpa spasi berlebih).
  function exprStr(e) {
    if (!e) return '';
    switch (e.type) {
      case 'Num': return String(e.value);
      case 'Str': return JSON.stringify(e.value);
      case 'Var': return e.name;
      case 'Index': return `${e.name}[${exprStr(e.index)}]`;
      case 'Assign': return `${exprStr(e.target)}${e.op}${exprStr(e.value)}`;
      case 'Update': return e.prefix ? e.op + exprStr(e.target) : exprStr(e.target) + e.op;
      case 'Binary': case 'Logical': {
        const wrap = x => (x.type === 'Binary' || x.type === 'Logical') && prec(x.op) < prec(e.op) ? `(${exprStr(x)})` : exprStr(x);
        return `${wrap(e.left)}${e.op}${wrap(e.right)}`;
      }
      case 'Unary': return e.op + exprStr(e.arg);
      case 'Call': return `${e.name}(${e.args.map(exprStr).join(',')})`;
      case 'Seq': return e.exprs.map(exprStr).join(',');
      case 'Cond': return `${exprStr(e.test)}?${exprStr(e.a)}:${exprStr(e.b)}`;
      case 'Decl': return e.decls.map(d => d.name + (d.init ? '=' + exprStr(d.init) : '')).join(',');
      default: return '?';
    }
  }
  function prec(op) {
    return { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 }[op] || 0;
  }

  SA.parse = parse;
  SA.exprStr = exprStr;
  SA.REL_OPS = REL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
