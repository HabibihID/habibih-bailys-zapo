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

4. Caption WhatsApp terbatas. Kalau teks menu terlalu panjang, caption cuma
   berisi info bot/owner, lalu daftar perintah dikirim di pesan berikutnya.

5. Kalau file tidak ada atau gagal dikirim, bot otomatis mengirim menu teks.
   Bot tidak akan crash.

6. Ukuran file jangan terlalu besar. Video panjang lebih lambat dikirim dan
   bisa ditolak WhatsApp. Pakai video pendek saja.

Catatan: centang di samping nama bot cuma hiasan teks, bukan verifikasi resmi
dari WhatsApp/Meta.
