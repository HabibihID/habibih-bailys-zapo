# Starter Bot WhatsApp — habibih-bailys-zapo

Starter lengkap siap pakai. **Semua pengaturan ada di satu file: `settings.js`.**
Tidak perlu `.env`, tidak perlu edit kode.

## 0. Persyaratan

- **Node.js 20.9+** (disarankan Node 22+ karena memakai `node:sqlite` bawaan)
- `git` (untuk menarik dependency dari GitHub)
- Di VPS Debian/Ubuntu, siapkan dulu: `apt install -y git build-essential python3`

> `better-sqlite3` bersifat opsional. Kalau gagal dikompilasi (misalnya tanpa `make`/`g++`),
> instalasi tetap lanjut dan bot memakai SQLite bawaan Node — tidak crash.

## 1. Instalasi

```bash
git clone --depth 1 https://github.com/HabibihID/habibih-bailys-zapo.git
cd habibih-bailys-zapo/starter
npm install
```

Kalau folder `starter/` sudah ada di panel/VPS:

```bash
cd starter
npm install
```

## 2. Setting (hanya `settings.js`)

Buka `settings.js`, ubah bagian atas saja:

```js
const settings = {
  botName: 'Bot Habibih',
  phoneNumber: '628123456789',   // nomor BOT kamu
  owner: ['628123456789'],       // nomor kamu (boleh lebih dari satu)

  login: {
    method: 'pairing',           // 'pairing' = pakai kode, 'qr' = scan QR
    showCode: true,
    showQR: false,
    phoneNumber: ''              // kosong = pakai phoneNumber di atas
  },

  mode: 'both'                   // 'private' | 'group' | 'both'
}
```

Contoh lain yang sering diubah:

```js
  prefix: ['.'],                 // awalan perintah, boleh ['.', '!']
  cooldownMs: 3000,              // jeda antar perintah
  allowedGroups: [],             // [] = semua grup
  allowedUsers: [],              // [] = semua nomor
  followChannel: true,           // ikut saluran WhatsApp resmi

  menu: {
    verifiedBadge: true,         // centang hiasan di samping nama bot
    badge: '☑️',
    ownerName: '',               // nama owner yang tampil di menu
    showOwnerNumber: true,
    mediaDir: './media',
    mediaFile: '',               // kosong = cari media/menu.* otomatis
    mediaMaxMB: 5,               // lebih besar dari ini -> menu teks
    footer: ''
  },

  features: {
    antiLink: false,
    antiSpam: false,
    welcome: false,
    goodbye: false
  },

  messages: {
    welcome: 'Selamat datang, @user! 👋',
    goodbye: 'Sampai jumpa, @user! 👋'
  }
```

Semua opsi sudah diberi komentar penjelasan langsung di `settings.js`.

### Metode login

| `login.method` | Yang terjadi |
| --- | --- |
| `'pairing'` | Bot minta kode 8 karakter. Masukkan di WhatsApp → **Perangkat Tertaut → Tautkan dengan nomor telepon**. Butuh `phoneNumber` terisi. |
| `'qr'` | QR muncul di terminal, scan lewat WhatsApp → **Perangkat Tertaut → Tautkan perangkat**. |

Kalau `method: 'pairing'` tapi nomor bot belum diisi, bot memberi peringatan lalu memakai QR agar tidak crash.

Nomor bot dan owner yang masih placeholder (mis. `628xxxxxxxxxx`) dianggap kosong. Kalau `phoneNumber` masih placeholder, menu dan `.owner` memakai nomor dari sesi yang sedang aktif (kalau sudah pernah login).

Kalau kode pairing tidak muncul padahal QR sudah siap, starter punya fallback: saat event QR pertama dan sesi belum terdaftar, bot meminta kode sekali lewat `requestPairingCode` lalu mencetaknya dengan format `XXXX-XXXX`. Permintaan hanya sekali per proses supaya tidak kena limit/429. Kalau sesi sudah pernah tertaut, fallback tidak dijalankan.

Sesi tersimpan di `.auth/state.sqlite`. Hapus file itu untuk login ulang.

## 3. Menjalankan

```bash
npm start       # produksi
npm run dev     # auto-reload saat file berubah
```

## 4. Mode bot

| Mode | Perilaku |
| --- | --- |
| `private` | Hanya merespons chat pribadi. |
| `group` | Hanya merespons grup. |
| `both` | Keduanya. |

Tambahan: `allowedGroups`, `allowedUsers`, `replyBlocked`.

## 5. Fitur yang sudah ada

- Perintah inti (lokal, bukan menu bawaan library): `.menu` (alias `.help`, `.bantuan`), `.ping`, `.owner`
- Menu custom: nama bot + centang hiasan, nomor bot, nomor owner, prefix, total perintah, uptime, daftar perintah per kategori
- Menu gambar/video dari folder `media/` (bisa diganti tanpa edit kode)
- Info: `.id`, `.groupid`, `.waktu`, `.runtime`
- Grup: `.kick`, `.add`, `.promote`, `.demote`, `.link`, `.revoke`, `.open`, `.close`, `.welcome`, `.goodbye`, `.antilink`, `.groupinfo`
- Owner: `.self`, `.broadcast`, `.leave`, `.say`, `.tagall`, `.stats`
- Tools: `.calc`, `.fetch`, `.save` (media atau reply media), `.media`
- Fun: `.quote`, `.dadu`, `.koin`, `.pantun`, `.pilih`
- Middleware: mode private/group, allowlist, anti-link, anti-spam
- Welcome/goodbye otomatis (opsional)
- Reconnect otomatis + banner terminal
- Graceful shutdown saat `Ctrl+C` / `SIGTERM`
- Peringatan di log kalau ada nama/alias perintah dobel (tidak menghentikan bot)

## 6. Ganti gambar / video menu

Taruh file di folder `media/` dengan nama `menu`:

- Gambar: `menu.jpg`, `menu.jpeg`, `menu.png`, `menu.webp`
- Video: `menu.mp4`, `menu.mov`, `menu.mkv`, `menu.webm`

Bot mencari file itu otomatis setiap `.menu` dipakai. Kalau mau nama lain, isi `settings.menu.mediaFile` (mis. `'menu-baru.mp4'` atau `'./media/menu-baru.mp4'`). File yang diganti tetap kebaca tanpa restart karena bot mengecek mtime + ukuran file.

Batas ukuran file diatur di `settings.menu.mediaMaxMB` (default 5 MB). Kalau file lebih besar, menu otomatis dikirim sebagai teks supaya tidak lemot / ditolak WhatsApp.

Kalau teks menu lebih panjang dari batas caption WhatsApp (±1024 karakter), caption hanya berisi info bot/owner, lalu daftar perintah lengkap dikirim sebagai pesan berikutnya. Daftar perintah tidak dipotong diam-diam.

Kalau file tidak ada, rusak, atau gagal dikirim, bot otomatis mengirim menu teks. Bot tidak crash dan user tetap dapat menu.

Centang di samping nama bot (`☑️`/`✔️`) hanya hiasan teks. Itu **bukan** verifikasi resmi dari WhatsApp/Meta. Bisa dimatikan lewat `settings.menu.verifiedBadge: false`.

## 7. Menambah plugin

Buat file baru di `plugins/`, contoh `plugins/halo.js`:

```js
import { definePlugin } from 'habibih-bailys-zapo'

export default definePlugin({
  name: 'halo',
  commands: [
    {
      name: 'halo',
      description: 'Sapa bot',
      category: 'umum',
      async handler(ctx) {
        await ctx.reply(`Halo, ${ctx.pushName ?? 'teman'}!`)
      }
    }
  ]
})
```

Plugin dimuat otomatis saat start. File yang diawali `_` atau `.` diabaikan.

## 8. Tombol Native Flow

```js
await ctx.replyButtons({
  body: 'Pilih aksi:',
  footer: 'Contoh tombol',
  buttons: [
    { id: '.ping', text: 'Ping' },
    { id: '.menu', text: 'Menu' }
  ]
})
```

ID tombol yang sama dengan nama perintah akan otomatis menjalankan perintah tersebut.

## 9. Deploy

PM2:

```bash
npm install -g pm2
pm2 start index.js --name bot-wa
pm2 logs bot-wa
pm2 save
```

Docker (opsional): mount folder `starter` sebagai volume, jalankan `npm install && npm start`, dan pastikan folder `.auth` persisten.
