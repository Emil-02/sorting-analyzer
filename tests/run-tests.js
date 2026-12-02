/* Uji mesin analisis: node tests/run-tests.js */
const path = require('path');
for (const f of ['lexer', 'parser', 'interpreter', 'polyfit', 'detector', 'analyzer', 'expr-check', 'generator', 'simulator']) {
  require(path.join(__dirname, '..', 'js', f + '.js'));
}
const SA = globalThis.SA;
const Pm = SA.poly;

let pass = 0, fail = 0;
function eq(name, got, exp) {
  if (got === exp) pass++;
  else { fail++; console.log(`✗ ${name}\n    hasil : ${got}\n    harap : ${exp}`); }
}
const polyOf = (str) => { const f = SA.parseFormula(str); return Pm.fit([1, 2, 3, 4, 5], [1, 2, 3, 4, 5].map(n => f(n))); };
const same = (p, str) => SA.checkFormula(str, p).ok;

const BOARD = {
  bubble: `for (i=0, i<=n-1, i++)
{ for (j=i+1; j<=n; j++)
  { if (A[j] > A[i])
    { t = A[j];
      A[j] = A[i];
      A[i] = t;
    }
  }
}`,
  selection: `for (i=0; i<=n-1; i++)
{ min = i
  for (j=i+1; j<=n; j++)
  { if (A[min] > A[j])
      min = j
  }
  t = A[i]
  A[i] = A[min]
  A[min] = t
}`,
  insertion: `for (i=1; i<n; i++)
{ k = A[i];
  j = i-1;
  while ((j>=0) && (A[j] > k))
  { A[j+1] = A[j];
    j = j-1;
  }
  A[j+1] = k;
}`
};

// --- kode papan, mode dosen ---
{
  const a = SA.analyze(BOARD.bubble, { mode: 'dosen', sampleN: 5 });
  eq('bubble papan: jenis', a.detection.type, 'bubble');
  eq('bubble papan: T literal', same(a.total, '4n(n+1)/2'), true);
  eq('bubble papan: T(5)', a.totalSample, 60);
  eq('bubble papan: alternatif = n(n-1)/2 + 3n(n-1)/2', same(a.alt.poly, 'n(n-1)/2 + 3n(n-1)/2'), true);
  eq('bubble papan: alternatif n=5', a.alt.sample, '40');
}
{
  const a = SA.analyze(BOARD.selection, { mode: 'dosen', sampleN: 5 });
  eq('selection papan: jenis', a.detection.type, 'selection');
  eq('selection papan: T literal', same(a.total, '2n(n+1)/2 + 4n'), true);
}
{
  const a = SA.analyze(BOARD.insertion, { mode: 'dosen', sampleN: 5 });
  eq('insertion papan: jenis', a.detection.type, 'insertion');
  eq('insertion papan: T', same(a.total, '3(n-1) + 4n(n-1)/2'), true);
  eq('insertion papan: T(5)', a.totalSample, 52);
  eq('insertion papan: tabel per iterasi', a.perIter.map(p => p.sum).join(','), '7,11,15,19');
  eq('insertion papan: while', a.rows.find(r => r.line === 4).deret.text, '2 + 4 + 6 + ... + 2(n - 1)');
  eq('insertion papan: tidak ada peringatan', a.warnings.length, 0);
}
{
  const a = SA.analyze(BOARD.insertion, { mode: 'lengkap', sampleN: 5 });
  // for: 1 init + n cek + (n-1) update = 2n ; while: (2i + 1) per i
  eq('insertion lengkap: header for', same(a.rows.find(r => r.line === 1).poly, '2n'), true);
  eq('insertion lengkap: while', same(a.rows.find(r => r.line === 4).poly, 'n(n-1) + (n-1)'), true);
}

// --- toleransi parser ---
{
  const fn = `void sort(int A[], int n) {
    int i, j;
    for (i = 0; i < n - 1; i++)
        for (j = 0; j < n - 1 - i; j++)
            if (A[j] > A[j + 1])
                swap(&A[j], &A[j + 1]);
  }
  int main() { int A[] = {3,1,2}; sort(A, 3); return 0; }`;
  const a = SA.analyze(fn, { mode: 'dosen', sampleN: 5 });
  eq('fungsi + swap(): jenis', a.detection.type, 'bubble');
  eq('fungsi + swap(): T', same(a.total, 'n(n-1)/2 + 3n(n-1)/2'), true);
}
{
  const dw = `for (i = 1; i < n; i++) { k = A[i]; j = i - 1; while (j >= 0 and A[j] > k) { A[j+1] = A[j]; j--; } A[j+1] = k; }`;
  const a = SA.analyze(dw, { mode: 'dosen', sampleN: 5 });
  eq('satu baris + and: T(5)', a.totalSample, 52);
}

// --- simulasi data nyata ---
{
  const r = SA.simulate(BOARD.insertion, [9, 6, 4, 3, 2], { mode: 'dosen' });
  eq('simulasi insertion: hasil terurut', r.arrays.A.join(' '), '2 3 4 6 9');
  eq('simulasi insertion: T', r.total, 52);
  eq('worst case insertion', SA.worstOrder(BOARD.insertion, [2, 3, 4, 6, 9], 'dosen').data.join(' '), '9 6 4 3 2');
}

// --- pengecek rumus ---
{
  const p = polyOf('2n^2 + n - 3');
  for (const s of ['4n(n-1)/2 + 3(n-1)', '2n²+n−3', 'T(n) = 4·n(n-1)/2+3(n-1)', '(n-1)(2n+3)', '2 n n + n - 3']) eq(`rumus setara: ${s}`, same(p, s), true);
  for (const s of ['2n^2 + n', 'n(n-1)/2']) eq(`rumus beda: ${s}`, same(p, s), false);
  eq('rumus error', !!SA.checkFormula('n(n', p).error, true);
}

// --- generator: semua varian terdeteksi benar & punya T(n) ---
for (const [type, vs] of Object.entries(SA.generator.VARIANTS)) for (const v of vs) for (const style of ['kr', 'allman']) for (const oneLineIf of [true, false]) {
  const code = SA.generator.render(v.build({ A: 'arr', t: 'temp', cmp: '<', m: 'kecil', mx: 'max', k: 'key', oneLineIf }), style).join('\n');
  for (const mode of ['dosen', 'lengkap']) {
    const a = SA.analyze(code, { mode, sampleN: 5 });
    eq(`generator ${v.id}/${style}/${mode}: jenis`, a.detection.type, type);
    eq(`generator ${v.id}/${style}/${mode}: polinomial`, !!a.total, true);
  }
}
for (let s = 1; s <= 200; s++) {
  const g = SA.generator.generate(s);
  eq(`generate(${s}) jenis`, SA.analyze(g.code, { mode: 'dosen', sampleN: g.nSample }).detection.type, g.type);
}

console.log(`\n${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
