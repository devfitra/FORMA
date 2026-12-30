# FORMA — Workout Tracker

Vanilla TypeScript + Vite + Supabase/PostgreSQL, dibangun berdasarkan SKPL FORMA v1.0.

## Menjalankan di komputer
Butuh Node.js 22 atau lebih baru.

    npm install
    npm run dev      # buka alamat yang tampil (biasanya http://localhost:5173)

Tanpa konfigurasi, aplikasi berjalan dalam **Mode Demo**: akun dan data hanya tersimpan di browser.

## Supaya bisa dipakai banyak orang
1. Buat proyek di https://supabase.com.
2. SQL Editor: tempel seluruh isi `supabase/migrations/0001_forma.sql`, lalu jalankan sekali.
3. Salin `.env.example` menjadi `.env`, isi Project URL dan anon key.
   Jangan pernah memakai `service_role` key di aplikasi.
4. Authentication > URL Configuration: isi Site URL dengan alamat aplikasimu.
5. Uji dengan `npm run dev`: daftar dua akun, pastikan datanya terpisah.
6. Deploy ke Vercel: impor repository, tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu Deploy.

Sebelum dibuka untuk umum: atur SMTP sendiri di Supabase (email bawaannya sangat dibatasi),
periksa batas paket, dan siapkan halaman kebijakan privasi.

## Masuk dengan Google (opsional)
Jalankan `supabase/migrations/0002_google_name.sql`, buat OAuth Client (Web) di Google Auth Platform, aktifkan
provider Google di Supabase, dan daftarkan `https://domainmu/**` serta `http://localhost:5173/**` pada Redirect URLs.

## Bahasa
Default Inggris; tersedia Indonesia, Spanyol, Jepang, dan Mandarin lewat tombol bola dunia. Teks Inggris di dalam `t('...')`
adalah kuncinya; terjemahan ada di `src/i18n/messages.ts`. `npm test` gagal bila ada teks yang belum diterjemahkan.

## Koreksi riwayat
Jalankan `supabase/migrations/0003_session_edit.sql` di SQL Editor sebelum memakai tombol Ubah/Hapus di tab Riwayat.

## Struktur
    src/domain     tipe, aturan bisnis, validasi (tanpa DOM)
    src/data       Backend: local.ts (demo) dan cloud.ts (Supabase), draf IndexedDB
    src/app        state dan format
    src/features   satu berkas per halaman
    src/ui         komponen kecil, shader, router
    supabase/      skema, RLS, RPC

## Menambah fitur
1. Tambah tipe mutasi di `domain/types.ts`.
2. Tulis aturannya di `domain/reducer.ts` **dan** di `forma_mutate` (migration baru, `create or replace function`).
3. Buat halaman di `features/`, daftarkan di `PAGES` pada `main.ts`.
4. `npm test && npm run build`.

## Perbedaan dengan SKPL
- Sesi *active* hanya disimpan sebagai draf di perangkat; server menerima sesi *completed* atau *abandoned*. Latihan berjalan belum bisa dilanjutkan di perangkat lain.
- Satu tabel `mutation_ledger` menggantikan empat ledger.
- Tambahan: kolom `muscle`, `distance_m` (agar satuan km/mile terpakai), tombol ubah target mingguan di Dashboard.
- Di luar MVP (sesuai SKPL): sosial, streak, pengingat, jadwal berulang, offline sync penuh.

## Status pengujian
Type check, build, dan unit test lolos. Migration diuji dengan PostgreSQL tertanam (PGlite) dan tiruan skema auth.
**Belum diuji terhadap proyek Supabase sungguhan.** E2E Playwright belum disertakan di repository.
