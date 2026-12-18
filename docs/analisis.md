# Analisis simulator ICHIBOT

Acuan utama ialah [simulator publik](https://robotics.ichibot.id/simulator) yang dibuka di Chrome tanpa login. [Inventaris JSON](./inventaris.json) memisahkan observasi antarmuka dari label, rentang dan jumlah bidang yang dibaca dari berkas antarmuka publik. Dua screenshot pengguna menjadi acuan tambahan untuk tata letak dan gambar Technowars 5.

## Uji langsung sebelum perubahan LFM

| Tindakan | Hasil di situs | Perbedaan yang berpengaruh |
| --- | --- | --- |
| Buka simulator | Oval Latihan, P1, ST, V 090, S8 dan S7 aktif | LFM memulai sesi baru pada TechCup merah sesuai permintaan |
| Pilih Technowars 5 | P1 tetap dipilih, posisi bawah kiri, S12, S8, S7, S3 aktif | LFM lama memakai sirkuit horizontal generik dan preset per lintasan |
| Buka Tabel plan | Panel kanan melebar. Indeks 000–150 tetap tersedia meski Stop di 000 | Editor lama hanya punya satu aturan per penanda pada awalnya |
| Pilih P4 | Ganti warna garis, Stop 002, V 080 | Screenshot menunjukkan 008. Angka 002 berasal dari sesi publik saat diuji |
| Buka sel Trigger dan Action | Motion, sensor garis, perbandingan A0 dan A15, 37 pola, OR/XOR/EQUAL, gerak, putar, mundur, jeda, lompat | LFM lama hanya mengevaluasi sensor ketika masuk checkpoint |
| Buka Mulai dari | ST dan daftar CP yang dapat belum mempunyai posisi, dengan indeks Run after | LFM menyimpan koordinat dan arah per checkpoint |
| Lihat detail LCD P4 | I:000, Motion, arah, motor, delay, gripper, fan, dua tingkat kecepatan, warna dan kontrol | Sebelumnya LCD hanya memiliki menu ringkas |
| Baca petunjuk dan panel bawah | Tahan OKR lalu lepas untuk mulai, tahan OKL untuk Advance, Free Move, zoom, waktu, indeks, fase, Excel, pemulihan bawaan | Durasi tekan, gerak bebas, dan format data perlu diperlakukan terpisah |

## Batas observasi

Berkas antarmuka publik menyebut Ultimate 5 Max, susunan 14 sensor melengkung, pilihan PID/LQR, kalibrasi, encoder, tes motor, buzzer, waktu putaran, kompetisi, leaderboard, penyimpanan akun dan koneksi server simulasi. Adanya label tidak membuktikan perilaku server atau rumus firmware. Pengujian terbatas pada fitur publik simulator. Ekspor Excel menampilkan pemberitahuan di halaman, tetapi isi workbook resmi belum dapat diverifikasi. Jangan menganggap berkas latihan kompatibel dengan perangkat fisik.

## Keputusan desain

LFM mempertahankan dua jalur TechCup dari PDF pengguna, unggahan dan penyimpanan lokal. Rute panduan P1 memakai satu interpretasi lintasan. P2 dan mode indeks memakai piksel. Preset terkait ke masing-masing lintasan agar koordinat latihan tetap valid. Mesin indeks lokal menggunakan satuan simulasi dan waktu dalam milidetik. Hasil gerak tidak dikalibrasi terhadap motor robot fisik.

## Mencoba versi LFM

1. Buka TechCup Season 1 dan pilih jalur merah atau biru. P1 menjalankan rute panduan, P2 mengikuti sensor, P3 menjalankan indeks. P3 dimulai dengan satu instruksi selama 500 ms agar mudah diuji.
2. Untuk membandingkan dengan screenshot, pilih Technowars 5. P4 menggunakan tiga baris contoh dengan parameter yang tampak di halaman. P4 adalah latihan perubahan warna. Plan ini tidak dirancang untuk menyelesaikan semua persimpangan Technowars.
3. Pada Layar robot, tahan OKR selama 0,6 detik lalu lepas untuk menjalankan atau menjeda. Tahan OKL di SET PLAN untuk membuka detail. Panah kanan dan kiri menelusuri indeks. Esc kembali. Tekan singkat OKR dari layar utama untuk membuka menu. Check Sensor mengaktifkan Free Move. Calibrate membuka editor. Advance membawa pengguna ke tabel.
4. Pada Tabel plan, pilih **+ Plan indeks** untuk membuat program terpisah. Klik baris untuk mengubah pola, logika, motor, warna dan timer. Pilih Stop at sebagai indeks akhir inklusif. Kolom Mulai i mengikuti titik asal yang sedang dipilih. Tombol Mirror menukar sisi pada indeks yang dibuka.
5. Gunakan Export Excel dan Import Excel untuk menyalin satu plan LFM. Impor membuat plan baru. Untuk menyimpan citra dan semua plan sekaligus, unduh .ichibot.json lewat ikon unduh panel lintasan.

## Perilaku yang dibangun dan batas kesetaraan

| Bagian | Implementasi lokal |
| --- | --- |
| Skema | Technowars 5 digambar ulang berdasarkan proporsi screenshot. Tidak ada berkas gambar, sprite, font atau program vendor yang disalin ke proyek. Sirkuit lama masih ada sebagai Sirkuit latihan. |
| Optik | Sampel dari bitmap biner. Posisi tiga sensor terluar pada kedua sisi dimundurkan secara proporsional. Lebar dan jarak tetap bisa diatur. Sensor analog dan derau belum dimodelkan. |
| Program | 151 baris per plan indeks. Motion atau If Line Sensor. 37 pilihan mask dan penyuntingan 14 bit. EQUAL membandingkan seluruh bit. OR menerima setidaknya satu bit terpilih, XOR tepat satu. Ini interpretasi lokal. |
| Gerak | Trigger → Break → Action → Speed A → Speed B. Waktu simulasi dalam ms dan kecepatan linier dalam px/s. Delay encR P4 diaproksimasi sebagai waktu, bukan hitungan encoder. JUMP TO berlaku di dalam satu plan. Fan dan Gripper menampilkan perintah saja. |
| Batas | Belum menyamai menu firmware lengkap, pemicu A0/A15, PID/LQR, kalibrasi motor, seluruh katalog arena, kompetisi, akun, sinkronisasi, dan berkas Excel resmi. Tidak ada koneksi ke server simulasi ICHIBOT saat menjalankan LFM. |

## Pengujian ulang

Jalankan `npm ci`, `npm run build`, lalu `npm run preview -- --port 3000`. Dengan Python Playwright dan Chromium yang tersedia, jalankan `python3 tests/simulator.py` pada terminal kedua. Variabel opsional `CHROMIUM` menerima path executable dan `PREVIEW_URL` menerima alamat server uji. Pengujian menggunakan profil browser sementara.
