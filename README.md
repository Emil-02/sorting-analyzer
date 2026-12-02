# Belajar Analisis Algoritma Sorting

Web app untuk belajar menghitung **jumlah eksekusi tiap baris** dan **T(n) worst case** pada
Bubble Sort, Selection Sort, dan Insertion Sort, sesuai materi kuliah/UTS.

🌐 **Buka online:** https://emil-02.github.io/sorting-analyzer/

## Cara pakai

- **Di HP / laptop:** buka link di atas. Tampilan menyesuaikan layar HP.
- **Pasang seperti aplikasi (bisa offline):**
  - Android (Chrome): menu ⋮ → *Tambahkan ke layar utama* / *Instal aplikasi*.
  - iPhone (Safari): tombol Bagikan → *Tambah ke Layar Utama*.
  - Setelah dibuka sekali, aplikasi tetap bisa dipakai tanpa internet.
- **Tanpa internet sama sekali:** buka `index.html` langsung dari folder ini (klik dua kali).

| Tab | Isi |
|-----|-----|
| 📘 Materi | Aturan menghitung, rumus deret, langkah menjawab soal UTS, dan pembahasan ketiga algoritma |
| 🔍 Analisis Kode | Tempel kode apa saja (atau pilih kode dari papan). Hasilnya: jenis algoritma, eksekusi tiap baris dalam bentuk deret dan rumus, tabel per iterasi, grid segitiga, penurunan T(n), O(n²), dan nilai T untuk n tertentu |
| ▶️ Simulasi | Jalankan kode langkah demi langkah dengan data nyata (mis. `9 6 4 3 2`), lengkap dengan highlight baris, animasi array, dan penghitung T |
| 📝 Latihan UTS | Soal acak dari variasi ketiga algoritma. Jawaban diperiksa otomatis (rumus dicek secara aljabar), diberi skor, dan disertai pembahasan lengkap |

Aturan hitung dipilih di kanan atas:

- **Mode Dosen** (seperti di papan): setiap assignment dan perbandingan dihitung 1x, header `for` tidak dihitung,
  swap = 3x, dan `while ((j>=0) && (A[j]>k))` = 2x setiap kali badan loop dijalankan.
- **Mode Lengkap**: header `for` juga dihitung (inisialisasi, setiap cek, setiap `i++`), begitu pula cek terakhir yang gagal.

Bisa juga langsung membuka tab tertentu, misalnya `index.html#latihan`.

## Cara kerja singkat

1. Kode di-parse menjadi AST (subset C yang toleran: titik koma opsional, `for (i=0, i<n, i++)`, fungsi, dan `swap()`).
2. Kode dijalankan untuk n = 5..12 dengan semua perbandingan data dipaksa **benar** (worst case), lalu setiap baris dihitung.
3. Dari hasil hitungan itu dicari polinomial eksaknya, kemudian ditampilkan dalam bentuk `n(n-1)/2`, `n(n+1)/2`, deret, dan seterusnya.

## Uji

```
node tests/run-tests.js
```
