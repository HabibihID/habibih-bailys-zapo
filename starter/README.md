# Starter Bot WhatsApp — habibih-bailys-zapo

Starter lengkap siap pakai. Semua pengaturan ada di **`settings.js`** (atau `.env`), bukan di kode.

## 1. Instalasi

```bash
cd starter
npm install
cp .env.example .env
```

Edit `settings.js` **atau** `.env`:

```js
// settings.js
export const settings = {
  botName: 'Bot Habibih',
  phoneNumber: '628123456789',
  owner: ['628123456789'],
  mode: 'both',            // 'private' | 'group' | 'both'
  login: {
    method: 'pairing',     // 'qr' | 'pairing'
    phoneNumber: '628123456789'
  }
}
```

Atau lewat `.env`:

```env
BOT_NAME=Bot Habibih
BOT_NUMBER=628123456789
OWNER_NUMBER=628123456789
BOT_MODE=both
LOGIN_METHOD=pairing
```

## 2. Menjalankan

```bash
npm start       # produksi
npm run dev     # auto-reload saat file berubah
```

- **Login QR**: `LOGIN_METHOD=qr` (default), scan QR di terminal.
- **Login pairing**: `LOGIN_METHOD=pairing` + `BOT_NUMBER` terisi, lalu masukkan kode 8 karakter di WhatsApp → Perangkat Tertaut → Tautkan dengan nomor telepon.
- Sesi tersimpan di `.auth/state.sqlite`. Hapus file itu untuk login ulang.

## 3. Mode bot

| Mode | Perilaku |
| --- | --- |
| `private` | Hanya merespons chat pribadi. |
| `group` | Hanya merespons grup. |
| `both` | Keduanya. |

Tambahan:

- `ALLOWED_GROUPS` — daftar putih grup (pisahkan koma). Kosong = semua grup.
- `ALLOWED_USERS` — daftar putih nomor. Kosong = semua nomor.
- `REPLY_BLOCKED=true` — balas pesan yang diblokir.

## 4. Fitur yang sudah ada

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

## 5. Menambah plugin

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

## 6. Tombol Native Flow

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

## 7. Deploy

PM2:

```bash
npm install -g pm2
pm2 start index.js --name bot-wa
pm2 logs bot-wa
pm2 save
```

Docker (opsional): mount folder `starter` sebagai volume, jalankan `npm install && npm start`, dan pastikan folder `.auth` persisten.
