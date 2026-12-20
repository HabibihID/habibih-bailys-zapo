// ============================================================================
//  index.js — Entry point bot
// ----------------------------------------------------------------------------
//  Cukup jalankan: npm start
//  Semua pengaturan ada di settings.js — tidak perlu edit file ini.
// ============================================================================

import { resolve } from 'node:path'
import { createBot } from 'habibih-bailys-zapo'
import settings from './settings.js'
import { attachEvents } from './lib/events.js'
import { createGuard } from './lib/guard.js'
import { logger } from './lib/logger.js'
import { normalizeOwnerList, validPhone } from './lib/helpers.js'
import { createNodeStore, MIN_NODE_VERSION, nodeVersionOk } from './lib/store.js'

// Wajib Node 22.13+ (panel: pilih Node 22 atau 24). Di bawah itu modul
// node:sqlite belum tersedia tanpa flag, dan bot tidak memakai
// better-sqlite3 native sama sekali.
if (!nodeVersionOk()) {
  console.error(
    `Bot ini wajib Node ${MIN_NODE_VERSION} ke atas (sekarang ${process.versions.node}). ` +
      'Di panel Pterodactyl ganti versi Node server ke 22 atau 24, hapus folder node_modules, lalu npm install dan npm start lagi.'
  )
  process.exit(1)
}

// Nomor untuk pairing: pakai login.phoneNumber, kalau kosong pakai phoneNumber.
const requestedPairing = settings.login?.method === 'pairing'
const pairingNumber = validPhone(settings.login?.phoneNumber) || validPhone(settings.phoneNumber)

// Buang owner placeholder (mis. 628xxxxxxxxxx) supaya tidak jadi JID aneh.
// Nomor bot sendiri tidak dimasukkan ke sini; guard yang menanganinya khusus
// untuk pesan fromMe di chat diri sendiri.
const ownerList = normalizeOwnerList(settings.owner)

if (requestedPairing && !pairingNumber) {
  logger.warn(
    'Metode login "pairing" butuh nomor bot. Isi phoneNumber di settings.js lalu jalankan ulang. Sementara memakai QR.',
    { phoneNumber: settings.phoneNumber || '(kosong)' }
  )
}

const bot = createBot({
  botName: settings.botName,
  owner: ownerList,
  defaultCountryCode: settings.defaultCountryCode,
  prefix: settings.prefix,
  allowWithoutPrefix: settings.allowWithoutPrefix,
  sessionId: settings.sessionId,
  // Store sesi dengan driver 'node' (node:sqlite bawaan Node 22.13+).
  // Sengaja tidak memakai store default library (driver 'auto' bisa
  // memilih better-sqlite3 native yang gagal install di panel).
  store: createNodeStore(resolve(settings.authPath)),
  logger,
  // Login hanya dianggap pairing kalau metodenya pairing DAN nomor valid.
  pairing: requestedPairing && pairingNumber
    ? {
        phoneNumber: pairingNumber,
        showQR: Boolean(settings.login?.showQR),
        showCode: settings.login?.showCode !== false
      }
    : {
        // Fallback ke QR: pastikan QR tetap ditampilkan walau showQR=false.
        showQR: true,
        showCode: false
      },
  silent: settings.silent,
  banner: settings.banner,
  cooldownMs: Number.isFinite(settings.cooldownMs) ? settings.cooldownMs : 3000,
  autoReconnect: settings.autoReconnect,
  maxReconnectAttempts: settings.maxReconnectAttempts,
  readReceipts: settings.readReceipts || settings.features?.autoRead,
  typingIndicator: settings.typingIndicator,
  handleOwnMessages: settings.handleOwnMessages === true,
  onUnknownCommand: settings.onUnknownCommand,
  replyOnError: settings.replyOnError,
  followChannel: settings.followChannel
})

// Middleware global: mode private/group, allowlist, anti-link, anti-spam.
bot.use(createGuard(settings))

// Plugin lokal (folder ./plugins). Menu, ping, dan owner ada di plugins/menu.js.
try {
  await bot.loadPlugins(resolve(settings.pluginsDir))
} catch (error) {
  logger.error('gagal memuat plugin', {
    dir: settings.pluginsDir,
    error: error instanceof Error ? error.message : String(error)
  })
}

attachEvents(bot, settings)

logger.info('memulai bot', {
  name: settings.botName,
  mode: settings.mode,
  login: requestedPairing && pairingNumber ? 'pairing' : 'qr',
  plugins: bot.plugins.length,
  commands: bot.commands.length
})

try {
  await bot.connect()
} catch (error) {
  logger.error('gagal terhubung ke WhatsApp', {
    error: error instanceof Error ? error.message : String(error)
  })
  process.exitCode = 1
}

let stopping = false
async function shutdown(signal) {
  if (stopping) return
  stopping = true
  logger.info('menghentikan bot', { signal })
  try {
    await bot.stop()
  } catch (error) {
    logger.warn('gagal stop dengan rapi', {
      error: error instanceof Error ? error.message : String(error)
    })
  }
  // beri kesempatan log terakhir tercetak
  setTimeout(() => process.exit(process.exitCode ?? 0), 150).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

process.on('unhandledRejection', (reason) => {
  logger.error('unhandledRejection', {
    error: reason instanceof Error ? reason.message : String(reason)
  })
})

process.on('uncaughtException', (error) => {
  logger.error('uncaughtException', { error: error.message })
  void shutdown('uncaughtException')
})

export { bot }
