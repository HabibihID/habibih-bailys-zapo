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

- Perintah bawaan: `.ping`, `.menu`, `.owner`
- Info: `.id`, `.groupid`, `.waktu`, `.runtime`
- Grup: `.kick`, `.add`, `.promote`, `.demote`, `.link`, `.revoke`, `.open`, `.close`, `.welcome`, `.goodbye`, `.antilink`, `.groupinfo`
- Owner: `.self`, `.broadcast`, `.leave`, `.say`, `.tagall`, `.stats`
- Tools: `.calc`, `.fetch`, `.save` (kirim media dengan caption `.save`), `.media`
- Fun: `.quote`, `.dadu`, `.koin`, `.pantun`, `.pilih`
- Middleware: mode private/group, allowlist, anti-link, anti-spam
- Welcome/goodbye otomatis (opsional)
- Reconnect otomatis + banner terminal
- Graceful shutdown saat `Ctrl+C` / `SIGTERM`

## 6. Menambah plugin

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

## 7. Tombol Native Flow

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

## 8. Deploy

PM2:

```bash
npm install -g pm2
pm2 start index.js --name bot-wa
pm2 logs bot-wa
pm2 save
```

Docker (opsional): mount folder `starter` sebagai volume, jalankan `npm install && npm start`, dan pastikan folder `.auth` persisten.
