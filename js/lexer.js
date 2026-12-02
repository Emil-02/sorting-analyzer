/* Tokenizer untuk subset bahasa mirip C (cukup untuk kode sorting). */
(function (G) {
  const SA = G.SA || (G.SA = {});

  const TYPE_WORDS = new Set([
    'int', 'long', 'short', 'float', 'double', 'char', 'unsigned', 'signed',
    'auto', 'var', 'let', 'const', 'bool', 'boolean', 'size_t', 'void',
    'static', 'register', 'integer'
  ]);
  const KEYWORDS = new Set(['for', 'while', 'if', 'else', 'do', 'break', 'continue', 'return']);
  const OPS = [
    '<<=', '>>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '<=', '>=', '==', '!=', '&&', '||',
    '<<', '>>', '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '(', ')', '[', ']',
    '{', '}', ';', ',', '?', ':', '.'
  ];

  class SyntaxErr extends Error {
    constructor(msg, line) {
      super(line ? `Baris ${line}: ${msg}` : msg);
      this.line = line;
    }
  }

  function normalize(src) {
    return src
      .replace(/\r\n?/g, '\n')
      .replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=')
      .replace(/[−–]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/\t/g, '    ');
  }

  function tokenize(src) {
    src = normalize(src);
    const toks = [];
    let i = 0, line = 1;
    const len = src.length;
    while (i < len) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      // preprocessor / komentar
      if (c === '#' ) { while (i < len && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < len && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') {
        i += 2;
        while (i < len && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; }
        i += 2; continue;
      }
      if (c === '"' || c === "'") {
        const q = c; let j = i + 1; let s = '';
        while (j < len && src[j] !== q && src[j] !== '\n') { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else s += src[j++]; }
        toks.push({ t: 'str', v: s, line });
        i = j + 1; continue;
      }
      if (/[0-9]/.test(c)) {
        let j = i; while (j < len && /[0-9.]/.test(src[j])) j++;
        toks.push({ t: 'num', v: Number(src.slice(i, j)), line });
        i = j; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        let j = i; while (j < len && /[A-Za-z0-9_]/.test(src[j])) j++;
        const w = src.slice(i, j);
        if (w === 'and') toks.push({ t: 'op', v: '&&', line });
        else if (w === 'or') toks.push({ t: 'op', v: '||', line });
        else if (w === 'not') toks.push({ t: 'op', v: '!', line });
        else if (KEYWORDS.has(w)) toks.push({ t: 'kw', v: w, line });
        else if (TYPE_WORDS.has(w)) toks.push({ t: 'type', v: w, line });
        else toks.push({ t: 'id', v: w, line });
        i = j; continue;
      }
      let matched = null;
      for (const op of OPS) { if (src.startsWith(op, i)) { matched = op; break; } }
      if (!matched) throw new SyntaxErr(`Karakter tidak dikenal '${c}'`, line);
      toks.push({ t: 'op', v: matched, line });
      i += matched.length;
    }
    toks.push({ t: 'eof', v: '<akhir>', line });
    return toks;
  }

  SA.tokenize = tokenize;
  SA.SyntaxErr = SyntaxErr;
})(typeof globalThis !== 'undefined' ? globalThis : this);
