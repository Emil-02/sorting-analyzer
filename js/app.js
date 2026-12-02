/* Penghubung UI: tab, analisis, simulasi, dan latihan. */
(function () {
  const SA = window.SA;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const Pm = SA.poly;

  const PRESETS = [
    { id: 'papan-bubble', name: 'Papan: Bubble Sort (A[i] vs A[j])', board: 'T = n(n−1)/2 + 3·n(n−1)/2', code:
`for (i = 0; i <= n-1; i++)
{   for (j = i+1; j <= n; j++)
    {   if (A[j] > A[i])
        {   t = A[j];
            A[j] = A[i];
            A[i] = t;
        }
    }
}` },
    { id: 'papan-selection', name: 'Papan: Selection Sort', board: 'T = 3(n−1) + 2·n(n+1)/2', code:
`for (i = 0; i <= n-1; i++)
{   min = i;
    for (j = i+1; j <= n; j++)
    {   if (A[min] > A[j])
            min = j;
    }
    t = A[i];
    A[i] = A[min];
    A[min] = t;
}` },
    { id: 'papan-insertion', name: 'Papan: Insertion Sort', board: 'per iterasi: 2 + 2i + 2i + 1  (i=1: 2+2+2+1, i=2: 2+4+4+1, ...)', code:
`for (i = 1; i < n; i++)
{   k = A[i];
    j = i - 1;
    while ((j >= 0) && (A[j] > k))
    {   A[j+1] = A[j];
        j = j - 1;
    }
    A[j+1] = k;
}` },
    { id: 'bubble-bersih', name: 'Bubble Sort varian papan (batas di dalam array)', code:
`for (i = 0; i < n - 1; i++)
{   for (j = i + 1; j < n; j++)
    {   if (A[j] < A[i])
        {   t = A[j];
            A[j] = A[i];
            A[i] = t;
        }
    }
}` },
    { id: 'bubble-klasik', name: 'Bubble Sort klasik (elemen bersebelahan)', code:
`for (i = 0; i < n - 1; i++)
{   for (j = 0; j < n - 1 - i; j++)
    {   if (A[j] > A[j + 1])
        {   t = A[j];
            A[j] = A[j + 1];
            A[j + 1] = t;
        }
    }
}` },
    { id: 'selection-bersih', name: 'Selection Sort (batas di dalam array)', code:
`for (i = 0; i < n - 1; i++)
{   min = i;
    for (j = i + 1; j < n; j++)
    {   if (A[j] < A[min])
            min = j;
    }
    t = A[i];
    A[i] = A[min];
    A[min] = t;
}` },
    { id: 'insertion-fungsi', name: 'Insertion Sort dalam fungsi C', code:
`void insertionSort(int A[], int n)
{
    int i, j, key;
    for (i = 1; i < n; i++)
    {
        key = A[i];
        j = i - 1;
        while (j >= 0 && A[j] > key)
        {
            A[j + 1] = A[j];
            j--;
        }
        A[j + 1] = key;
    }
}` },
    { id: 'bubble-swap', name: 'Bubble Sort memakai fungsi swap()', code:
`for (i = 0; i < n - 1; i++)
    for (j = 0; j < n - 1 - i; j++)
        if (A[j] > A[j + 1])
            swap(&A[j], &A[j + 1]);` }
  ];

  let mode = localStorage.getItem('sa-mode') || 'dosen';
  $('#mode').value = mode;

  // ---------- util ----------
  function setupEditor(ta, gutter) {
    const upd = () => {
      const n = ta.value.split('\n').length;
      gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
      gutter.scrollTop = ta.scrollTop;
    };
    ta.addEventListener('input', upd);
    ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = ta.selectionStart;
        ta.setRangeText('    ', s, ta.selectionEnd, 'end');
        upd();
      }
    });
    return upd;
  }
  function parseData(str) {
    const parts = str.split(/[\s,;]+/).filter(Boolean);
    const nums = parts.map(Number);
    if (!nums.length) throw new Error('Data kosong');
    if (nums.some(x => !Number.isFinite(x))) throw new Error('Data harus berupa angka, dipisahkan spasi');
    if (nums.length > 15) throw new Error('Maksimal 15 elemen agar simulasi tetap terbaca');
    return nums;
  }
  function fillPresets(sel) {
    sel.innerHTML = PRESETS.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('') + '<option value="">— kode sendiri —</option>';
  }
  const presetById = id => PRESETS.find(p => p.id === id);

  // ---------- tab ----------
  document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  function showTab(name) {
    document.querySelectorAll('nav button').forEach(x => x.classList.toggle('active', x.dataset.tab === name));
    document.querySelectorAll('section.tab').forEach(x => x.classList.toggle('active', x.id === 'tab-' + name));
    history.replaceState(null, '', '#' + name);
    if (name === 'latihan' && !prac.g) newProblem();
  }

  $('#mode').addEventListener('change', () => {
    mode = $('#mode').value;
    localStorage.setItem('sa-mode', mode);
    if (lastAnalysisCode != null) runAnalysis();
    if (sim.run) loadSim();
    if (prac.g) { prac.a = SA.analyze(prac.g.code, { mode, sampleN: prac.g.nSample }); renderProblem(); }
  });

  // ---------- render analisis ----------
  function srcWidth(lines) { return (Math.max(20, ...lines.map(l => l.length)) + 3) + 'ch'; }
  function iterSumStr(vals) { return vals.filter(v => v).join(' + ') || '0'; }

  function gridHTML(labels, inner, n) {
    const cols = Math.max(n, ...inner, 1);
    let h = `<div class="tgrid" style="grid-template-columns:auto repeat(${cols}, 22px)">`;
    inner.forEach((cnt, r) => {
      h += `<div class="lab">${esc(labels[r] || '')}</div>`;
      for (let c = 0; c < cols; c++) h += `<div class="${c < cnt ? 'on' : ''}">${c < cnt ? c + 1 : ''}</div>`;
    });
    return h + '</div>';
  }

  function renderAnalysis(a, opts = {}) {
    const n = a.sampleN;
    const d = a.detection;
    const preset = opts.preset;
    const rowBy = {};
    a.rows.forEach(r => { rowBy[r.line] = r; });
    let h = '';

    h += `<div class="card"><h2>1. Jenis algoritma</h2>
      <div class="row"><span class="badge ${d.type ? 'ok' : 'bad'}" style="font-size:1rem">${esc(d.name)}</span>
      <span class="muted">tingkat keyakinan</span><span class="conf"><div style="width:${Math.round(d.confidence * 100)}%"></div></span></div>
      <ul>${d.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul></div>`;

    if (a.warnings.length) {
      h += `<div class="card"><h2>⚠️ Catatan</h2>${a.warnings.map(w => `<div class="note">${esc(w)}</div>`).join('')}</div>`;
    }

    // kode beranotasi
    h += `<div class="card"><h2>2. Jumlah eksekusi tiap baris <span class="muted">(${mode === 'dosen' ? 'Mode Dosen' : 'Mode Lengkap'}, worst case)</span></h2><div class="codeview" style="--srcw:${srcWidth(a.srcLines)}">`;
    a.srcLines.forEach((src, i) => {
      const r = rowBy[i + 1];
      const ann = r ? `→ <b>${esc(r.nice || '?')}</b> <span class="muted">(n=${n}: ${r.sample})</span>` : '';
      h += `<div class="ln"><span class="no">${i + 1}</span><span class="src">${esc(src)}</span><span class="ann">${ann}</span></div>`;
    });
    h += `</div>`;
    if (mode === 'dosen') h += `<p class="muted">Header <code>for</code> tidak dihitung pada Mode Dosen. Kondisi <code>while</code> dihitung per perbandingan setiap kali badan loop dijalankan.</p>`;

    h += `<h3>Rincian per baris</h3><div class="scroll"><table><tr><th>Baris</th><th>Kode</th><th>Eksekusi tiap iterasi loop luar (deret)</th><th>Penjumlahan deret</th><th>Jumlah</th><th class="num">n=${n}</th></tr>`;
    a.rows.forEach(r => {
      const deret = r.deret ? esc(r.deret.text) : '<span class="muted">di luar iterasi / bukan deret</span>';
      const sum = r.deret ? `${esc(r.deret.sumStep)}<br>= <span class="formula">${esc(r.nice)}</span>` : (r.nice ? `<span class="formula">${esc(r.nice)}</span>` : '—');
      h += `<tr><td class="num">${r.line}</td><td><code>${esc(r.code)}</code></td><td class="mono">${deret}</td><td class="mono">${sum}</td><td><span class="formula">${esc(r.nice || 'tidak polinomial')}</span></td><td class="num">${r.sample}</td></tr>`;
    });
    h += `</table></div></div>`;

    // tabel per iterasi
    if (a.perIter.length) {
      const cols = a.perIterOrder;
      h += `<div class="card"><h2>3. Perhitungan per iterasi (n = ${n}, worst case: setiap kondisi data bernilai benar)</h2><div class="scroll"><table><tr><th>Iterasi</th>${cols.map(l => `<th class="num" title="${esc(a.srcLines[l - 1].trim())}">baris ${l}</th>`).join('')}<th>Penjumlahan</th><th class="num">Jumlah</th></tr>`;
      a.perIter.forEach(it => {
        h += `<tr><td class="mono">${esc(it.label)}</td>${it.vals.map(v => `<td class="num">${v}</td>`).join('')}<td class="mono">${esc(iterSumStr(it.vals))} = ${it.sum}</td><td class="num"><b>${it.sum}</b></td></tr>`;
      });
      const outsideTotal = a.outsideLines.reduce((s, l) => s + a.outside[l], 0);
      if (outsideTotal) h += `<tr><td colspan="${cols.length + 2}">Di luar badan loop luar (header for luar: baris ${a.outsideLines.join(', ')})</td><td class="num"><b>${outsideTotal}</b></td></tr>`;
      const sumAll = a.perIter.reduce((s, it) => s + it.sum, 0) + outsideTotal;
      h += `<tr><td colspan="${cols.length + 2}"><b>Total T(${n})</b> = ${esc(a.perIter.map(it => it.sum).concat(outsideTotal ? [outsideTotal] : []).join(' + '))}</td><td class="num"><b>${sumAll}</b></td></tr>`;
      h += `</table></div>`;
      if (a.innerPerIter.some(x => x)) {
        h += `<h3>Grid eksekusi loop dalam</h3><p class="muted">Baris = iterasi loop luar, kotak terarsir = berapa kali loop dalam berjalan. Bentuk segitiga ini yang menghasilkan rumus n(n−1)/2 atau n(n+1)/2.</p>`;
        h += gridHTML(a.perIter.map(p => p.label), a.innerPerIter, n);
      }
      h += `</div>`;
    }

    // penurunan T(n)
    if (a.steps) {
      h += `<div class="card"><h2>4. Penurunan T(n)</h2><ol class="steps">`;
      a.steps.forEach(s => { h += `<li><div class="lbl">${esc(s.label)}</div><div class="ex">${esc(s.expr)}</div></li>`; });
      h += `</ol><div class="okbox" style="margin-top:12px"><b>Jawaban akhir:</b> <span class="mono">T(n) = ${esc(a.totalNice)} = ${esc(a.totalExpanded)}</span>, kompleksitas <b>${esc(a.bigO)}</b>; untuk n = ${n}, T = <b>${a.totalSample}</b>.</div></div>`;
    } else {
      h += `<div class="card"><h2>4. Penurunan T(n)</h2><div class="err">Jumlah eksekusi tidak membentuk polinomial dalam n (mungkin bergantung pada isi data atau ada break). Untuk n = ${n}, T = ${a.totalSample}.</div></div>`;
    }

    if (a.alt || (preset && preset.board)) {
      h += `<div class="card"><h2>5. Perbandingan dengan konvensi papan</h2>`;
      if (preset && preset.board) h += `<p>Rumus yang terbaca di papan: <span class="formula">${esc(preset.board)}</span></p>`;
      if (a.alt) {
        h += `<div class="info">Kode ini mengakses <code>A[n]</code>, padahal dengan n elemen indeks hanya 0..n−1. Ada dua cara membacanya:
          <ol><li><b>Literal</b> (n = jumlah elemen, loop sampai A[n]): <span class="formula">T(n) = ${esc(a.totalNice)}</span> → n=${n}: ${a.totalSample}</li>
          <li><b>n pada kode = indeks terakhir</b> (setara loop <code>i &lt; n−1</code>, <code>j &lt; n</code>): <span class="formula">T(n) = ${esc(a.alt.nice)}</span> = ${esc(a.alt.expanded)} → n=${n}: ${a.alt.sample}</li></ol></div>`;
        h += `<table><tr><th>Baris</th><th>Literal</th><th>n = indeks terakhir</th></tr>${a.alt.rows.map(r => `<tr><td class="num">${r.line}</td><td class="mono">${esc(rowBy[r.line].nice)}</td><td class="mono">${esc(r.nice)}</td></tr>`).join('')}</table>`;
      }
      h += `<p class="muted">Pastikan konvensi yang dipakai dosen saat UTS. Langkah dan cara berpikirnya sama, yang berbeda hanya batas deretnya.</p></div>`;
    }
    return h;
  }

  // ---------- tab analisis ----------
  const aCode = $('#a-code');
  const aUpd = setupEditor(aCode, $('#a-gutter'));
  fillPresets($('#a-preset'));
  let lastAnalysisCode = null;
  function loadPreset(sel, ta, upd) {
    const p = presetById(sel.value);
    if (p) { ta.value = p.code; upd(); }
  }
  $('#a-preset').addEventListener('change', () => { loadPreset($('#a-preset'), aCode, aUpd); runAnalysis(); });
  aCode.addEventListener('input', () => { $('#a-preset').value = ''; });
  $('#a-run').addEventListener('click', runAnalysis);
  function runAnalysis() {
    const out = $('#a-out');
    try {
      const data = parseData($('#a-data').value);
      const code = aCode.value;
      if (!code.trim()) throw new Error('Kode masih kosong');
      lastAnalysisCode = code;
      const a = SA.analyze(code, { mode, sampleN: data.length });
      out.innerHTML = renderAnalysis(a, { preset: presetById($('#a-preset').value) });
    } catch (e) {
      out.innerHTML = `<div class="card"><div class="err">${esc(e.message)}</div></div>`;
    }
  }
  $('#a-to-sim').addEventListener('click', () => {
    sCode.value = aCode.value; sUpd();
    $('#s-preset').value = $('#a-preset').value;
    $('#s-data').value = $('#a-data').value;
    showTab('simulasi');
    loadSim();
    scrollToCtrl();
  });

  // ---------- tab simulasi ----------
  const sCode = $('#s-code');
  const sUpd = setupEditor(sCode, $('#s-gutter'));
  fillPresets($('#s-preset'));
  const sim = { run: null, idx: 0, timer: null, n: 0, idxVars: new Set(), arr: null };
  $('#s-preset').addEventListener('change', () => { loadPreset($('#s-preset'), sCode, sUpd); loadSim(); });
  sCode.addEventListener('input', () => { $('#s-preset').value = ''; });
  const scrollToCtrl = () => { if (window.innerWidth < 960 && sim.run) $('#s-ctrl').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('#s-load').addEventListener('click', () => { loadSim(); scrollToCtrl(); });
  $('#s-force').addEventListener('change', loadSim);
  $('#s-worst').addEventListener('click', () => {
    try {
      const vals = parseData($('#s-data').value);
      const w = SA.worstOrder(sCode.value, vals, mode);
      $('#s-data').value = w.data.join(' ');
      loadSim();
      scrollToCtrl();
      $('#s-msg').innerHTML = `<div class="okbox">Susunan worst case untuk kode ini: <b>${esc(w.data.join(' '))}</b> (T = ${w.total}).${vals.length > 7 ? ' (n &gt; 7: hanya urut naik/turun yang dicoba)' : ''}</div>`;
    } catch (e) { $('#s-msg').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  });

  function indexVars(ast) {
    const set = new Set();
    (function w(x, inIdx) {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(y => w(y, inIdx)); return; }
      if (x.type === 'Var' && inIdx) set.add(x.name);
      for (const k of Object.keys(x)) if (k !== 'line' && typeof x[k] === 'object') w(x[k], inIdx || (x.type === 'Index' && k === 'index'));
    })(ast, false);
    return set;
  }

  function loadSim() {
    stopPlay();
    $('#s-msg').innerHTML = '';
    try {
      const data = parseData($('#s-data').value);
      const run = SA.simulate(sCode.value, data, { mode, forceWorst: $('#s-force').checked });
      sim.run = run; sim.idx = 0; sim.n = data.length;
      sim.idxVars = indexVars(SA.parse(sCode.value));
      sim.arr = run.arrayOrder[0] || null;
      sim.lines = sCode.value.replace(/\r\n?/g, '\n').split('\n');
      $('#s-scrub').max = run.trace.length - 1;
      if (run.warnings.length) $('#s-msg').innerHTML = run.warnings.map(w => `<div class="note">${esc(w)}</div>`).join('');
      renderIterTable();
      renderStep();
    } catch (e) {
      sim.run = null;
      $('#s-msg').innerHTML = `<div class="err">${esc(e.message)}</div>`;
    }
  }

  function renderIterTable() {
    const r = sim.run;
    if (!r.perIter.length) { $('#s-iter').innerHTML = '<p class="muted">Tidak ada loop.</p>'; $('#s-grid').innerHTML = ''; return; }
    const lines = [...new Set(r.perIter.flatMap(it => Object.keys(it.buckets).map(Number)))].sort((x, y) => x - y);
    let h = `<table><tr><th>Iterasi</th>${lines.map(l => `<th class="num" title="${esc((sim.lines[l - 1] || '').trim())}">baris ${l}</th>`).join('')}<th>Penjumlahan</th><th class="num">Jumlah</th></tr>`;
    r.perIter.forEach((it, k) => {
      const vals = lines.map(l => it.buckets[l] || 0);
      const s = vals.reduce((x, y) => x + y, 0);
      h += `<tr data-k="${k}"><td class="mono">${esc(it.label)}</td>${vals.map(v => `<td class="num">${v}</td>`).join('')}<td class="mono">${esc(iterSumStr(vals))}</td><td class="num"><b>${s}</b></td></tr>`;
    });
    const outside = Object.values(r.outside).reduce((x, y) => x + y, 0);
    if (outside) h += `<tr><td colspan="${lines.length + 2}">Di luar badan loop luar</td><td class="num"><b>${outside}</b></td></tr>`;
    h += `<tr><td colspan="${lines.length + 2}"><b>Total T</b></td><td class="num"><b>${r.total}</b></td></tr></table>`;
    $('#s-iter').innerHTML = h;
    $('#s-grid').innerHTML = r.innerPerIter.some(x => x) ? gridHTML(r.perIter.map(p => p.label), r.innerPerIter, sim.n) : '<p class="muted">Tidak ada loop dalam.</p>';
  }

  function describe(st, prev) {
    const added = [];
    for (const [l, c] of Object.entries(st.counts)) {
      const before = prev ? (prev.counts[l] || 0) : 0;
      if (c > before) added.push(`+${c - before} di baris ${l}`);
    }
    const plus = added.length ? ` <span class="muted">(${added.join(', ')})</span>` : (st.kind !== 'start' && st.kind !== 'end' ? ' <span class="muted">(tidak dihitung)</span>' : '');
    switch (st.kind) {
      case 'start': return `Mulai. n = ${sim.n}.`;
      case 'end': return `Selesai ✅. Hasil akhir: <b>${esc((st.arrays[sim.arr] || []).map(v => v === undefined ? '?' : v).join(' '))}</b>. Total T = <b>${st.total}</b>.`;
      case 'init': return `Inisialisasi loop: <code>${esc(st.info)}</code>${plus}`;
      case 'update': return `Update loop: <code>${esc(st.info)}</code>${plus}`;
      case 'cond': {
        const c = st.info;
        let detail = '';
        if (st.cmp && st.cmp.data) detail = ` — perbandingan data: <code>${esc(st.cmp.left === undefined ? '?' : st.cmp.left)} ${esc(st.cmp.expr.match(/<=|>=|==|!=|<|>/)[0])} ${esc(st.cmp.right === undefined ? '?' : st.cmp.right)}</code>`;
        return `Cek kondisi <code>${esc(c.expr)}</code> → ${c.truth ? '<span class="t">BENAR</span>' : '<span class="f">SALAH</span>'}${c.forced ? ' <span class="badge">dipaksa benar (worst case)</span>' : ''}${detail}${plus}`;
      }
      default: return `Eksekusi <code>${esc(st.info)}</code>${plus}`;
    }
  }

  function renderStep() {
    const r = sim.run;
    if (!r) return;
    const st = r.trace[sim.idx];
    const prev = sim.idx > 0 ? r.trace[sim.idx - 1] : null;
    $('#s-pos').textContent = `Langkah ${sim.idx} / ${r.trace.length - 1}`;
    $('#s-scrub').value = sim.idx;
    $('#s-T').textContent = st.total;
    $('#s-status').innerHTML = describe(st, prev);

    // kode
    let h = '';
    sim.lines.forEach((src, i) => {
      const c = st.counts[i + 1];
      h += `<div class="ln${st.line === i + 1 ? ' hl' : ''}"><span class="no">${i + 1}</span><span class="src">${esc(src)}</span><span class="ann">${c ? `<span class="cnt">${c}x</span>` : ''}</span></div>`;
    });
    $('#s-codeview').innerHTML = h;
    $('#s-codeview').style.setProperty('--srcw', srcWidth(sim.lines));

    // array
    const arr = sim.arr ? (st.arrays[sim.arr] || []) : [];
    const len = Math.max(arr.length, sim.n);
    const nums = arr.filter(v => typeof v === 'number');
    const maxV = Math.max(1, ...nums.map(Math.abs));
    const reads = new Set(st.reads.filter(x => x.arr === sim.arr).map(x => x.idx));
    const writes = new Set(st.writes.filter(x => x.arr === sim.arr).map(x => x.idx));
    const ptr = {};
    for (const [k, v] of Object.entries(st.vars)) {
      if (sim.idxVars.has(k) && Number.isInteger(v) && v >= -1 && v <= len) (ptr[v] = ptr[v] || []).push(k);
    }
    let b = '';
    for (let i = 0; i < len; i++) {
      const v = arr[i];
      const hgt = typeof v === 'number' ? 20 + 140 * Math.abs(v) / maxV : 24;
      const cls = ['bar', reads.has(i) ? 'read' : '', writes.has(i) ? 'write' : '', i >= sim.n ? 'oob' : ''].join(' ');
      b += `<div class="${cls}"><div class="b" style="height:${hgt}px">${v === undefined ? '?' : esc(v)}</div><div class="idx">[${i}]</div><div class="ptr">${esc((ptr[i] || []).join(','))}</div></div>`;
    }
    if (ptr[-1]) b = `<div class="bar"><div class="b" style="height:0;background:none"></div><div class="idx">[-1]</div><div class="ptr">${esc(ptr[-1].join(','))}</div></div>` + b;
    $('#s-bars').innerHTML = b || '<span class="muted">Belum ada array.</span>';
    $('#s-vars').innerHTML = Object.entries(st.vars).map(([k, v]) => `<span>${esc(k)} = ${v === undefined ? '?' : esc(v)}</span>`).join('');

    document.querySelectorAll('#s-iter tr[data-k]').forEach(tr => tr.classList.toggle('cur', +tr.dataset.k === st.iter));
  }

  function go(i) {
    if (!sim.run) return;
    sim.idx = Math.max(0, Math.min(sim.run.trace.length - 1, i));
    renderStep();
  }
  function stopPlay() { if (sim.timer) { clearInterval(sim.timer); sim.timer = null; } $('#s-play').textContent = '▶ Putar'; }
  function startPlay() {
    if (!sim.run) loadSim();
    if (!sim.run) return;
    if (sim.idx >= sim.run.trace.length - 1) go(0);
    const ms = 1100 - 100 * +$('#s-speed').value;
    $('#s-play').textContent = '⏸ Jeda';
    sim.timer = setInterval(() => {
      if (sim.idx >= sim.run.trace.length - 1) { stopPlay(); return; }
      go(sim.idx + 1);
    }, ms);
  }
  $('#s-play').addEventListener('click', () => (sim.timer ? stopPlay() : startPlay()));
  $('#s-speed').addEventListener('input', () => { if (sim.timer) { stopPlay(); startPlay(); } });
  $('#s-first').addEventListener('click', () => { stopPlay(); go(0); });
  $('#s-last').addEventListener('click', () => { stopPlay(); go(Infinity); });
  $('#s-prev').addEventListener('click', () => { stopPlay(); go(sim.idx - 1); });
  $('#s-next').addEventListener('click', () => { stopPlay(); go(sim.idx + 1); });
  $('#s-scrub').addEventListener('input', e => { stopPlay(); go(+e.target.value); });

  // ---------- tab latihan ----------
  const prac = { g: null, a: null, checked: false };
  const TYPE_NAMES = { bubble: 'Bubble Sort', selection: 'Selection Sort', insertion: 'Insertion Sort' };
  $('#l-new').addEventListener('click', newProblem);

  function newProblem() {
    const seed = (Math.random() * 2 ** 31) | 0;
    prac.g = SA.generator.generate(seed, $('#l-type').value || undefined);
    prac.a = SA.analyze(prac.g.code, { mode, sampleN: prac.g.nSample });
    prac.checked = false;
    renderProblem(true);
  }

  function renderProblem(fresh) {
    const g = prac.g, a = prac.a;
    const old = {};
    if (!fresh) document.querySelectorAll('#l-area [data-key]').forEach(el => { old[el.dataset.key] = el.value; });
    const lines = g.code.split('\n');
    let h = `<div class="card"><h2>Soal</h2>
      <p>Perhatikan potongan program berikut. Array <code>${esc((g.code.match(/([A-Za-z_]\w*)\s*\[/) || [0, 'A'])[1])}</code> berisi <b>n</b> elemen dengan susunan <b>worst case</b>.
      Dengan aturan <b>${mode === 'dosen' ? 'Mode Dosen' : 'Mode Lengkap'}</b>, tentukan:</p>
      <ol><li>Algoritma apa yang digunakan?</li><li>Berapa kali setiap baris dieksekusi (dalam n)?${mode === 'dosen' ? ' <span class="muted">(Mode Dosen: header <code>for</code> tidak dihitung, isi 0)</span>' : ''}</li><li>Rumus T(n)!</li><li>Nilai T jika n = ${g.nSample}!</li></ol>
      <label>1. Jenis algoritma</label>
      <select data-key="type" style="max-width:320px"><option value="">— pilih —</option>${Object.entries(TYPE_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <label>2. Jumlah eksekusi tiap baris</label>
      <div class="scroll"><table class="ans-table"><tr><th class="num">Baris</th><th>Kode</th><th style="width:34%">Jumlah eksekusi (rumus dalam n)</th></tr>`;
    lines.forEach((src, i) => {
      const hasCode = /[A-Za-z0-9]/.test(src);
      h += `<tr><td class="num">${i + 1}</td><td><code style="white-space:pre">${esc(src)}</code></td><td>${hasCode ? `<input type="text" class="ans-input" data-key="L${i + 1}" placeholder="mis. n(n-1)/2"><div class="key" id="key-L${i + 1}"></div>` : '<span class="muted">—</span>'}</td></tr>`;
    });
    h += `</table></div>
      <div class="row" style="align-items:flex-start;gap:16px">
        <div style="flex:1 1 300px"><label>3. T(n) =</label><input type="text" class="ans-input" data-key="T" placeholder="mis. 4n(n-1)/2 + 3(n-1)"><div class="key" id="key-T"></div></div>
        <div style="flex:0 1 200px"><label>4. T(${g.nSample}) =</label><input type="number" class="ans-input" data-key="Tn"><div class="key" id="key-Tn"></div></div>
      </div>
      <div class="row" style="margin-top:14px">
        <button class="btn" id="l-check">Periksa jawaban</button>
        <button class="btn sec" id="l-show">Lihat pembahasan</button>
        <button class="btn ghost" id="l-sim">Simulasikan soal ini ▶</button>
      </div>
      <div id="l-result"></div></div><div id="l-pembahasan"></div>`;
    $('#l-area').innerHTML = h;
    document.querySelectorAll('#l-area [data-key]').forEach(el => { if (old[el.dataset.key] != null) el.value = old[el.dataset.key]; });
    $('#l-check').addEventListener('click', checkAnswers);
    $('#l-show').addEventListener('click', () => {
      $('#l-pembahasan').innerHTML = `<div class="card"><h2>Pembahasan</h2><p class="muted">Varian soal: ${esc(g.desc)}</p></div>` + renderAnalysis(a);
      $('#l-pembahasan').scrollIntoView({ behavior: 'smooth' });
    });
    $('#l-sim').addEventListener('click', () => {
      sCode.value = g.code; sUpd();
      $('#s-preset').value = '';
      $('#s-data').value = SA.worstOrder(g.code, SA.descArray(g.nSample), mode).data.join(' ');
      showTab('simulasi');
      loadSim();
    });
    if (prac.checked) checkAnswers();
  }

  function mark(el, ok, keyId, keyText) {
    el.classList.remove('ok', 'bad');
    el.classList.add(ok ? 'ok' : 'bad');
    const k = document.getElementById(keyId);
    if (k) k.textContent = ok ? '✓ benar' : `✗ kunci: ${keyText}`;
  }

  function checkAnswers() {
    const g = prac.g, a = prac.a;
    prac.checked = true;
    const zero = Pm.P(0);
    const rowBy = {};
    a.rows.forEach(r => { rowBy[r.line] = r; });
    let score = 0;

    const typeSel = document.querySelector('#l-area [data-key="type"]');
    const typeOk = typeSel.value === g.type;
    typeSel.style.borderColor = typeOk ? 'var(--ok)' : 'var(--bad)';
    if (typeOk) score += 15;

    const inputs = [...document.querySelectorAll('#l-area input[data-key^="L"]')];
    let lineOk = 0;
    inputs.forEach(el => {
      const line = +el.dataset.key.slice(1);
      const r = rowBy[line];
      const poly = r && r.poly ? r.poly : zero;
      const ans = el.value.trim() || '0';
      const res = SA.checkFormula(ans, poly);
      if (res.ok) lineOk++;
      mark(el, res.ok, 'key-' + el.dataset.key, (r && r.nice ? r.nice : '0') + (res.error ? ` (${res.error})` : ''));
    });
    score += inputs.length ? Math.round(45 * lineOk / inputs.length) : 45;

    const tEl = document.querySelector('#l-area [data-key="T"]');
    const tRes = a.total ? SA.checkFormula(tEl.value.trim() || 'x', a.total) : { ok: false };
    mark(tEl, tRes.ok, 'key-T', `${a.totalNice} = ${a.totalExpanded}` + (tRes.error && tEl.value.trim() ? ` (${tRes.error})` : ''));
    if (tRes.ok) score += 25;

    const nEl = document.querySelector('#l-area [data-key="Tn"]');
    const nOk = nEl.value !== '' && +nEl.value === a.totalSample;
    mark(nEl, nOk, 'key-Tn', String(a.totalSample));
    if (nOk) score += 15;

    const msg = score === 100 ? 'Sempurna! 🎉' : score >= 70 ? 'Bagus, tinggal sedikit lagi.' : 'Pelajari pembahasannya, lalu coba soal baru.';
    $('#l-result').innerHTML = `<div class="${score >= 70 ? 'okbox' : 'note'}" style="margin-top:12px">
      <span class="score">${score}/100</span> — ${msg}<br>
      <span class="muted">Jenis: ${typeOk ? '✓' : '✗ (' + TYPE_NAMES[g.type] + ')'} · Baris benar: ${lineOk}/${inputs.length} · T(n): ${tRes.ok ? '✓' : '✗'} · T(${g.nSample}): ${nOk ? '✓' : '✗'}</span></div>`;
  }

  // ---------- awal ----------
  aCode.value = PRESETS[0].code; aUpd();
  sCode.value = PRESETS[2].code; sUpd();
  $('#s-preset').value = PRESETS[2].id;
  runAnalysis();
  loadSim();
  const startTab = location.hash.replace('#', '');
  if (['materi', 'analisis', 'simulasi', 'latihan'].includes(startTab)) showTab(startTab);
})();
