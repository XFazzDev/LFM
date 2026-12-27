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

## Tabel plan dan backup SIMULATOR

P1 lama memakai langkah marker. P1 bawaan sekarang memakai 151 indeks dari **Oval ikut garis** dengan Stop 4 Speed B, CP 1, V 90. Jika CP 1 tidak memiliki koordinat di lintasan, posisi simulasi memakai Start. P4 Technowars 5 memakai **Ganti warna garis** dengan Stop 8 Speed A dari backup. P4 pada Zona Warna dan TechCup tetap khusus lintasan. Data bawaan pada P1 atau P4 memulihkan preset backup setelah konfirmasi. Ekspor dulu jika ingin mempertahankan perubahan.

Import Excel membaca format `ichibot-robot-backup-v1`. Pilih satu plan untuk disalin ke nomor baru. Ekspor plan backup yang kompatibel menulis Info, Pengaturan Plan, Plan N, Checkpoint dan header Setting Robot. Data robot global tidak diimpor. JUMP TO, mask kustom dan plan tanpa sembilan aksi checkpoint memakai format LFM agar data tambahan tetap utuh. Belum diuji untuk pemulihan pada robot fisik atau server resmi.

Hasil uji browser untuk backup 26 Desember 2026 menunjukkan 9 × 151 × 22 nilai indeks sama setelah impor dan ekspor. P1 dan P4 bawaan juga cocok dengan pengaturan dan baris checkpoint asli. Ini menguji data numerik. Interpretasi mode gerak tetap memerlukan validasi perangkat. Pada Technowars P4 baru dari Start, PID menyelesaikan i008 dalam 7,364 s tanpa mencapai marker finis, LQR kehilangan garis di i004 pada 2,659 s.

## Pengukuran Ultimate 5 Max sebelum mengganti preset P4 Technowars

Pengujian dilakukan dari Start melalui keypad dan pengaturan pada simulator publik, dengan P4 Ganti warna garis. Untuk Stop 000, LFM dan simulator publik sama-sama menampilkan 1,53 detik. Durasi ini sesuai dengan Delay 50 ms ditambah 740 hitungan Timer A pada 2 ms per hitungan.

| Arena dan kondisi | Waktu tampilan publik | Waktu mesin LFM | Hasil |
| --- | ---: | ---: | --- |
| Zona Warna Terbalik, LQR, Stop 002 Speed A | 4,86 s | 4,933 s | Keduanya selesai |
| Zona Warna Terbalik, PID, Stop 002 Speed A | 4,88 s | 4,951 s | Keduanya selesai |
| Technowars 5, LQR, Stop 002 Speed A | 2,20 s dan 2,32 s | 3,695 s | Keduanya keluar lintasan. Pada uji publik kedua dan di LFM, indeks terakhir 001 dan fase terakhir Cari garis pada 002. |

Setiap angka publik adalah satu pembacaan dari layar. Waktu merupakan waktu simulasi. Zona dan Technowars dipakai saat menyetel model sehingga kecocokan waktu pada arena ini tidak mengukur akurasi secara umum. Skala efektif Technowars 8,6 mm/px disetel dari posisi dan waktu uji P4. Pada sekitar 0,83 detik robot di situs sudah melewati puncak tikungan pertama. Robot LFM masih berbelok. Technowars digambar ulang dari screenshot dan masih memiliki perbedaan geometri dan respons di tikungan. Tidak ada pembanding TechCup di daftar arena publik yang dicoba.

## Profil PID Chios 8.5.2

Biner aplikasi yang diperiksa memuat label Chios v8.5.2 dan enam tabel berurutan mulai offset 0x1968. Nilai ini sesuai dengan lima slot di LFM. Batas bawah disimpan sebagai magnitudo dan ditampilkan negatif.

| PID | Kp | Ki | Kd | dT (ms) | Min | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4 | 4 | 10 | 2 | -100 | 230 |
| 2 | 6 | 6 | 20 | 2 | -150 | 255 |
| 3 | 8 | 10 | 30 | 2 | -170 | 255 |
| 4 | 10 | 16 | 40 | 2 | -200 | 255 |
| 5 | 13 | 18 | 50 | 2 | -255 | 255 |

Untuk mengedit, buka Tabel plan pada plan indeks, pilih Run Control PID lalu PID NUM. Reset slot mengembalikan enam nilai di satu slot. Kolom PID pada indeks menentukan slot yang digunakan robot.

Algoritme LFM diimplementasikan secara mandiri. Uji perintah roda memakai tujuh sampel dari [simulator pembanding](https://github.com/Arief2202/Ichibot-Simulator/tree/efc2d297bf308c6d1ea0e9a537b1461080fac23f), V 80 dan PID 3. Pada model ini pengendali memperbarui perintah ketika waktu yang berlalu melebihi dT, sehingga dT 2 menghasilkan interval efektif 3 ms. Integral kembali nol saat sensor tengah aktif. Model roda PID memakai faktor kecepatan 15,8 dan respons 0,012 per langkah 1 ms, disetel pada Zona Warna. Parameter model gerak dan rumus kontrol belum diverifikasi terhadap robot fisik. Data biner tidak disertakan.

## Penelusuran statis Chios 8.5.2

Alamat berikut adalah alamat kode Xtensa di aplikasi unggahan. Interpretasi ini bisa diuji ulang dengan masukan sensor dan catatan encoder dari robot. Waktu uji otomatis di bawah adalah acuan regresi LFM, bukan target akurasi robot.

- Pada `0x400e9fde` dan `0x400ea206–0x400ea322` pengendali menunggu lebih dari dT dan menghitung P serta D dengan interval dalam detik. Akumulasi I memakai interval yang sama dan direset oleh salah satu sensor tengah (mask 192). Koreksi yang memperlambat roda dikalikan 1,7 sebelum pembatasan. Pada `0x400ea351–0x400ea57a` pelacakan cabang kiri atau kanan membatasi sensor yang terlihat setelah mendeteksi sisi luar.
- Dispatcher pola di `0x400ea704` membedakan kelompok sensor untuk XR 10–12 dan 17–19. Pola 13 dan 14 memeriksa 0x3000. EQ preset 0 membandingkan 0x3333 di `0x400eaa78`. Pemicu menunggu tiga pembacaan. Kombinasi mask dan logika yang identik dengan preset juga memakai aturan preset.
- Pada `0x400eab5c–0x400eacc2` Brake memakai −V. Pencarian setelah Delay positif memakai 80% perintah kedua roda dengan pembulatan ke nol. Mask pencarian bergantung pada arah putar. LFM melewati pencarian jika salah satu roda diam atau kedua timer nol dan indeks berikutnya Motion.
- Jalur `0x400ead39 → 0x400d3eb4 → 0x400d3cc0` mengonversi pulsa menjadi jarak. **encL dan encR kini dalam mm**. Untuk plan buatan sendiri yang memakai pulsa LFM lama, konversi nilai dengan rumus pulsa × π × diameter roda (mm) / PPR. Hanya preset yang belum diedit yang diganti otomatis.
- Speed A di `0x400eaf4d–0x400eb1a8` dimulai dari 75% target dengan batas bawah 60 dan batas atas target jika throttle aktif. LFM menambah 1, 2, atau 3 setiap dua langkah. Timer A berbasis waktu memakai 2 ms per hitungan.
- Rutinitas PI roda di sekitar `0x400e9c40` mengolah selisih encoder. Respons motor dan beban fisik masih dimodelkan secara empiris. Setelah koreksi satuan dan fase, selisih waktu keluar lintasan Technowars terhadap uji publik 2,32 s membesar dari 0,014 s menjadi 1,375 s. Geometri, pembacaan encoder dan respons tiap roda perlu dibandingkan dengan rekaman robot untuk mengisolasi penyebabnya.

## Latihan TechCup

Pilih ST Start dan setelan hardware bawaan. Memilih **TechCup Finish LQR** atau **TechCup Finish PID** mengaktifkan pengendali terkait. Jika nomor 6 atau 7 sudah digunakan, cari plan berdasarkan nama. Setelan yang diedit tetap disimpan per lintasan.

| Jalur | Plan | Indeks yang dijalankan | Waktu simulasi LFM | Pemeriksaan |
| --- | --- | --- | ---: | --- |
| Merah | P6 LQR | 000–023 | 22,197 s | CP1–6 berurutan, finis |
| Merah | P7 PID | 000–021 | 20,877 s | CP1–6 berurutan, finis |
| Biru | P6 LQR | 000–022 | 23,429 s | CP1–6 berurutan, finis |
| Biru | P7 PID | 000–020 | 21,185 s | CP1–6 berurutan, finis |

Instruksi P6 dan P7 dioptimalkan secara terpisah untuk setiap jalur dari PDF. Setiap baris memakai Motion, perintah roda, Delay, Speed A, Timer A, slot kontrol, warna dan sisi garis. Kontrol memakai umpan balik sensor. Posisi dihitung oleh dua roda. Marker hanya dipakai untuk memeriksa hasil. Mengubah angka atau memulai di tengah lintasan bisa membuat robot gagal. Saat Stop di indeks akhir, status selesai mensyaratkan urutan marker yang benar dan posisi akhir dalam radius 3 px dari finis.

Untuk menjaga hasil antarperangkat, ambang bawaan TechCup menggunakan hasil sampling tetap 800 × 640 dari gambar PDF. File `src/techcup.rle` memuat data biner dalam base64. Setiap 16 bit big-endian menyimpan bit warna hitam dan 15 bit panjang run, diurutkan mendatar dari kiri atas. Lintasan unggahan dan kalibrasi lain tetap diproses di browser.

- Pilih jalur merah atau biru dan ST Start. Profil baru membuka **P6 TechCup Finish LQR**. Profil lama mempertahankan plan pilihan pengguna. P5 menjalankan 31 cm, belok kanan 125° dan 26 cm mengikuti garis, menunggu sensor tengah dan menempuh 23 cm, lalu maju 152 mm menurut encoder kiri. Plan berhenti pada fase Action di i:003. Uji LQR bawaan mencapai CP 01 pada 2,911 s dan 2,910 s. Ini latihan satu sektor.
- P4 menguji perintah 10 cm. Odometri terbaca 100,11 mm pada kedua jalur. P3 menguji 250 hitungan Timer A selama 500 ms. P2 murni mengikuti sensor dan bisa kehilangan garis di percabangan awal. Plan Rute panduan melalui enam titik dari PDF tanpa memakai pengendali motor. Pusat rotasi kedua jalur di raster 800 × 640 diukur pada (398,5, 315).
- Editor lintasan mengatur skala fisik dalam mm per piksel kanvas. TechCup memakai 7,5 mm/px. Pengaturan perangkat dan program tersimpan per lintasan di IndexedDB. Berkas Excel LFM membawa satu plan. Untuk memindahkan konfigurasi lintasan kustom gunakan .ichibot.json.

## Navigasi dan aturan

- Di tabel, klik angka untuk mengedit, tekan Enter untuk menyimpan atau Esc untuk membatalkan. Klik label satuan untuk memilih satuan berikutnya. Nomor indeks membuka editor lengkap. Pola 0 menampilkan EQ dengan mask 1560, tetapi menggunakan pembanding khusus saat berjalan. Indeks kosong mengikuti nilai P4 Technowars mulai i009, termasuk Delay 100 ms, roda 50/50 dan kecepatan A/B 90/10.
- PID dan LQR memiliki dT dan batas motor terpisah untuk setiap slot. Kp dan Kd menerima 0–255, Ki menerima −99 hingga 99, dT menerima 1–1000 ms. Setelan lama disalin ke dua mode saat migrasi.

- Pilih to MAIN MENU dengan DWNL tiga kali lalu OKL. Di HARDWARE buka Run Control, ubah LQR/PID dengan UPR, lalu buka Setting untuk mengatur slot 1–5. Motor DC menguji dua arah di tempat. Encoder menampilkan pulsa, jarak dan sudut. Tombol OKL mereset pembacaan. ADVANCE memuat Checkpoint, Mirror Plan, Plan Display, reset, kecepatan, Lost Line dan nama robot.
- Di SET PLAN gunakan OKL untuk masuk, + atau − untuk indeks, ↓ untuk mengedit, OKR untuk kembali. Tahan OKL di indeks untuk Advance index. Pada baris Stop gunakan OKL untuk fase akhir. Tahan OKR di beranda sampai Ready to go dan lepaskan. Saat berjalan, tekan salah satu OK untuk berhenti. Gunakan Jeda di bawah kanvas untuk melanjutkan dari fase yang sama.
- Trigger 000 langsung berjalan. OR menerima salah satu sensor terpilih. XOR di UI mengikuti XR dalam dokumentasi, minimal satu di kiri dan satu di kanan. EQUAL mencocokkan semua bit. Warna dan CAL berubah saat instruksi mulai. JUMP TO mendukung plan tujuan. Checkpoint menjalankan With Action bila diaktifkan lalu menunggu indeks Run After + 1.
- Brake mengerem, Action memberi perintah motor L/R, kemudian pencarian garis, Speed A, Speed B dan V sambil menunggu trigger. Speed B FREE dapat dipotong trigger. Delay dalam ms, derajat, encL atau encR. Timer A/B memakai 2 ms per hitungan waktu atau satuan cm, encL dan encR. Lost Line berlaku saat mengikuti garis.

## Asumsi dan batas

Simulasi bergerak dengan integrasi 1 ms dan dua roda diferensial. Geometri nominal 38 mm, jarak antarroda 168 mm, 192 pulsa per putaran. Parameter menu encoder mengubah konversi pembacaan. Pemetaan kecepatan, inersia, respons RPM, koreksi PID dan LQR, serta tiga pembacaan untuk pemicu merupakan pendekatan. LQR memakai model integrator ganda ternormalisasi. Slot 3 memakai Q posisi 490, laju 7150, integral 0, R 10 dengan gain 7 dan 27. PID slot 3 memakai 8, 10, 30. Keduanya memakai periode bawaan 2 ms. A0 dan A15 memakai perkiraan intensitas piksel di luar 14 sensor. Fan dan gripper hanya indikator. Kalibrasi ambang, menu dan perilaku motor belum setara penuh dengan firmware. LFM berjalan lokal tanpa koneksi ke robot atau server simulasi ICHIBOT.

Rujukan dokumentasi resmi meliputi [Menu Chios](https://robotics.ichibot.id/docs/ultimate-5-max/menu-chios), [Path Planning](https://robotics.ichibot.id/docs/ultimate-5-max/path-planning), [Warna Garis](https://robotics.ichibot.id/docs/ultimate-5-max/warna-garis), [Test Motor & Encoder](https://robotics.ichibot.id/docs/ultimate-5-max/test-motor-encoder), [Checkpoint](https://robotics.ichibot.id/docs/ultimate-5-max/checkpoint), [Jump Plan](https://robotics.ichibot.id/docs/ultimate-5-max/jump-plan) dan [Lost Line](https://robotics.ichibot.id/docs/ultimate-5-max/lost-line).

## Pengujian ulang

Gunakan npm ci dan Python dengan Playwright serta Chromium. Variabel CHROMIUM menerima path executable.

1. Jalankan `npm run dev -- --port 5173` lalu `python3 tests/engine.py` untuk menguji aturan dan merekam waktu simulasi. Pengujian ini memuat modul TypeScript melalui Vite.
2. Jalankan `npm run build` dan `npm run preview -- --port 3000`, lalu `python3 tests/simulator.py` di terminal lain. Gunakan PREVIEW_URL untuk menguji versi yang sudah di-deploy. Pengujian UI memakai profil sementara.

## Profil Chios 6.4.7

Pilih versi di atas kanvas. Setelan PID disimpan terpisah per versi dan per lintasan. Di LCD, buka ADVANCE → PID Setting. Di Tabel plan, gulir ke PID Setting untuk mengedit atau mengembalikan satu slot. LFM memakai PID untuk versi 6. Memilih preset finis TechCup akan mengaktifkan profil yang dipakai saat penyetelan. P6 dan P7 memakai 8.5.2, sedangkan TechCup Finish Chios 6 memakai 6.4.7.

Nilai awal berasal dari inisialisasi rekaman 24 byte pada aplikasi Xtensa unggahan di sekitar 0x400d330c–0x400d3382. Urutan baca dan pemakaian parameter diperiksa di 0x400e94a8–0x400e992c dan 0x400e9b23–0x400e9b6c.

| Slot | Kp | Ki | Kd | dT (ms) | Min | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 6 | 0 | 20 | 1 | -50 | 250 |
| 2 | 8 | 0 | 10 | 2 | -100 | 230 |
| 3 | 8 | 20 | 10 | 2 | -250 | 250 |
| 4 | 9 | 35 | 15 | 3 | -255 | 255 |
| 5 | 10 | 40 | 20 | 3 | -255 | 255 |

Mode CENTER memakai bobot absolut 1, 2, 3, 4, 6, 8, 11 dari tengah ke tepi. Dua sensor tengah aktif menghasilkan nol. Integral memakai presisi float32. Lost Line menghitung pembaruan pengendali. Pencarian garis saat belok mencakup sensor terluar sesuai arah dengan mask 0x3ff0 atau 0x03ff (0x400ea088–0x400ea0bb). Respons mekanis roda, throttle dan fase lain masih memakai pendekatan LFM. Belum ada pengukuran langsung pada perangkat keras. Berkas firmware tidak dibundel.

Buka `?chios=6&lane=red` atau `?chios=6&lane=blue` untuk memilih preset PID jalur tersebut. Dengan setelan bawaan, pengujian dari Start melewati CP1–6 berurutan dan finis di indeks 020 pada 19,317 s (merah) dan 19,741 s (biru). Pada Technowars P4, indeks 008 selesai pada 7,411 s tetapi robot belum mencapai marker finis. Gunakan `?chios=6&table=4` untuk membuka tabelnya. Untuk menguji versi produksi lokal, jalankan `python3 tests/chios6.py` dengan PREVIEW_URL dan CHROMIUM seperti pada uji simulator.
