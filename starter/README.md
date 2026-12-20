# Starter Bot WhatsApp — habibih-bailys-zapo

Starter lengkap siap pakai. **Semua pengaturan ada di satu file: `settings.js`.**
Tidak perlu `.env`, tidak perlu edit kode.

## 0. Persyaratan

- **Node.js 22.13+ wajib** (di panel Pterodactyl pilih Node **22** atau **24**;
  Node 20 / 22.0–22.12 tidak bisa start)
- `git` (untuk menarik dependency dari GitHub)

> Bot memakai `node:sqlite` bawaan Node (driver `node`), **tanpa**
> `better-sqlite3` native sama sekali. File `.npmrc` di starter ini sudah
> berisi `omit=optional`, jadi `npm install` tidak mencoba mengompilasi
> native addon dan tetap jalan di panel tanpa `make`/`g++`/`python3`.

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

Di panel Pterodactyl: pastikan versi Node server **22 atau 24** dulu.
Kalau habis ganti versi Node, hapus folder `node_modules` lama, lalu
`npm install` dan `npm start` lagi. Kalau muncul error
`optional dependency "better-sqlite3" is not installed`, itu tanda file
starter lama / Node di bawah 22.13 — pakai starter ini dan Node 22+.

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
    styledReply: true,           // header verified/styled reply di .menu
    channelId: '',               // 120363xxxxxxxxxx@newsletter, kosong = header mati
    channelName: '',             // nama channel di header, kosong = pakai botName
    ownerName: '',               // nama owner yang tampil di menu
    showOwnerNumber: true,
    mediaDir: './media',
    mediaFile: '',               // kosong = cari media/menu.* otomatis
    sendSound: true,             // sound MP3 terpisah di bawah menu
    soundFile: '',               // kosong = cari media/menu.mp3 otomatis
    thumbnailFile: '',           // kosong = media/menu-thumb.jpg otomatis
    uploadCacheFile: '',         // kosong = media/.menu-upload-cache.json
    font: 'smallcaps',           // font menu Unicode Small Caps, 'normal' = huruf biasa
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

Nomor yang masih placeholder (mis. `62xxxxxxxxxx`) dianggap kosong. Kalau `phoneNumber` belum diisi, menu dan `.owner` memakai nomor dari sesi yang sedang aktif setelah bot pernah login.

Kalau kode pairing tidak muncul padahal QR sudah siap, starter punya fallback: saat event QR pertama dan sesi belum terdaftar, bot meminta kode sekali lewat `requestPairingCode` lalu mencetaknya dengan format `XXXX-XXXX`. Permintaan hanya sekali per proses supaya tidak kena limit/429. Kalau sesi sudah pernah tertaut, fallback tidak dijalankan.

Sesi tersimpan di `sessions/state.sqlite`. Hapus file itu untuk login ulang.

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
- Menu custom: `.menu` menampilkan SATU pesan foto + caption identitas bot (nama bot, owner, nomor bot, nomor owner, prefix, total fitur, uptime) + tombol **Lihat Menu** saja (Semua Fitur ada di dalam list itu) — daftar fitur tidak langsung dikirim. Di bawahnya menyusul sound MP3 terpisah (`media/menu.mp3`, matikan dengan `menu.sendSound: false`)
- Daftar fitur dibuka lewat klik **Lihat Menu**, atau ketik `.menu all` (semua fitur) / `.menu fun` (satu kategori: umum, info, group, owner, tools, fun; `.menu grup` juga bisa). Di menu kategori/all ada tombol **⬅️ Kembali** (pilih kategori lain), **🏠 Menu Utama** (ke menu awal), dan **Lihat Menu**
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

## 6. Ganti gambar menu & sound MP3

Taruh file di folder `media/` dengan nama `menu`:

- Gambar: `menu.jpg`, `menu.jpeg`, `menu.png`, `menu.webp`
- Video: `menu.mp4`, `menu.mov`, `menu.mkv`, `menu.webm`

Bot mencari file itu otomatis setiap `.menu` dipakai. Kalau mau nama lain, isi `settings.menu.mediaFile` (mis. `'menu-baru.mp4'` atau `'./media/menu-baru.mp4'`). File yang diganti tetap kebaca tanpa restart karena bot mengecek mtime + ukuran file.

Satu pesan menu: foto di header, caption/body hanya berisi identitas bot + petunjuk, jadi tidak kepotong batas caption WhatsApp (±1024 karakter). Daftar fitur tidak dikirim sendiri; user membukanya lewat tombol **Lihat Menu** atau `.menu all` / `.menu <kategori>`.

Sound menu terpisah: taruh `media/menu.mp3`, bot mengirimnya sebagai pesan audio sendiri **di bawah** menu foto (bukan nempel di foto/video). Hasil upload foto + sound di-cache 24 jam **di disk** (`media/.menu-upload-cache.json`, dibuat bot sendiri — jangan dibagikan), jadi `.menu` berulang dan restart bot tidak upload ulang dan HP tidak download foto/sound berulang-ulang. Foto menu disertai thumbnail (`media/menu-thumb.jpg`, ganti/hapus kalau ganti foto) supaya preview langsung tampil; sound disertai durasi + waveform (`media/menu-waveform.json`) supaya player langsung tampil. Ganti file MP3-nya saja untuk ganti sound, atau set `menu.sendSound: false` untuk mematikan.

Kalau file tidak ada, rusak, atau gagal dikirim, bot otomatis mengirim satu pesan teks identitas + tombol Lihat Menu. Bot tidak crash dan user tetap dapat menu. Kalau tombol list gagal, bot mengirim petunjuk ketik `.menu all`.

Header **verified / styled reply**: kalau `settings.menu.channelId` diisi (`120363xxxxxxxxxx@newsletter`) dan `settings.menu.styledReply` tidak `false`, `.menu` dikirim dengan quote status berisi undangan channel (`newsletterAdminInviteMessage`), jadi di atas bubble menu tampil strip header status + nama channel (`settings.menu.channelName`, kosong = `botName`) seperti di SC. Ini tampilan quote lewat API quote zapo-js, bukan relayMessage/Meta AI. Kosongkan `channelId` atau set `styledReply: false` untuk mematikannya.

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

Docker (opsional): mount folder `starter` sebagai volume, jalankan `npm install && npm start`, dan pastikan folder `sessions` persisten.
