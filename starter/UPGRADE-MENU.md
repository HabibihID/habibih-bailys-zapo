# Upgrade Menu & Audit Starter

## Perubahan utama

- Menu bawaan library (`createBuiltinPlugin`) dilepas dari `index.js`. Menu sekarang buatan starter di `plugins/menu.js`, jadi tidak ada lagi nama bot dobel dan tidak ada registrasi perintah dobel.
- `.menu` (alias `.help`, `.bantuan`), `.ping`, dan `.owner` tetap ada dan didaftarkan lewat plugin lokal. Total perintah dihitung dari `ctx.bot.commands` yang tidak `hidden`, bukan angka mati.
- Isi menu: nama bot + centang hiasan (bisa dimatikan lewat `settings.menu.verifiedBadge`), nomor bot, nomor owner valid + `wa.me/...`, nama owner bila diisi, prefix, total perintah, uptime, dan daftar perintah per kategori.
- Owner placeholder seperti `628xxxxxxxxxx` dianggap kosong. Menu menampilkan `belum diisi di settings.js` dan tidak membuat link `wa.me` palsu.
- `settings.menu` baru: `verifiedBadge`, `badge`, `ownerName`, `showOwnerNumber`, `mediaDir`, `mediaFile`, `footer`. Folder `media/` dibuat beserta `media/README.txt`.
- Media menu: file `media/menu.jpg|jpeg|png|webp|gif|mp4|mov|mkv|webm` (atau `mediaFile`) dibaca jadi Buffer lalu dikirim lewat `ctx.reply({ type, media, mimetype, caption })`.
- Kalau teks menu lebih dari ±1024 karakter, caption hanya berisi info bot/owner dan daftar perintah lengkap dikirim sebagai pesan teks berikutnya. Daftar tidak dipotong diam-diam.
- Kalau media tidak ada, kosong, rusak, atau gagal dikirim, bot otomatis fallback ke menu teks tanpa crash.
- Cache media memakai `mtimeMs` + `ctimeMs` + ukuran file, jadi file yang diganti tetap kebaca tanpa restart.
- `.owner` memakai builder yang sama dengan menu (nama bot, centang, nama/nomor owner, `wa.me`, nomor bot).

## Fix bug live & audit

- **`.say` di chat sendiri**: `lib/guard.js` sekarang menandai context pesan `fromMe` di chat pribadi diri sendiri sebagai owner (`ctx.isOwner = () => true`) khusus untuk pesan itu. Pesan sendiri di chat lain dan grup tetap diabaikan. Sebelumnya juga ada celah `senderAltJid` di grup yang bisa terbaca seperti nomor bot; sekarang dicek `isGroup`/`isPrivate`.
- **Owner placeholder**: daftar owner dibersihkan dulu di `index.js` (`normalizeOwnerList`) sebelum dikirim ke `createBot`. Placeholder tidak lagi berubah jadi JID aneh.
- **Pairing fallback**: di `lib/events.js`, saat event `qr` pertama untuk `login.method === 'pairing'` dengan nomor valid dan sesi belum terdaftar, starter memanggil sekali `bot.client.auth.requestPairingCode(nomor)` lalu mencatat kode format `XXXX-XXXX`. Hanya sekali per proses, tidak jalan untuk method `qr`, tidak jalan kalau credentials sudah punya `meJid` atau sudah `ready`/`paired`, dan error ditangkap + di-log.
- **Target perintah grup**: `targetJid()` tidak lagi default ke pengirim sendiri. Sebelumnya `.kick`, `.promote`, `.demote` tanpa target bisa mengenai pengirim sendiri.
- **Validasi input/media**:
  - `.add` cek panjang nomor setelah normalisasi.
  - `.link` dan `.revoke` cek hasil kosong dari server.
  - `.groupinfo` aman kalau `subject`/`participants` kosong.
  - `.broadcast` menyaring entri grup tanpa `jid`.
  - `.tagall` menyaring JID kosong dan berhenti rapi kalau tidak ada yang bisa ditag.
  - `.media` dan `.save` sekarang membaca media dari pesan yang di-reply lewat `ctx.quoted.message` (sebelumnya `ctx.quoted.media` tidak pernah ada). `.save` menangkap error unduh dan menghapus file setengah jadi.
- **Guard**: daftar allowlist dicek aman walau bukan array, kode `adminNumbers` yang tidak terpakai dibuang, dan error guard tidak lagi melanjutkan ke handler.
- **Events**: cek `features`/`messages` pakai optional chaining untuk welcome/goodbye.
- **Helper nomor**: `validPhone()` sekarang menolak placeholder (`628xxxxxxxxxx`) yang dulu masih lolos jadi nomor palsu. Ditambah `digitsFromJid()` untuk membaca nomor dari JID biasa maupun LID.
- **Chat diri sendiri**: pengecekan JID diri sendiri tidak lagi bergantung ke `@s.whatsapp.net` saja, jadi tetap jalan walau WhatsApp memakai alamat LID.
- **Nomor bot di menu**: kalau `settings.phoneNumber` masih placeholder, menu dan `.owner` memakai nomor dari sesi yang sedang aktif (`bot.getSelfJids()`), bukan menampilkan placeholder.
- **`.stats`**: jumlah perintah dihitung tanpa `hidden`, sama seperti menu.
- **Batas ukuran media**: `settings.menu.mediaMaxMB` (default 5 MB). File lebih besar otomatis dikirim sebagai teks, tidak dipotong di tengah.
- **Peringatan alias dobel**: guard mengecek sekali daftar perintah dan menulis peringatan di log kalau ada nama/alias bentrok. Bot tetap jalan.
- **Settings tahan salah tulis**: `prefix`, `mode`, `cooldownMs`, `login.method`, `owner`, allowlist, `features`, `messages`, dan `menu` dirapikan otomatis supaya tidak crash karena nilai aneh.

## Tes yang sudah dijalankan

- `node --check` untuk `index.js`, `settings.js`, `lib/*.js`, dan `plugins/*.js`: semua lolos.
- Tes logika menu tanpa WhatsApp (script sementara di `/tmp`, tidak masuk repo): menu memuat nama bot, centang, owner valid + `wa.me`, placeholder owner, hidden tidak dihitung, deteksi gambar + video, ganti file terbaca ulang, media tidak ada -> fallback teks, caption panjang -> caption pendek + daftar lengkap terpisah, kirim media gagal -> fallback teks. Semua lolos.
- Tes mock guard & pairing (script sementara di `/tmp`): `fromMe` di chat sendiri dapat akses owner, `fromMe` di chat lain/grup tetap diblok, fallback pairing dipanggil sekali saja, tidak dipanggil untuk method `qr` atau sesi terdaftar. Semua lolos.

## Belum dites live

- Pengiriman gambar/video menu ke WhatsApp asli (termasuk upload video dan batas caption aktual).
- Permintaan kode pairing ke server WhatsApp asli dan perilaku 429.
- `.save` media hasil reply (memakai `client.message.downloadToFile` dengan pesan quote).
- Perintah grup yang memanggil API WhatsApp (`.kick`, `.add`, `.promote`, `.demote`, `.link`, `.revoke`, `.open`, `.close`, `.broadcast`, `.tagall`).
- Tidak ada `npm install`, pairing, atau koneksi WhatsApp yang dijalankan di sini (folder `node_modules` memang tidak ada).

## Sisa risiko

- Nomor bot dari sesi hanya muncul setelah sesi tertaut; sebelum login, menu tetap menulis `belum diisi di settings.js` kalau `phoneNumber` masih placeholder.

- Ukuran media menu belum dibatasi; video besar bisa lambat atau ditolak WhatsApp.
- Batas caption 1024 karakter adalah konstanta di `lib/menu.js`; kalau WhatsApp mengubah batas, sesuaikan.
- Override `ctx.isOwner` di guard mengandalkan context library yang bisa ditimpa. Kalau versi library nanti membekukan context, perlu penyesuaian.
- Semua file hanya memakai nomor placeholder/contoh; tidak ada session, token, atau nomor asli yang ditambahkan.
