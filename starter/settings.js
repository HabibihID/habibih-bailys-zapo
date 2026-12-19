// ============================================================================
//  settings.js — Pusat konfigurasi bot
// ----------------------------------------------------------------------------
//  Semua yang biasanya kamu ubah ada di sini. Jangan hardcode di file lain.
//  Nilai bisa juga diisi lewat environment variable (lihat .env.example).
// ============================================================================

import { loadEnv } from './lib/env.js'

loadEnv()

const bool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback
  return ['1', 'true', 'yes', 'y', 'on'].includes(String(value).trim().toLowerCase())
}

const list = (value) => {
  if (value === undefined || value === null || value === '') return []
  if (Array.isArray(value)) return value
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

/** Mode bot: 'private' (hanya chat pribadi), 'group' (hanya grup), 'both'. */
const MODES = new Set(['private', 'group', 'both'])

function resolveMode(raw) {
  const mode = String(raw ?? 'both').trim().toLowerCase()
  return MODES.has(mode) ? mode : 'both'
}

/** Metode login: 'qr' atau 'pairing'. */
function resolveLogin(raw) {
  const login = String(raw ?? 'qr').trim().toLowerCase()
  return login === 'pairing' || login === 'code' ? 'pairing' : 'qr'
}

const login = resolveLogin(process.env.LOGIN_METHOD ?? 'qr')
const phoneNumber = String(process.env.BOT_NUMBER ?? '').replace(/\D+/g, '')

export const settings = {
  // ── Identitas bot ────────────────────────────────────────────────────────
  botName: process.env.BOT_NAME ?? 'Bot Habibih',
  /** Nomor WhatsApp bot (wajib untuk login pairing). Contoh: 628123456789 */
  phoneNumber,
  owner: list(process.env.OWNER_NUMBER ?? '628123456789'),
  defaultCountryCode: process.env.DEFAULT_COUNTRY_CODE ?? '62',

  // ── Mode kerja ───────────────────────────────────────────────────────────
  /** 'private' | 'group' | 'both' */
  mode: resolveMode(process.env.BOT_MODE ?? 'both'),
  /** Abaikan pesan dari grup yang tidak ada di daftar putih (kosong = semua grup). */
  allowedGroups: list(process.env.ALLOWED_GROUPS),
  /** Abaikan pesan dari nomor yang tidak ada di daftar putih (kosong = semua). */
  allowedUsers: list(process.env.ALLOWED_USERS),
  /** Balas pesan dari nomor/grup yang tidak diizinkan? */
  replyBlocked: bool(process.env.REPLY_BLOCKED, false),

  // ── Login ────────────────────────────────────────────────────────────────
  login: {
    method: login, // 'qr' | 'pairing'
    showQR: login === 'qr',
    showCode: login === 'pairing',
    /** Nomor untuk pairing code. Default memakai phoneNumber di atas. */
    phoneNumber
  },

  // ── Perilaku bot ─────────────────────────────────────────────────────────
  prefix: list(process.env.PREFIX ?? '.').length ? list(process.env.PREFIX ?? '.') : ['.'],
  allowWithoutPrefix: bool(process.env.ALLOW_WITHOUT_PREFIX, false),
  cooldownMs: Number(process.env.COOLDOWN_MS ?? 3000),
  autoReconnect: bool(process.env.AUTO_RECONNECT, true),
  maxReconnectAttempts: Number(process.env.MAX_RECONNECT_ATTEMPTS ?? 10),
  readReceipts: bool(process.env.READ_RECEIPTS, true),
  typingIndicator: bool(process.env.TYPING_INDICATOR, true),
  onUnknownCommand: process.env.ON_UNKNOWN_COMMAND === 'ignore' ? 'ignore' : 'reply',
  replyOnError: bool(process.env.REPLY_ON_ERROR, true),
  silent: bool(process.env.SILENT, false),
  banner: bool(process.env.BANNER, true),

  // ── Sesi ─────────────────────────────────────────────────────────────────
  sessionId: process.env.SESSION_ID ?? 'default',
  authPath: process.env.AUTH_PATH ?? './.auth/state.sqlite',

  // ── Saluran WhatsApp (opsional) ──────────────────────────────────────────
  /** false untuk menonaktifkan auto-follow. */
  followChannel: bool(process.env.FOLLOW_CHANNEL, true) ? undefined : false,

  // ── Fitur ────────────────────────────────────────────────────────────────
  features: {
    antiLink: bool(process.env.FEATURE_ANTILINK, false),
    antiSpam: bool(process.env.FEATURE_ANTISPAM, false),
    autoRead: bool(process.env.FEATURE_AUTOREAD, false),
    welcome: bool(process.env.FEATURE_WELCOME, false),
    goodbye: bool(process.env.FEATURE_GOODBYE, false)
  },

  // ── Teks kustom ──────────────────────────────────────────────────────────
  messages: {
    welcome: process.env.MSG_WELCOME ?? 'Selamat datang, @user! 👋',
    goodbye: process.env.MSG_GOODBYE ?? 'Sampai jumpa, @user! 👋',
    antiLink: process.env.MSG_ANTILINK ?? 'Link tidak diizinkan di grup ini.',
    antiSpam: process.env.MSG_ANTISPAM ?? 'Jangan spam, tunggu sebentar ya.',
    blocked: process.env.MSG_BLOCKED ?? 'Maaf, kamu tidak diizinkan memakai bot ini.'
  },

  // ── Plugin ───────────────────────────────────────────────────────────────
  pluginsDir: process.env.PLUGINS_DIR ?? './plugins'
}

export default settings
