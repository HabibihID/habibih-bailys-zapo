// Contoh bot lengkap memakai habibih-bailys-zapo.
//
// - Login QR (default) atau pairing code (isi pairing.phoneNumber)
// - Plugin otomatis dimuat dari folder ./plugins
// - Perintah bawaan: .ping, .menu, .owner
// - Tombol Native Flow (quick reply, list, cta_url, mixed) ada di plugins/button-demo.js
//
// Jalankan dari folder project yang sudah meng-install package ini:
//   node examples/basic.js
//
// Login QR  : biarkan pairing.phoneNumber kosong, QR akan muncul di terminal.
// Login kode: isi pairing.phoneNumber dengan nomor WhatsApp bot (mis. '628123456789').

import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createBot, createBuiltinPlugin } from 'habibih-bailys-zapo'

const here = dirname(fileURLToPath(import.meta.url))

const USE_PAIRING_CODE = process.env.PAIRING_NUMBER // mis. '628123456789'

const bot = createBot({
  botName: 'Bot Zapo',
  prefix: ['.', '!'],
  // Owner bot (boleh nomor lokal 08xx, nomor internasional, atau JID)
  owner: process.env.OWNER_NUMBER ?? '628123456789',
  // Path SQLite untuk menyimpan sesi; hapus file ini untuk login ulang
  authPath: '.auth/state.sqlite',
  pairing: USE_PAIRING_CODE
    ? { phoneNumber: USE_PAIRING_CODE }
    : { showQR: true },
  cooldownMs: 3_000,
  onUnknownCommand: 'reply',
  replyOnError: true,
  typingIndicator: true
})

// Perintah bawaan (.ping, .menu, .owner)
bot.register(createBuiltinPlugin())

// Muat semua plugin dari folder ./plugins (*.js)
await bot.loadPlugins(join(here, 'plugins'))

// Event bot
bot.on('ready', ({ meJid }) => {
  console.log(`Bot siap sebagai ${meJid ?? 'akun WhatsApp'}`)
})

bot.on('pairing_code', ({ code }) => {
  console.log(`Masukkan kode pairing: ${code}`)
})

bot.on('reconnect', ({ attempt, delayMs }) => {
  console.log(`Menyambung ulang (${attempt}) dalam ${delayMs} ms`)
})

bot.on('command_error', (error, info) => {
  console.error(`Perintah ${info.command?.name ?? '-'} gagal:`, error)
})

// Sambungkan ke WhatsApp (QR / pairing code akan tampil otomatis)
await bot.connect()

// Tutup dengan rapi saat Ctrl+C (kredensial tetap tersimpan)
process.on('SIGINT', async () => {
  await bot.stop()
  process.exit(0)
})
