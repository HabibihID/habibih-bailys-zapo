CARA GANTI GAMBAR / VIDEO MENU
==============================

1. Taruh file di folder ini dengan nama "menu" dan ekstensi yang didukung:
   - Gambar : menu.jpg, menu.jpeg, menu.png, menu.webp
   - Video  : menu.mp4, menu.mov, menu.mkv, menu.webm

2. Bot akan mencari file itu otomatis setiap kali perintah .menu dipakai.
   Tidak perlu edit kode atau restart.

3. Kalau mau nama lain, atur di settings.js bagian menu.mediaFile, contoh:
   mediaFile: 'menu-baru.mp4'
   atau path relatif:
   mediaFile: './media/menu-baru.mp4'

4. .menu hanya menampilkan foto ini + identitas bot + tombol
   "Lihat Menu" (Semua Fitur ada di dalam list itu). Daftar fitur dibuka lewat tombol itu,
   atau ketik .menu all / .menu fun (kategori lain: umum, info, group,
   owner, tools). Di menu kategori/all ada tombol Kembali (pilih
   kategori lain) dan Menu Utama (ke menu awal).
   Caption cuma identitas + petunjuk, jadi tidak kepotong.

5. Kalau file tidak ada atau gagal dikirim, bot otomatis mengirim
   satu pesan teks identitas + tombol Lihat Menu. Bot tidak akan crash.

6. Ukuran file jangan terlalu besar. Video panjang lebih lambat dikirim dan
   bisa ditolak WhatsApp. Pakai video pendek saja.

Catatan: header verified / styled reply di .menu diatur lewat
settings.menu.channelId + channelName (kosong = header mati).

File menu.jpg yang sudah ada itu foto menu bawaan. Timpa saja dengan gambar kamu sendiri (nama tetap menu.jpg).

7. Sound menu terpisah: file menu.mp3 di folder ini dikirim sebagai
   pesan audio sendiri DI BAWAH menu foto. Bawaan sudah dikecilkan
   (MP3 64 kbps, 30 detik, sekitar 241 KB) supaya ringan dan tidak
   sering error. Hasil upload foto + sound di-cache bot 24 jam di
   disk (file .menu-upload-cache.json di folder ini, dibuat bot
   sendiri, jangan dibagikan), jadi .menu berulang dan restart bot
   tidak upload ulang dan HP tidak download berulang; kalau
   descriptor cache gagal,
   bot upload ulang sekali sebelum fallback. Ganti menu.mp3 untuk
   ganti sound, atau set menu.sendSound: false di settings.js.

8. Thumbnail foto: file menu-thumb.jpg di folder ini dikirim sebagai
   preview, jadi foto langsung tampil di HP tanpa download dulu.
   Kalau kamu ganti menu.jpg, ganti atau hapus juga menu-thumb.jpg
   (thumbnail lama yang lebih tua dari foto otomatis dilewati bot).
   Waveform sound ada di menu-waveform.json, sama: hapus kalau ganti
   menu.mp3.
