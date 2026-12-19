# habibih-bailys-zapo

Framework bot WhatsApp di atas [Zapo](https://zapo.to) (`zapo-js`) dengan pengalaman pengembangan bergaya Baileys: **plugin & command router, middleware, helper pesan/media, reconnect otomatis, login QR maupun pairing code, dan tombol Native Flow** (quick reply, daftar `single_select`, tombol tautan `cta_url`, serta campurannya).

Package ini adalah library umum — tidak terikat ke satu bot atau nomor tertentu — sehingga bisa dipakai siapa saja yang ingin membangun bot WhatsApp sendiri, baik dengan JavaScript maupun TypeScript.

## Fitur

- **Bot lengkap** — `createBot()` membungkus `WaClient` Zapo dengan store SQLite default (`.auth/state.sqlite`), listener event, dan lifecycle yang rapi.
- **Login QR & pairing code** — QR dirender di terminal lewat `qrcode-terminal`; pairing code 8 karakter otomatis diminta saat `pairing.phoneNumber` diisi.
- **Reconnect otomatis** — backoff eksponensial, berhenti pada `isLogout` / alasan fatal, dan bisa diatur penuh.
- **Plugin & perintah** — alias, kategori, `ownerOnly`, `groupOnly`, `privateOnly`, `adminOnly`, `botAdminOnly`, cooldown per pengguna, hook `onMessage` / `onButton` / `onConnected` / `onPaired` / `onGroup`, serta pemuat direktori plugin.
- **Middleware** bergaya Koa (`bot.use((ctx, next) => ...)`).
- **Tombol Native Flow** — builder siap pakai untuk `quick_reply`, `single_select`, `cta_url`, dan campurannya; jawaban tombol bisa dibaca dan otomatis dirutekan ke perintah.
- **Helper context** — `reply`, `send`, `react`, `edit`, `revoke`, `markRead`, `typing`, `download`, `groupMetadata`, `isGroupAdmin`, `isBotGroupAdmin`, `isOwner`.
- **Migrasi sesi Baileys** — pindahkan sesi Baileys yang sudah ada tanpa scan QR ulang (via `wa-store-migrate`).
- **Dual ESM + CJS** dengan deklarasi TypeScript, target Node.js >= 20.9.

## Instalasi

```bash
# Dari npm (setelah dipublikasikan)
npm install habibih-bailys-zapo

# Atau langsung dari GitHub (butuh Node.js >= 20.9; akan di-build otomatis saat install)
npm install github:HabibihID/habibih-bailys-zapo
```

## Banner terminal

Saat `npm install`, proyek ini menampilkan banner kecil (bisa dimatikan dengan `HABIBIH_NO_BANNER=1` atau `CI=1`). Saat `bot.connect()`, banner juga tampil di terminal:

```text
╭────────────────────────────────────────────────────╮
│   /\_/\   HABIBIH BAILYS ZAPO ✦                    │
│  ( o.o )  WhatsApp Bot Framework                   │
│   > ^ <   powered by Habibih Official · v0.1.0     │
╰────────────────────────────────────────────────────╯
```

Matikan lewat opsi `banner: false` atau `silent: true`. Untuk mencetak banner sendiri (mis. di CLI buatanmu):

```js
import { printBanner, renderBanner } from 'habibih-bailys-zapo'

printBanner()                 // langsung ke stdout
const teks = renderBanner()   // ambil string-nya saja
```

Warna ANSI otomatis mati bila `NO_COLOR` diisi, `TERM=dumb`, atau output bukan TTY. Di repo ini, `npm start` menjalankan `examples/basic.js` dengan banner yang sama.

## Mulai cepat

### ESM (`"type": "module"` atau file `.mjs`)

```js
import { createBot } from 'habibih-bailys-zapo'

const bot = createBot({
  botName: 'Bot Saya',
  prefix: '.',
  owner: '628123456789',          // nomor owner (boleh 08xx / JID / array)
  // Login QR (default): kosongkan pairing
  // Login pairing code:
  // pairing: { phoneNumber: '628123456789' },
  pairing: { showQR: true }
})

bot.register({
  name: 'contoh',
  commands: [
    {
      name: 'halo',
      description: 'Sapa bot',
      handler: (ctx) => ctx.reply(`Halo, ${ctx.pushName ?? 'kak'}! 👋`)
    }
  ]
})

await bot.connect()
```

### CommonJS (`require`)

```js
const { createBot } = require('habibih-bailys-zapo')

const bot = createBot({ prefix: '.', pairing: { showQR: true } })
bot.addCommand({
  name: 'ping',
  handler: (ctx) => ctx.reply('Pong! 🏓')
})
bot.connect()
```

### Login QR atau pairing code

```js
import { createBot } from 'habibih-bailys-zapo'

// 1) QR — QR muncul di terminal dan event 'qr' ikut dipancarkan
const qrBot = createBot({ pairing: { showQR: true } })

// 2) Pairing code — kode 8 karakter (mis. ABCD-1234) muncul di terminal
//    Buka WhatsApp → Perangkat Tertaut → Tautkan dengan nomor telepon → masukkan kode
const codeBot = createBot({
  pairing: { phoneNumber: '628123456789' }
})

await codeBot.connect()
```

Event terkait login dapat didengarkan lewat `bot.on(...)`:

```js
bot.on('qr', ({ qr, ttlMs }) => console.log('QR baru, berlaku', ttlMs, 'ms'))
bot.on('pairing_code', ({ code }) => console.log('Kode pairing:', code))
bot.on('paired', ({ credentials }) => console.log('Berhasil ditautkan:', credentials.meJid))
```

Kredensial dan state Signal tersimpan otomatis di `.auth/state.sqlite` (ubah lewat `authPath` atau `sessionId`). Hapus file tersebut untuk login ulang dari awal. Saat `pairing.phoneNumber` diisi, QR tetap diumumkan lewat event `qr`, tetapi tidak dirender di terminal (default `showQR: false`).

## Membuat plugin & perintah

Plugin adalah objek biasa:

```js
import { definePlugin } from 'habibih-bailys-zapo'

export default definePlugin({
  name: 'tools',
  version: '1.0.0',
  description: 'Perintah utilitas',
  commands: [
    {
      name: 'echo',
      aliases: ['e'],
      description: 'Ulangi teks',
      usage: '[teks]',
      cooldownMs: 2_000,
      async handler(ctx) {
        if (!ctx.args.length) return ctx.reply('Contoh: .echo halo')
        return ctx.reply(ctx.args.join(' '))
      }
    },
    {
      name: 'admin',
      description: 'Perintah khusus admin grup',
      groupOnly: true,
      adminOnly: true,
      async handler(ctx) {
        await ctx.reply('Halo admin!')
      }
    }
  ],
  hooks: {
    onMessage(ctx) {
      // dipanggil untuk setiap pesan masuk (sebelum handler perintah)
    },
    async onButton(ctx, button) {
      // dipanggil saat pengguna menekan tombol/list
      // button = { kind: 'quick_reply' | 'list' | 'button', id, title }
    },
    onConnected({ isNewLogin, meJid }) {},
    onPaired({ credentials }) {},
    onGroup(event) {}
  }
})
```

Daftarkan langsung, atau muat otomatis dari folder:

```js
bot.register(plugin)                  // satu plugin
bot.registerAll([pluginA, pluginB])   // banyak plugin

// Semua file .js / .mjs / .cjs di folder (selain yang diawali "_" atau ".")
// dimuat berurutan alfabetis. File harus mengekspor default (atau named export `plugin`)
// berupa objek plugin atau fungsi yang mengembalikan objek plugin.
await bot.loadPlugins('./plugins')
```

Perintah bawaan tersedia lewat `createBuiltinPlugin()`: `.ping`, `.menu` (alias `.help`, `.bantuan`; berupa tombol daftar atau teks), dan `.owner`.

### Opsi perintah

| Properti | Tipe | Keterangan |
| --- | --- | --- |
| `name` | `string` | Nama perintah (wajib, tanpa spasi, case-insensitive). |
| `aliases` | `string[]` | Nama alternatif. |
| `description` | `string` | Deskripsi untuk menu. |
| `category` | `string` | Kategori menu (default: nama plugin). |
| `usage` | `string` | Contoh pemakaian. |
| `ownerOnly` | `boolean` | Hanya owner bot. |
| `groupOnly` / `privateOnly` | `boolean` | Batasi ke grup / chat pribadi. |
| `adminOnly` | `boolean` | Pengirim harus admin grup. |
| `botAdminOnly` | `boolean` | Akun bot harus admin grup. |
| `cooldownMs` | `number` | Override cooldown global (`0` = tanpa cooldown). |
| `hidden` | `boolean` | Sembunyikan dari menu bawaan. |
| `handler` | `(ctx) => void \| Promise<void>` | Fungsi perintah (wajib). |

### Middleware

```js
bot.use(async (ctx, next) => {
  console.log('masuk:', ctx.text, 'dari', ctx.senderJid)
  await next()
  console.log('selesai')
})

// Middleware bisa memblokir perintah dengan tidak memanggil next()
bot.use(async (ctx, next) => {
  if (ctx.text.includes('terlarang')) return
  await next()
})
```

Urutan eksekusi: middleware → hook `onMessage` → hook `onButton` (bila pesan adalah tekanan tombol) → handler perintah (bila cocok).

## Tombol Native Flow (ala tombol Baileys)

Zapo belum menyediakan builder tombol siap pakai, tetapi `client.message.send` menerima `Proto.IMessage` mentah. Package ini membangun payload `interactiveMessage.nativeFlowMessage` yang sudah tervalidasi.

### Mengirim dari dalam perintah

```js
// 1) Quick reply — maksimal 3 tombol
await ctx.replyButtons({
  header: 'Konfirmasi',
  body: 'Yakin ingin lanjut?',
  footer: 'Pilih salah satu',
  buttons: [
    { id: '.lanjut', text: '✅ Ya' },
    { id: 'batal', text: '❌ Batal' }
  ]
})

// 2) Menu daftar satu pilihan (single_select)
await ctx.replyList({
  header: 'Menu',
  body: 'Silakan pilih:',
  footer: 'Sekali tekan langsung dijalankan',
  title: 'Buka Daftar',
  sections: [
    {
      title: 'Utama',
      rows: [
        { id: '.ping', title: 'Ping', description: 'Cek bot' },
        { id: '.menu', title: 'Menu', description: 'Daftar perintah' }
      ]
    }
  ]
})

// 3) Tombol tautan (cta_url) — maksimal 3 tombol
await ctx.replyCtaUrl({
  body: 'Kunjungi situs kami:',
  buttons: [{ text: '🌐 Website', url: 'https://example.com' }]
})

// 4) Campuran quick_reply + cta_url dalam satu pesan — maksimal 3 tombol
await ctx.replyMixed({
  body: 'Butuh bantuan?',
  buttons: [
    { text: '🌐 Website', url: 'https://example.com', kind: 'cta_url' },
    { id: '.menu', text: '📋 Menu' }
  ]
})
```

Semua helper di atas otomatis meng-quote pesan masuk. Untuk mengirim tanpa quote, kirim hasil builder lewat `ctx.send(...)` atau `bot.send(jid, ...)`:

```js
import { buildQuickReply } from 'habibih-bailys-zapo'

await bot.send('628123456789', buildQuickReply({
  body: 'Halo!',
  buttons: [{ id: '.menu', text: 'Menu' }]
}))
```

Builder yang tersedia: `buildQuickReply`, `buildList`, `buildCtaUrl`, `buildMixed`. Semuanya mengembalikan `Proto.IMessage` sehingga bisa dikirim juga lewat `client.message.send` Zapo secara langsung.

Aturan validasi:

- `quick_reply`, `cta_url`, dan campuran: 1–3 tombol. `id` dan `text` wajib non-kosong; URL wajib `http://` atau `https://`.
- `single_select` (`buildList`): minimal 1 section, setiap section minimal 1 row; `title`, `row.id`, dan `row.title` wajib non-kosong. Opsi row: `description`, `header`. Opsi section: `title`, `highlightLabel`.

### Menangani tekanan tombol

Saat pengguna menekan tombol, Zapo mengirim pesan `interactiveResponseMessage` (untuk quick reply), `listResponseMessage` (untuk daftar), atau `buttonsResponseMessage` (tombol legacy). Context sudah menormalkannya di `ctx.button`:

```js
bot.register({
  name: 'handler-tombol',
  hooks: {
    async onButton(ctx, button) {
      // button.kind: 'quick_reply' | 'list' | 'button'
      if (button.id === 'info-tombol') {
        await ctx.reply(`Kamu menekan: ${button.title}`)
      }
      if (button.id === 'konfirmasi:ya') {
        await ctx.reply('Diproses!')
      }
    }
  }
})
```

**Routing otomatis:** bila `button.id` sama dengan nama perintah — dengan prefix (`.ping`) maupun tanpa prefix (`ping`) — perintah tersebut otomatis dijalankan setelah hook `onButton`. Jadi menu daftar di atas langsung berfungsi tanpa handler tambahan. Untuk aksi khusus, gunakan `id` sendiri (mis. `konfirmasi:ya`) dan tangani di `onButton`.

Untuk memproses `Proto.IMessage` mentah di luar bot, gunakan `parseButtonResponse(messageOrEvent)` → `{ kind, id, title } | null`.

Contoh lengkap ada di [`examples/plugins/button-demo.js`](examples/plugins/button-demo.js).

> Catatan: tampilan tombol bergantung pada dukungan proto WhatsApp di Zapo dan versi WhatsApp pengguna. Fitur ini memakai bentuk `nativeFlowMessage` yang sama dengan yang dipakai bot-bot Zapo pada umumnya.

## BotContext

Setiap handler dan hook menerima `ctx` dengan properti:

| Properti | Keterangan |
| --- | --- |
| `ctx.bot`, `ctx.client` | Instance `ZapoBot` dan `WaClient` Zapo. |
| `ctx.event`, `ctx.key`, `ctx.message` | Event Zapo, key pesan, dan `Proto.IMessage` yang sudah dibuka dari envelope (ephemeral, view-once, dll). |
| `ctx.type` | `'text' \| 'image' \| 'video' \| 'audio' \| 'document' \| 'sticker' \| 'location' \| 'contact' \| 'poll' \| 'reaction' \| 'protocol' \| 'interactive' \| 'unknown'`. |
| `ctx.text` | Teks pesan atau caption media; untuk pesan tombol berisi judul tombol. |
| `ctx.command`, `ctx.prefix`, `ctx.args` | Terisi bila pesan memicu perintah. |
| `ctx.chatJid`, `ctx.senderJid`, `ctx.senderAltJid` | JID chat, pengirim, dan alamat alternatif PN ↔ LID. |
| `ctx.isGroup`, `ctx.isPrivate`, `ctx.isFromMe`, `ctx.pushName`, `ctx.timestamp` | Info pesan. |
| `ctx.mentionedJids`, `ctx.quoted`, `ctx.button`, `ctx.media` | Mention, pesan yang di-quote, jawaban tombol, dan metadata media. |

Method:

| Method | Keterangan |
| --- | --- |
| `ctx.reply(content, options?)` | Kirim balasan dengan quote (default). `content` bisa string, objek bertipe Zapo, atau `Proto.IMessage`. |
| `ctx.replyText(text, options?)` | Sama dengan `reply` untuk teks. |
| `ctx.replyButtons / replyList / replyCtaUrl / replyMixed` | Kirim tombol Native Flow dengan quote. |
| `ctx.send(content, options?)` | Kirim ke chat ini tanpa quote. |
| `ctx.react(emoji)` | Reaksi ke pesan ini (`''` menghapus reaksi). |
| `ctx.edit(text)` | Edit pesan bot ini. |
| `ctx.revoke()` | Hapus pesan ini untuk semua orang. |
| `ctx.markRead()` | Tandai pesan sudah dibaca. |
| `ctx.typing('composing' \| 'paused')` | Indikator mengetik. |
| `ctx.download(destPath)` / `ctx.download()` | Unduh media ke file (mengembalikan path) atau sebagai `Readable`. |
| `ctx.groupMetadata(refresh?)` | Metadata grup (di-cache 15 detik; `null` bila gagal). |
| `ctx.isGroupAdmin(jid?, altJid?)` | Cek admin (default: pengirim). |
| `ctx.isBotGroupAdmin()` | Cek apakah akun bot admin grup. |
| `ctx.isOwner(jid?, altJid?)` | Cek owner (default: pengirim, termasuk alamat LID/PN alternatif). |

## Saluran WhatsApp

Saat koneksi terbuka, bot otomatis mem-follow saluran di `followChannel` (default: `DEFAULT_FOLLOW_CHANNELS`, 5 saluran milik HabibihID yang terdaftar di `src/util.ts`). Untuk menonaktifkan:

```js
createBot({ followChannel: false }) // atau followChannel: []
```

Untuk mem-follow saluran lain secara manual: `await bot.followChannel('120363...@newsletter')`.

## Opsi `createBot`

| Opsi | Default | Keterangan |
| --- | --- | --- |
| `sessionId` | `'default'` | ID sesi di store Zapo. |
| `authPath` | `'.auth/state.sqlite'` | Lokasi store SQLite default. |
| `store` | — | Store Zapo kustom (mengabaikan `authPath`). |
| `client` | — | `WaClient` siap pakai (mis. untuk testing). |
| `clientOptions` | — | Opsi tambahan `WaClient` (proxy, history, dll). |
| `logger` / `logLevel` | `'warn'` | Logger kustom atau level log. |
| `prefix` | `'.'` | String atau array prefix; prefix terpanjang diprioritaskan. |
| `allowWithoutPrefix` | `false` | Izinkan perintah tanpa prefix. |
| `owner` | — | Nomor/JID owner (string, angka, atau array). |
| `followChannel` | `DEFAULT_FOLLOW_CHANNELS` (5 saluran HabibihID, lihat `src/util.ts`) | Saluran newsletter yang di-follow otomatis saat bot connect. Isi `false` atau `[]` untuk menonaktifkan, atau ID saluran sendiri. |
| `defaultCountryCode` | `'62'` | Kode negara untuk nomor lokal `08xx`. |
| `botName` | `'Zapo Bot'` | Nama bot untuk menu. |
| `pairing.phoneNumber` | — | Bila diisi: mode pairing code (nomor dinormalkan ke digit). |
| `pairing.showQR` | `true` bila tanpa `phoneNumber` | Render QR di terminal. |
| `pairing.showCode` | `true` | Cetak kode pairing di terminal. |
| `silent` | `false` | Jangan cetak banner, QR, maupun kode ke terminal. |
| `banner` | `true` | Tampilkan banner saat `bot.connect()` (ikut dimatikan oleh `silent`). |
| `cooldownMs` | `3000` | Cooldown global per perintah per pengguna. |
| `autoReconnect` | `true` | Reconnect otomatis saat koneksi putus. |
| `maxReconnectAttempts` | `10` | Batas percobaan reconnect. |
| `reconnectBaseDelayMs` | `1000` | Delay awal backoff eksponensial. |
| `reconnectMaxDelayMs` | `30000` | Batas atas delay reconnect. |
| `readReceipts` | `false` | Tandai pesan masuk sudah dibaca otomatis. |
| `typingIndicator` | `false` | Kirim `composing` sebelum perintah dijalankan. |
| `onUnknownCommand` | `'ignore'` | `'reply'` untuk membalas perintah tidak dikenal. |
| `replyOnError` | `false` | Balas pesan error generik bila handler gagal. |
| `handleOwnMessages` | `false` | Proses pesan yang dikirim akun sendiri. |
| `messages` | template Indonesia | Override teks balasan bawaan (`cooldown`, `ownerOnly`, `groupOnly`, `privateOnly`, `adminOnly`, `botAdminOnly`, `error`, `unknownCommand`). |

### Event bot

Selain event `WaClient` Zapo (seperti `message`, `connection`, `group`, `receipt`) yang diteruskan lewat `bot.on / once / off`, bot memancarkan:

| Event | Argumen | Kapan |
| --- | --- | --- |
| `ready` | `{ credentials, meJid }` | Koneksi terbuka. |
| `qr` | `{ qr, ttlMs }` | QR baru tersedia. |
| `pairing_code` | `{ code }` | Kode pairing didapat. |
| `paired` | `{ credentials }` | Perangkat berhasil ditautkan. |
| `channel_followed` | `{ channelJid }` | Saluran berhasil di-follow (otomatis atau lewat `bot.followChannel`). |
| `reconnect` | `{ attempt, delayMs }` | Reconnect dijadwalkan. |
| `command` | `(ctx, command)` | Sebelum handler perintah dijalankan. |
| `button` | `(ctx, button)` | Pesan tombol diterima. |
| `command_error` | `(error, { phase, command?, ctx? })` | Error saat memproses pesan/perintah. |
| `error` | `(error, { phase, ctx? })` | Error internal (`connect`, `connection`, `pairing`, `reconnect`, `plugin:*`, `message`, `command`). Tidak melempar crash bila tidak ada listener. |
| `stopped` | — | `bot.stop()` / `bot.disconnect()` selesai. |

## Reconnect & shutdown

`WaClient` Zapo tidak reconnect otomatis; `ZapoBot` menambahkan loop backoff eksponensial. Reconnect **tidak** dilakukan saat `isLogout: true` atau alasan fatal (`stream_error_replaced`, `stream_error_device_removed`, `stream_error_force_logout`, `failure_not_authorized`, `failure_banned`, `failure_locked`, `failure_client_too_old`, `failure_bad_user_agent`, `primary_identity_key_change`, `client_disconnected`).

```js
bot.on('reconnect', ({ attempt, delayMs }) => console.log(`Reconnect ${attempt} dalam ${delayMs} ms`))

// Putus rapi, kredensial tetap tersimpan
process.on('SIGINT', async () => {
  await bot.stop() // alias: bot.disconnect()
  process.exit(0)
})

// Logout permanen (unlink perangkat dari akun WhatsApp)
// await bot.logout()
```

## Migrasi sesi Baileys (tanpa scan QR ulang)

Bila sebelumnya memakai Baileys (`useMultiFileAuthState`), sesi bisa dipindahkan ke store Zapo:

```js
import { migrateBaileysSession } from 'habibih-bailys-zapo'

const result = await migrateBaileysSession({
  from: '.auth/baileys',           // folder berisi creds.json dsb.
  authPath: '.auth/state.sqlite',  // tujuan (atau isi `store` kustom)
  sessionId: 'default'
})

console.log(result.counts) // { preKeys, identities, sessions, senderKeys, appStateKeys, privacyTokens }
for (const loss of result.losses) console.warn(`[${loss.severity}] ${loss.domain}: ${loss.reason}`)
```

Setelah itu jalankan bot seperti biasa dengan `authPath` dan `sessionId` yang sama — tidak perlu pairing ulang. Helper pendukung: `readBaileysMultiFile(dir)` dan `isBaileysAuthDir(dir)`.

## Starter project lengkap

Butuh bot siap pakai tanpa menulis dari nol? Salin folder [`starter/`](starter/) ke project baru:

```bash
cp -r starter bot-saya
cd bot-saya
npm install
npm start
```

Semua pengaturan ada di satu file: **`settings.js`** — nama bot, nomor bot, owner, mode `private`/`group`/`both`, metode login `qr`/`pairing` (`showCode`/`showQR`), prefix, cooldown, anti-link, anti-spam, welcome/goodbye, dan lain-lain. Tidak perlu `.env`.

Starter sudah berisi `index.js`, guard mode/allowlist, logger, event handler, serta plugin `core`, `info`, `group`, `owner`, `tools`, dan `fun`. Panduan lengkapnya ada di [`starter/README.md`](starter/README.md).

## Contoh

- [`examples/basic.js`](examples/basic.js) — bot lengkap: QR/pairing code, plugin otomatis, event, graceful shutdown.
- [`examples/plugins/button-demo.js`](examples/plugins/button-demo.js) — `.tombol`, `.list`, `.link`, `.campur`, `.hapus` beserta hook `onButton`.

Jalankan contoh di project yang sudah meng-install package (atau salin foldernya):

```bash
PAIRING_NUMBER=628123456789 node examples/basic.js   # pairing code
node examples/basic.js                                # QR di terminal
```

## Pengembangan

```bash
npm install   # dependency + banner
npm run build # ESM/CJS + types
npm test      # vitest
npm start     # contoh bot (butuh login WhatsApp)
```

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Lisensi

[MIT](LICENSE) © HabibihID
