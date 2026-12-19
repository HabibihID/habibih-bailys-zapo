// ============================================================================
//  index.js — Entry point bot
// ----------------------------------------------------------------------------
//  Jalankan: npm start
//  Semua konfigurasi ada di settings.js, bukan di file ini.
// ============================================================================

import { resolve } from 'node:path'
import { createBot, createBuiltinPlugin } from 'habibih-bailys-zapo'
import settings from './settings.js'
import { attachEvents } from './lib/events.js'
import { createGuard } from './lib/guard.js'
import { logger } from './lib/logger.js'

const pairingNumber = String(settings.login.phoneNumber ?? '').replace(/\D+/g, '')
const usePairing = settings.login.method === 'pairing' && pairingNumber.length >= 6

if (settings.login.method === 'pairing' && !usePairing) {
  logger.warn('LOGIN_METHOD=pairing tetapi BOT_NUMBER kosong; fallback ke QR')
}

const bot = createBot({
  botName: settings.botName,
  owner: settings.owner,
  defaultCountryCode: settings.defaultCountryCode,
  prefix: settings.prefix,
  allowWithoutPrefix: settings.allowWithoutPrefix,
  sessionId: settings.sessionId,
  authPath: resolve(settings.authPath),
  logger,
  pairing: usePairing
    ? { phoneNumber: pairingNumber, showQR: false, showCode: true }
    : { showQR: true, showCode: false },
  silent: settings.silent,
  banner: settings.banner,
  cooldownMs: Number.isFinite(settings.cooldownMs) ? settings.cooldownMs : 3000,
  autoReconnect: settings.autoReconnect,
  maxReconnectAttempts: settings.maxReconnectAttempts,
  readReceipts: settings.readReceipts || settings.features.autoRead,
  typingIndicator: settings.typingIndicator,
  onUnknownCommand: settings.onUnknownCommand,
  replyOnError: settings.replyOnError,
  followChannel: settings.followChannel
})

// Middleware global: mode private/group, allowlist, anti-link, anti-spam.
bot.use(createGuard(settings))

// Perintah bawaan: .ping, .menu, .owner
bot.register(createBuiltinPlugin())

// Plugin lokal (folder ./plugins)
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
  login: usePairing ? 'pairing' : 'qr',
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
