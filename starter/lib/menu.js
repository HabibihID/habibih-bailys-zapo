// Menu custom starter.
//
// Perilaku .menu (fix 2026-12-20):
// - .menu              -> SATU pesan: foto/video di header + caption
//                         identitas di body + tombol list "Lihat Menu".
//                         Daftar fitur TIDAK langsung dikirim, jadi caption
//                         tidak kepotong dan tidak ada pesan kedua.
// - .menu all          -> daftar semua fitur per kategori + tombol navigasi
//                         Kembali / Menu Utama / Lihat Menu di pesan terakhir.
// - .menu <kategori>   -> daftar fitur kategori itu saja, mis. .menu fun,
//                         .menu grup, .menu tools, + tombol navigasi yang sama.
// - .menu list         -> halaman pilih kategori (tujuan tombol Kembali).
// Klik baris di list "Lihat Menu" mengirim id ".menu all" / ".menu fun"
// dan seterusnya, yang oleh library otomatis dijalankan sebagai perintah.
//
// File ini sengaja tidak mengimpor library WhatsApp supaya bisa dites
// tanpa koneksi (mock ctx cukup punya reply() dan replyList()).

import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, resolve } from 'node:path'
import { digitsFromJid, formatDuration, normalizeOwnerList, phoneFromJid, truncate, validPhone } from './helpers.js'

export const CAPTION_LIMIT = 1024

const DEFAULT_MENU = {
  // Header verified / styled reply di .menu (quote status + channel).
  // false = matikan header, menu kembali quote pesan user biasa.
  styledReply: true,
  // ID channel WhatsApp, format 120363xxxxxxxxxx@newsletter.
  // Kosong = header styled reply mati.
  channelId: '',
  // Nama channel yang tampil di header. Kosong = pakai botName.
  channelName: '',
  ownerName: '',
  showOwnerNumber: true,
  mediaDir: './media',
  mediaFile: '',
  // Sound menu MP3 terpisah: dikirim sebagai pesan audio sendiri
  // setelah menu foto. false = matikan sound.
  sendSound: true,
  // Nama file sound di mediaDir. Kosong = cari media/menu.mp3 otomatis.
  soundFile: '',
  // Thumbnail foto menu (preview langsung tampil, HP tidak perlu
  // download foto penuh dulu). Kosong = cari media/menu-thumb.jpg.
  // Thumbnail yang lebih tua dari foto menu dianggap basi dan dilewati.
  thumbnailFile: '',
  // Cache descriptor hasil upload foto + sound, disimpan di disk supaya
  // restart bot tidak upload ulang (descriptor baru = HP download lagi).
  // Kosong = media/.menu-upload-cache.json. File ini dibuat bot sendiri,
  // jangan dibagikan (isinya kunci media).
  uploadCacheFile: '',
  footer: '',
  // Versi bot yang tampil di PROFILE menu.
  version: '1.0.0',
  // Cuaca di menu (Open-Meteo, tanpa API key). false = sembunyikan.
  showWeather: true,
  weatherCity: 'Cikande',
  latitude: -6.19,
  longitude: 106.42,
  timezone: 'Asia/Jakarta',
  // Font tampilan menu: 'smallcaps' = Unicode Small Caps (ᴀʙᴄᴅᴇꜰ...).
  // 'normal' / 'off' / false = huruf biasa.
  // Yang TIDAK diubah: perintah yang harus diketik (.menu all), nomor,
  // dan link wa.me, supaya tetap bisa disalin/diklik.
  font: 'smallcaps'
}

const MEDIA_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'mkv', 'webm']
const IMAGE_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif'
}
const VIDEO_MIME = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm'
}
const CATEGORY_ORDER = ['umum', 'core', 'info', 'grup', 'group', 'owner', 'tools', 'fun', 'hiburan']

// Nama kategori yang boleh diketik user -> kunci kategori aslinya.
const CATEGORY_ALIASES = {
  grup: 'group',
  group: 'group',
  hiburan: 'fun',
  fun: 'fun',
  alat: 'tools',
  tools: 'tools',
  umum: 'umum',
  core: 'umum',
  info: 'info',
  owner: 'owner'
}
const ALL_WORDS = new Set(['all', 'semua', 'semuanya', '*'])
const LIST_WORDS = new Set(['list', 'kategori', 'kembali', 'back'])

// Ikon + nama tampil tiap kategori, biar menu dan sheet Lihat Menu rapi
// dan konsisten. Kategori baru yang tidak dikenal pakai ikon folder.
const CATEGORY_META = {
  umum: { icon: '⭐', title: 'Umum' },
  core: { icon: '⭐', title: 'Umum' },
  info: { icon: 'ℹ️', title: 'Info' },
  group: { icon: '👥', title: 'Group' },
  grup: { icon: '👥', title: 'Group' },
  owner: { icon: '👑', title: 'Owner' },
  tools: { icon: '🛠️', title: 'Tools' },
  fun: { icon: '🎮', title: 'Fun' },
  hiburan: { icon: '🎮', title: 'Fun' }
}

function categoryMeta(category) {
  const key = categoryKey(category)
  if (CATEGORY_META[key]) return CATEGORY_META[key]
  const title = key.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  return { icon: '📂', title: title || 'Lainnya' }
}

const mediaCache = new Map()
// Hasil upload media menu ke WhatsApp di-cache 24 jam DAN disimpan ke
// disk (media/.menu-upload-cache.json). Descriptor yang sama dipakai
// ulang terus, jadi .menu berulang tidak upload ulang dan HP penerima
// mengenali file yang sama (tidak download foto/sound berulang-ulang),
// termasuk setelah bot restart. Dulu cache cuma di memori: tiap restart
// upload ulang -> descriptor baru -> HP download lagi.
// File diganti (mtime/ukuran berubah) -> cache otomatis tidak kepakai.
const uploadCache = new Map()
const UPLOAD_CACHE_TTL_MS = 24 * 60 * 60 * 1000
let uploadCacheLoadedFrom = null

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

export function menuConfig(settings) {
  const raw = settings?.menu && typeof settings.menu === 'object' ? settings.menu : {}
  return { ...DEFAULT_MENU, ...raw }
}

// Unicode Small Caps: huruf Latin jadi kapital kecil (a -> ᴀ, b -> ʙ).
// x tidak punya bentuk small cap resmi, jadi tetap x. Angka, emoji,
// tanda baca, dan huruf non-Latin (mis. こんにちは) tidak berubah.
const SMALL_CAPS = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ',
  i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ',
  q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x',
  y: 'ʏ', z: 'ᴢ'
}

export function smallCaps(text) {
  return String(text ?? '').replace(/[A-Za-z]/g, (c) => SMALL_CAPS[c.toLowerCase()] ?? c)
}

/** Teks tampilan menu sesuai settings.menu.font (default smallcaps). */
export function menuFontText(settings, text) {
  const font = menuConfig(settings).font
  if (font === false || font === 'normal' || font === 'off' || font === 'none') {
    return String(text ?? '')
  }
  return smallCaps(text)
}

/**
 * Header verified / styled reply untuk .menu, cara yang sama seperti SC:
 * menu di-quote ke pesan status berisi undangan channel
 * (newsletterAdminInviteMessage), jadi di atas bubble menu tampil strip
 * header "WhatsApp Business • Status" + nama channel.
 * Ini murni tampilan quote lewat API quote resmi zapo-js
 * (options.quote), bukan relayMessage dan bukan pesan Meta AI.
 * Matikan dengan settings.menu.styledReply: false, atau kosongkan
 * settings.menu.channelId.
 */
export function buildStyledReplyQuote(settings) {
  const config = menuConfig(settings)
  if (config.styledReply === false) return null
  const channelId = String(config.channelId ?? '').trim()
  if (!/^\d+@newsletter$/.test(channelId)) return null
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const channelName = String(config.channelName ?? '').trim() || botName
  return {
    id: '',
    participant: '0@s.whatsapp.net',
    remoteJid: 'status@broadcast',
    message: {
      newsletterAdminInviteMessage: {
        newsletterJid: channelId,
        newsletterName: channelName,
        caption: botName,
        inviteExpiration: 0
      }
    }
  }
}

/** Opsi kirim .menu: quote styled reply kalau aktif, selain itu undefined. */
export function styledReplyOptions(settings) {
  const quote = buildStyledReplyQuote(settings)
  return quote ? { quote } : undefined
}

export function ownerInfo(settings) {
  const config = menuConfig(settings)
  return {
    numbers: normalizeOwnerList(settings?.owner),
    name: String(config.ownerName ?? '').trim(),
    showNumber: config.showOwnerNumber !== false
  }
}

function prefixList(prefix) {
  if (Array.isArray(prefix)) {
    const list = prefix.filter((item) => typeof item === 'string' && item.length > 0)
    return list.length > 0 ? list : ['.']
  }
  if (typeof prefix === 'string' && prefix.length > 0) return [prefix]
  return ['.']
}

function mainPrefix(prefix, settings) {
  return prefixList(prefix ?? settings?.prefix)[0]
}

function visibleCommands(commands) {
  if (!Array.isArray(commands)) return []
  return commands.filter(
    (command) => command && typeof command.name === 'string' && command.name && !command.hidden
  )
}

function categoryKey(category) {
  return String(category || 'lainnya').trim().toLowerCase() || 'lainnya'
}

function categoryLabel(category) {
  const text = String(category || 'lainnya').replace(/[-_]+/g, ' ').trim() || 'lainnya'
  return text.toUpperCase()
}

function categoryRank(category) {
  const index = CATEGORY_ORDER.indexOf(categoryKey(category))
  return index === -1 ? CATEGORY_ORDER.length : index
}

/** Kelompokkan perintah per kategori, urutan kategori tetap rapi. */
export function groupCommands(commands) {
  const groups = new Map()
  for (const command of visibleCommands(commands)) {
    const key = categoryKey(command.category)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(command)
  }
  return [...groups.entries()]
    .sort((a, b) => {
      const rank = categoryRank(a[0]) - categoryRank(b[0])
      return rank !== 0 ? rank : a[0].localeCompare(b[0])
    })
    .map(([key, items]) => ({ key, label: categoryLabel(key), commands: items }))
}

/**
 * Terjemahkan argumen .menu:
 * - kosong            -> { kind: 'home' }     (foto + identitas + tombol)
 * - list/kembali      -> { kind: 'list' }     (pilih kategori)
 * - all/semua         -> { kind: 'all' }
 * - nama kategori     -> { kind: 'category', key }
 * - tidak dikenal     -> { kind: 'unknown', arg }
 */
export function resolveMenuArg(arg, commands = []) {
  const raw = Array.isArray(arg) ? arg[0] : arg
  const word = String(raw ?? '').trim().toLowerCase()
  if (!word) return { kind: 'home' }
  if (LIST_WORDS.has(word)) return { kind: 'list' }
  if (ALL_WORDS.has(word)) return { kind: 'all' }

  const wanted = CATEGORY_ALIASES[word] ?? word
  const groups = groupCommands(commands)
  const found = groups.find((group) => group.key === wanted || group.key === word)
  if (found) return { kind: 'category', key: found.key }
  // Kategori dikenal dari alias tapi bot ini tidak punya perintahnya.
  if (CATEGORY_ALIASES[word]) return { kind: 'category', key: wanted }
  return { kind: 'unknown', arg: word }
}

function commandLine(command, prefix, settings) {
  const aliases = Array.isArray(command.aliases) ? command.aliases.filter(Boolean) : []
  const aliasText = aliases.length > 0 ? ` (${aliases.join(', ')})` : ''
  const description = command.description || command.usage || 'Tanpa deskripsi'
  // Nama perintah + alias tetap huruf biasa (itu yang diketik user),
  // deskripsinya yang jadi small caps.
  return `• *${prefix}${command.name}*${aliasText} — ${menuFontText(settings, description)}`
}

/** Daftar perintah per kategori. onlyKey diisi = satu kategori saja. */
export function buildCommandList(commands, prefix = '.', onlyKey = '', settings) {
  const groups = groupCommands(commands).filter(
    (group) => !onlyKey || group.key === categoryKey(onlyKey)
  )
  if (groups.length === 0) {
    return menuFontText(settings, 'Belum ada perintah yang bisa ditampilkan.')
  }

  const main = prefixList(prefix)[0]
  return groups
    .map((group) => {
      const meta = categoryMeta(group.key)
      return [
        `${meta.icon} *${menuFontText(settings, group.label)}*`,
        ...group.commands.map((command) => commandLine(command, main, settings))
      ].join('\n')
    })
    .join('\n\n')
}


const WEATHER_CODES = {
  0: 'Cerah', 1: 'Cerah berawan', 2: 'Berawan', 3: 'Mendung',
  45: 'Berkabut', 48: 'Berkabut', 51: 'Gerimis', 53: 'Gerimis',
  55: 'Gerimis', 61: 'Hujan ringan', 63: 'Hujan', 65: 'Hujan lebat',
  80: 'Hujan ringan', 81: 'Hujan', 82: 'Hujan lebat',
  95: 'Badai petir', 96: 'Badai petir', 99: 'Badai petir'
}
let weatherCache = { at: 0, text: '' }

/** Cuaca sekarang dari Open-Meteo (cache 30 menit, gagal = kosong). */
export async function fetchWeatherText(settings, fetchImpl = globalThis.fetch) {
  const config = menuConfig(settings)
  if (config.showWeather === false || typeof fetchImpl !== 'function') return ''
  if (weatherCache.text && Date.now() - weatherCache.at < 30 * 60 * 1000) return weatherCache.text
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + encodeURIComponent(config.latitude) +
      '&longitude=' + encodeURIComponent(config.longitude) +
      '&current=temperature_2m,weather_code&timezone=' + encodeURIComponent(config.timezone || 'Asia/Jakarta')
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(2500) })
    if (!res.ok) return weatherCache.text
    const data = await res.json()
    const temp = Math.round(Number(data?.current?.temperature_2m))
    const desc = WEATHER_CODES[Number(data?.current?.weather_code)] || ''
    if (!Number.isFinite(temp)) return weatherCache.text
    const city = String(config.weatherCity || '').trim()
    weatherCache = { at: Date.now(), text: `${city ? city + ' ' : ''}${temp}°C${desc ? ' ' + desc : ''}` }
    return weatherCache.text
  } catch { return weatherCache.text }
}

function dateTimeLines(settings, now = new Date()) {
  const tz = menuConfig(settings).timezone || 'Asia/Jakarta'
  try {
    const tanggal = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }).format(now)
    const jam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(now).replace('.', ':')
    return { tanggal, jam: `${jam} WIB` }
  } catch { return { tanggal: '', jam: '' } }
}

function cleanDisplayName(value) {
  const name = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^@+/, '')
    .trim()
  if (!name || /^(user|unknown|null|undefined)$/i.test(name)) return ''
  return truncate(name, 40)
}

/**
 * Nama pengirim untuk sapaan menu.
 * Sumber utama pushName dari stanza WhatsApp (ctx.pushName /
 * ctx.event.pushName). Chat diri sendiri (fromMe) sering tidak membawa
 * pushName, jadi fallback ke nama owner; pengirim nomor owner juga
 * dikenali dari nomornya. Terakhir pakai nomor pengirim, bukan "@user".
 */
export function senderDisplayName(ctx, settings) {
  const candidates = [
    ctx?.pushName,
    ctx?.event?.pushName,
    ctx?.senderName,
    ctx?.event?.senderName,
    ctx?.name
  ]
  for (const candidate of candidates) {
    const name = cleanDisplayName(candidate)
    if (name) return name
  }

  const owner = ownerInfo(settings)
  const senderNumber =
    phoneFromJid(ctx?.senderJid) || phoneFromJid(ctx?.senderAltJid) || ''
  const botNumber =
    validPhone(settings?.phoneNumber) ||
    validPhone(settings?.runtimeBotNumber) ||
    ''
  if (
    ctx?.isFromMe ||
    ctx?.event?.key?.fromMe ||
    (senderNumber && (senderNumber === botNumber || owner.numbers.includes(senderNumber)))
  ) {
    const ownerName = cleanDisplayName(owner.name)
    if (ownerName) return ownerName
  }
  if (senderNumber) return senderNumber
  return 'Kak'
}

/** Identitas bot gaya contoh: header, sapaan, PROFILE, INFO cuaca/tanggal/jam. */
export function buildMenuHeader({ settings, commands = [], prefix, uptimeMs = 0, weather = '', now = new Date(), senderName = '', ctx = null }) {
  const config = menuConfig(settings)
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const shortName = botName.replace(/^bot\s+/i, '').trim() || botName
  const owner = ownerInfo(settings)
  const prefixes = prefixList(prefix ?? settings?.prefix).join(' ')
  const total = visibleCommands(commands).length
  const { tanggal, jam } = dateTimeLines(settings, now)

  const f = (text) => menuFontText(settings, text)
  const lines = [
    `──「 ✦ ${f(botName.toUpperCase().startsWith('BOT') ? botName.toUpperCase().replace(/^BOT\s+/, '') + ' BOT' : botName.toUpperCase())} ✦ 」──`,
    '',
    `こんにちは, @${f(cleanDisplayName(senderName) || senderDisplayName(ctx, settings))}!`,
    f(`Welcome to ${shortName} World.`),
    '',
    f('Your digital assistant is ready!'),
    '',
    `╭─「 ${f('PROFILE')} 」`,
    `│ 🤖 ${f('Bot')}     : ${f(shortName)}`,
    `│ 👑 ${f('Owner')}   : ${f(owner.name || shortName)}`,
    `│ ⚡ ${f('Version')} : ${config.version || '1.0.0'}`,
    `│ 🔧 ${f('Prefix')}  : ${prefixes}`,
    `│ 📚 ${f('Feature')} : ${total}`,
    `│ 💚 ${f('Status')}  : ${f('Online')}`,
    '╰──────────────',
    '',
    `╭─「 ${f('INFO')} 」`
  ]
  if (tanggal) lines.push(`│ 📅 ${f('Tanggal')} : ${f(tanggal)}`)
  if (jam) lines.push(`│ 🕘 ${f('Jam')}     : ${f(jam)}`)
  if (weather) lines.push(`│ 🌤️ ${f('Cuaca')}   : ${f(weather)}`)
  lines.push(`│ ⏱️ ${f('Uptime')}  : ${f(formatDuration(uptimeMs))}`)
  lines.push('╰──────────────')
  return lines.join('\n')
}

function menuFooter(settings) {
  const config = menuConfig(settings)
  return menuFontText(settings, String(config.footer ?? '').trim())
}

/** Petunjuk singkat cara membuka daftar fitur. */
export function buildMenuHint({ settings, commands = [], prefix }) {
  const main = mainPrefix(prefix, settings)
  const f = (text) => menuFontText(settings, text)
  // Perintah yang diketik tetap huruf biasa.
  return `👇 ${f('Klik')} *${f('Lihat Menu')}* ${f('di bawah, atau ketik')} *${main}menu all*.`
}

/**
 * Caption foto/video menu: identitas + petunjuk saja.
 * Sengaja TIDAK berisi daftar fitur, jadi tidak kepotong batas caption.
 */
export function buildMenuCaption({ settings, commands = [], prefix, uptimeMs = 0, weather = '', senderName = '', ctx = null }) {
  const header = buildMenuHeader({ settings, commands, prefix, uptimeMs, weather, senderName, ctx })
  const hint = buildMenuHint({ settings, commands, prefix })
  return truncate([header, '', hint].join('\n'), CAPTION_LIMIT - 24)
}

/** Teks .menu tanpa media: sama seperti caption, identitas + petunjuk. */
export function buildMenuHomeText({ settings, commands = [], prefix, uptimeMs = 0, weather = '', senderName = '', ctx = null }) {
  return buildMenuCaption({ settings, commands, prefix, uptimeMs, weather, senderName, ctx })
}

/** Teks lengkap .menu all / .menu <kategori>. */
export function buildMenuText({ settings, commands = [], prefix, uptimeMs = 0, onlyKey = '' }) {
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const main = mainPrefix(prefix, settings)
  const meta = onlyKey ? categoryMeta(onlyKey) : null
  const f = (text) => menuFontText(settings, text)
  const title = onlyKey
    ? `${meta.icon} *${f(`MENU ${categoryLabel(onlyKey)}`)}*`
    : `📋 *${f('MENU SEMUA FITUR')}*`
  const subtitle = onlyKey
    ? `🤖 ${f(botName)} • ${f('ketik')} *${main}menu* ${f('untuk menu utama')}`
    : `🤖 ${f(botName)} • ${visibleCommands(commands).length} ${f('fitur')}`
  const list = buildCommandList(commands, prefix ?? settings?.prefix, onlyKey, settings)
  // Untuk .menu all, judul kategori di daftar sudah cukup; untuk satu
  // kategori, baris judul kategori yang sama dibuang supaya tidak dobel
  // (dulu tampil "Menu OWNER" lalu "OWNER" lagi di bawahnya).
  const body =
    onlyKey && !list.startsWith('Belum ada')
      ? list.split('\n').slice(1).join('\n')
      : list
  const footer = menuFooter(settings)
  const nav = [
    '━━━━━━━━━━━━━━',
    `⬅️ *${f('Kembali')}* = ${f('pilih kategori lain')}`,
    `🏠 *${f('Menu Utama')}* = ${f('kembali ke menu awal')}`
  ].join('\n')
  return [title, subtitle, '', body, '', nav, footer ? `\n${footer}` : '']
    .filter(Boolean)
    .join('\n')
}

/**
 * Isi pesan list "Lihat Menu": baris Menu Utama, Menu Semua, lalu satu
 * baris per kategori. ID baris adalah perintahnya sendiri, jadi klik
 * langsung jalan. Deskripsi cukup jumlah fitur (perintahnya tidak
 * diulang di deskripsi, dulu tampil dobel dan berantakan).
 */
export function buildMenuListInput({ settings, commands = [], prefix, uptimeMs = 0 }) {
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const main = mainPrefix(prefix, settings)
  const groups = groupCommands(commands)
  const total = visibleCommands(commands).length
  const f = (text) => menuFontText(settings, text)

  // ID baris tetap perintah huruf biasa; yang small caps cuma tampilannya.
  const rows = [
    {
      id: `${main}menu`,
      title: `🏠 ${f('Menu Utama')}`,
      description: f('Kembali ke menu awal')
    },
    {
      id: `${main}menu all`,
      title: `📋 ${f('Semua Fitur')}`,
      description: f(`Lihat semua ${total} fitur`)
    },
    ...groups.map((group) => {
      const meta = categoryMeta(group.key)
      return {
        id: `${main}menu ${group.key}`,
        title: `${meta.icon} ${f(`Menu ${meta.title}`)}`,
        description: f(`${group.commands.length} fitur tersedia`)
      }
    })
  ]

  // Nama bot cukup sekali (di body). Header sengaja kosong: header + body
  // sama-sama nama bot bikin tampil dobel di WhatsApp.
  return {
    body: [`🤖 *${f(botName)}*`, `📂 ${f('Pilih kategori menu di bawah ini:')}`].join('\n'),
    footer: `📦 ${total} ${f('fitur')} • ⏱️ ${f('uptime')} ${f(formatDuration(uptimeMs))}`,
    title: f('Lihat Menu'),
    sections: [{ title: f('Kategori Menu'), rows }]
  }
}

/**
 * Tombol native-flow menu.
 * - variant 'home'       : Lihat Menu (list) saja. Semua Fitur sudah ada
 *                          sebagai baris di dalam list itu, jadi tidak
 *                          didobel jadi tombol terpisah di menu utama.
 * - variant 'navigation' : Kembali + Menu Utama + Lihat Menu
 *                          (dipakai di .menu all / .menu <kategori>)
 * - variant 'list'       : Menu Utama + Lihat Menu (halaman pilih kategori)
 * ID tombol adalah perintahnya sendiri, jadi klik langsung jalan:
 * Kembali -> .menu list, Menu Utama -> .menu.
 */
export function buildMenuButtons({ settings, commands = [], prefix, uptimeMs = 0, variant = 'home' }) {
  const main = mainPrefix(prefix, settings)
  const list = buildMenuListInput({ settings, commands, prefix, uptimeMs })
  const listButton = {
    name: 'single_select',
    buttonParamsJson: JSON.stringify({ title: list.title, sections: list.sections })
  }
  const quick = (text, id) => ({
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({ display_text: text, id })
  })
  const f = (text) => menuFontText(settings, text)
  if (variant === 'navigation') {
    return [
      quick(`⬅️ ${f('Kembali')}`, `${main}menu list`),
      quick(`🏠 ${f('Menu Utama')}`, `${main}menu`),
      listButton
    ]
  }
  if (variant === 'list') {
    return [quick(`🏠 ${f('Menu Utama')}`, `${main}menu`), listButton]
  }
  return [listButton]
}

/**
 * SATU pesan menu interaktif: body teks/caption + tombol native-flow,
 * dan untuk menu home foto/video di header.
 * Nama bot hanya muncul sekali, di awal body.
 * uploaded = hasil ctx.client.message.upload() atau null (tanpa foto).
 */
export function buildMenuInteractive({
  settings,
  commands = [],
  prefix,
  uptimeMs = 0,
  body,
  mediaType = '',
  uploaded = null,
  thumbnail = null,
  width = 0,
  height = 0,
  variant = 'home',
  senderName = '',
  ctx = null
}) {
  const text = body ?? buildMenuCaption({ settings, commands, prefix, uptimeMs, senderName, ctx })
  const message = {
    body: { text },
    nativeFlowMessage: {
      buttons: buildMenuButtons({ settings, commands, prefix, uptimeMs, variant }),
      messageVersion: 1
    }
  }
  if (uploaded && (mediaType === 'image' || mediaType === 'video')) {
    const fields = {
      url: uploaded.url,
      directPath: uploaded.directPath,
      mediaKey: uploaded.mediaKey,
      fileSha256: uploaded.fileSha256,
      fileEncSha256: uploaded.fileEncSha256,
      fileLength: uploaded.fileLength,
      mediaKeyTimestamp: uploaded.mediaKeyTimestamp,
      mimetype: uploaded.mimetype
    }
    if (mediaType === 'video') {
      if (uploaded.streamingSidecar) fields.streamingSidecar = uploaded.streamingSidecar
      if (uploaded.metadataUrl) fields.metadataUrl = uploaded.metadataUrl
    }
    // Thumbnail bikin preview foto langsung tampil di HP tanpa harus
    // download foto penuh dulu (dulu tampil tombol download 42 kB).
    if (thumbnail && thumbnail.length > 0) fields.jpegThumbnail = thumbnail
    if (mediaType === 'image' && width > 0 && height > 0) {
      fields.width = width
      fields.height = height
    }
    message.header = {
      hasMediaAttachment: true,
      [mediaType === 'image' ? 'imageMessage' : 'videoMessage']: fields
    }
  }
  return { interactiveMessage: message }
}

/** Teks untuk perintah .owner, dibuat konsisten dengan menu. */
export function buildOwnerText(settings) {
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const owner = ownerInfo(settings)
  const botNumber =
    validPhone(settings?.phoneNumber) ||
    validPhone(settings?.runtimeBotNumber) ||
    ''

  const f = (text) => menuFontText(settings, text)
  const lines = [`🤖 *${f(botName)}*`, '━━━━━━━━━━━━━━']
  if (owner.name) lines.push(`👤 *${f('Owner')}:* ${f(owner.name)}`)

  if (!owner.showNumber) {
    lines.push(`👑 *${f('Nomor owner')}:* ${f('disembunyikan')}`)
  } else if (owner.numbers.length === 0) {
    lines.push(`👑 *${f('Nomor owner')}:* ${f('belum diisi di')} settings.js`)
  } else {
    for (const number of owner.numbers) {
      lines.push(`👑 *${f('Nomor owner')}:* ${number}`)
      // Link wa.me tetap huruf biasa supaya bisa diklik.
      lines.push(`     wa.me/${number}`)
    }
  }

  lines.push(
    `📱 *${f('Nomor bot')}:* ${botNumber || `${f('belum diisi di')} settings.js`}`
  )
  const footer = menuFooter(settings)
  if (footer) lines.push('', footer)
  return lines.join('\n')
}

/** Tentukan tipe dan mimetype dari ekstensi file menu. */
export function mediaInfoForPath(filePath) {
  const ext = extname(String(filePath ?? '')).slice(1).toLowerCase()
  if (IMAGE_MIME[ext]) return { type: 'image', mimetype: IMAGE_MIME[ext] }
  if (VIDEO_MIME[ext]) return { type: 'video', mimetype: VIDEO_MIME[ext] }
  return null
}

async function isUsableFile(filePath) {
  try {
    const info = await stat(filePath)
    return info.isFile() && info.size > 0
  } catch {
    return false
  }
}

/**
 * Cari file menu.
 * - mediaFile kosong: cari media/menu.jpg|jpeg|png|webp|gif|mp4|mov|mkv|webm.
 * - mediaFile diisi: boleh nama file di mediaDir atau path relatif/absolut.
 */
export async function resolveMenuMedia(settings) {
  const config = menuConfig(settings)
  const dir = resolve(String(config.mediaDir || './media'))
  const configured = String(config.mediaFile ?? '').trim()

  if (configured) {
    const candidates = isAbsolute(configured)
      ? [configured]
      : configured.includes('/') || configured.includes('\\')
        ? [resolve(configured)]
        : [resolve(dir, configured), resolve(configured)]

    for (const candidate of candidates) {
      const info = mediaInfoForPath(candidate)
      if (info && (await isUsableFile(candidate))) return { path: candidate, ...info }
    }
    return null
  }

  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return null
  }

  for (const ext of MEDIA_EXTENSIONS) {
    const target = `menu.${ext}`
    const entry = entries.find((item) => item.isFile() && item.name.toLowerCase() === target)
    if (!entry) continue
    const filePath = resolve(dir, entry.name)
    const info = mediaInfoForPath(filePath)
    if (info && (await isUsableFile(filePath))) return { path: filePath, ...info }
  }
  return null
}

/**
 * Baca file menu jadi Buffer. Cache kecil memakai mtime + ukuran, jadi file
 * yang diganti user tetap kebaca tanpa restart.
 */
export async function readMenuMedia(settings) {
  const found = await resolveMenuMedia(settings)
  if (!found) return null

  try {
    const info = await stat(found.path)
    if (!info.isFile() || info.size <= 0) return null

    const cached = mediaCache.get(found.path)
    if (
      cached &&
      cached.mtimeMs === info.mtimeMs &&
      cached.ctimeMs === info.ctimeMs &&
      cached.size === info.size
    ) {
      return { ...found, data: cached.data, mtimeMs: info.mtimeMs, size: info.size }
    }

    const data = await readFile(found.path)
    if (!data || data.length === 0) return null
    mediaCache.set(found.path, {
      mtimeMs: info.mtimeMs,
      ctimeMs: info.ctimeMs,
      size: info.size,
      data
    })
    return { ...found, data, mtimeMs: info.mtimeMs, size: info.size }
  } catch {
    return null
  }
}


/** Dimensi gambar dari header file (JPEG/PNG/GIF), tanpa library. */
export function imageDimensions(data) {
  if (!data || data.length < 10) return null
  // PNG: IHDR di offset 16.
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) {
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
  }
  // GIF: lebar/tinggi little-endian di offset 6.
  if (data.toString('ascii', 0, 3) === 'GIF') {
    return { width: data.readUInt16LE(6), height: data.readUInt16LE(8) }
  }
  // JPEG: cari marker SOF0-SOF15 (selain DHT/JPG/DAC).
  if (data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < data.length) {
      if (data[offset] !== 0xff) break
      const marker = data[offset + 1]
      const length = data.readUInt16BE(offset + 2)
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: data.readUInt16BE(offset + 5), width: data.readUInt16BE(offset + 7) }
      }
      offset += 2 + length
    }
  }
  return null
}

/**
 * Baca thumbnail foto menu (media/menu-thumb.jpg). Thumbnail yang lebih
 * tua dari foto menu dianggap basi (foto sudah diganti user) dan
 * dilewati, supaya preview tidak menampilkan foto lama.
 */
export async function readMenuThumbnail(settings, media) {
  const config = menuConfig(settings)
  const dir = resolve(String(config.mediaDir || './media'))
  const configured = String(config.thumbnailFile ?? '').trim()
  const candidates = configured
    ? [isAbsolute(configured) ? configured : resolve(dir, configured)]
    : [resolve(dir, 'menu-thumb.jpg'), resolve(dir, 'menu-thumb.jpeg')]
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate)
      if (!info.isFile() || info.size <= 0 || info.size > 60000) continue
      if (media?.mtimeMs && info.mtimeMs < media.mtimeMs - 1000) continue
      const cached = mediaCache.get(candidate)
      if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
        return cached.data
      }
      const data = await readFile(candidate)
      if (!data || data.length === 0) continue
      mediaCache.set(candidate, { mtimeMs: info.mtimeMs, ctimeMs: info.ctimeMs, size: info.size, data })
      return data
    } catch {
      continue
    }
  }
  return null
}

const MP3_BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const MP3_BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }

/** Durasi MP3 (detik) dari frame header-nya, tanpa library. */
export function mp3DurationSeconds(data) {
  if (!data || data.length < 4) return 0
  let offset = 0
  // Lewati tag ID3v2 kalau ada.
  if (data.toString('ascii', 0, 3) === 'ID3' && data.length > 10) {
    const size =
      ((data[6] & 0x7f) << 21) | ((data[7] & 0x7f) << 14) | ((data[8] & 0x7f) << 7) | (data[9] & 0x7f)
    offset = 10 + size
  }
  let seconds = 0
  while (offset + 4 <= data.length) {
    if (data[offset] !== 0xff || (data[offset + 1] & 0xe0) !== 0xe0) {
      offset++
      continue
    }
    const version = (data[offset + 1] >> 3) & 0x03
    const layer = (data[offset + 1] >> 1) & 0x03
    const bitrateIndex = (data[offset + 2] >> 4) & 0x0f
    const rateIndex = (data[offset + 2] >> 2) & 0x03
    const padding = (data[offset + 2] >> 1) & 0x01
    if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) {
      offset++
      continue
    }
    const bitrate = (version === 3 ? MP3_BITRATES_V1 : MP3_BITRATES_V2)[bitrateIndex] * 1000
    const rate = MP3_RATES[version][rateIndex]
    const samples = version === 3 ? 1152 : 576
    const frameLength = Math.floor(((version === 3 ? 144 : 72) * bitrate) / rate) + padding
    if (frameLength < 4) {
      offset++
      continue
    }
    seconds += samples / rate
    offset += frameLength
  }
  return Math.round(seconds)
}

/**
 * Info tampilan sound: durasi + waveform dari media/menu-waveform.json
 * (dibuat sekali dari sound bawaan). File waveform yang lebih tua dari
 * sound dianggap basi; durasi lalu dihitung dari frame MP3-nya.
 * Dengan seconds + waveform, HP menampilkan player langsung, bukan
 * tombol download.
 */
export async function readMenuSoundInfo(settings, sound) {
  const fallback = { seconds: mp3DurationSeconds(sound?.data), waveform: null }
  const config = menuConfig(settings)
  const dir = resolve(String(config.mediaDir || './media'))
  const candidate = resolve(dir, 'menu-waveform.json')
  try {
    const info = await stat(candidate)
    if (!info.isFile() || info.size <= 0 || info.size > 10000) return fallback
    if (sound?.mtimeMs && info.mtimeMs < sound.mtimeMs - 1000) return fallback
    const parsed = JSON.parse(await readFile(candidate, 'utf8'))
    const waveform = Array.isArray(parsed?.waveform)
      ? Buffer.from(parsed.waveform.slice(0, 64).map((v) => Math.max(0, Math.min(100, Number(v) || 0))))
      : null
    return {
      seconds: Number(parsed?.seconds) > 0 ? Math.round(Number(parsed.seconds)) : fallback.seconds,
      waveform: waveform && waveform.length > 0 ? waveform : null
    }
  } catch {
    return fallback
  }
}

const SOUND_MIME = {
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg; codecs=opus',
  m4a: 'audio/mp4',
  wav: 'audio/wav'
}

/** Cari file sound menu: media/menu.mp3 (atau settings.menu.soundFile). */
export async function resolveMenuSound(settings) {
  const config = menuConfig(settings)
  if (config.sendSound === false) return null
  const dir = resolve(String(config.mediaDir || './media'))
  const configured = String(config.soundFile ?? '').trim()
  const candidates = configured
    ? isAbsolute(configured)
      ? [configured]
      : configured.includes('/') || configured.includes('\\')
        ? [resolve(configured)]
        : [resolve(dir, configured), resolve(configured)]
    : Object.keys(SOUND_MIME).map((ext) => resolve(dir, `menu.${ext}`))
  for (const candidate of candidates) {
    const ext = extname(candidate).slice(1).toLowerCase()
    if (SOUND_MIME[ext] && (await isUsableFile(candidate))) {
      return { path: candidate, type: 'audio', mimetype: SOUND_MIME[ext] }
    }
  }
  return null
}

/** Baca file sound menu jadi Buffer (cache mtime + ukuran, sama seperti media). */
export async function readMenuSound(settings) {
  const found = await resolveMenuSound(settings)
  if (!found) return null
  try {
    const info = await stat(found.path)
    if (!info.isFile() || info.size <= 0) return null
    const cached = mediaCache.get(found.path)
    if (
      cached &&
      cached.mtimeMs === info.mtimeMs &&
      cached.ctimeMs === info.ctimeMs &&
      cached.size === info.size
    ) {
      return { ...found, data: cached.data, mtimeMs: info.mtimeMs, size: info.size }
    }
    const data = await readFile(found.path)
    if (!data || data.length === 0) return null
    mediaCache.set(found.path, {
      mtimeMs: info.mtimeMs,
      ctimeMs: info.ctimeMs,
      size: info.size,
      data
    })
    return { ...found, data, mtimeMs: info.mtimeMs, size: info.size }
  } catch {
    return null
  }
}

/**
 * Kirim sound menu sebagai pesan audio MP3 TERPISAH (bukan nempel di
 * foto/video menu). Upload di-cache 6 jam seperti media menu, jadi
 * .menu berulang tidak upload ulang. Gagal kirim sound tidak menggagalkan
 * menu fotonya.
 */
export async function sendMenuSound(ctx, settings, logger) {
  const sound = await readMenuSound(settings)
  if (!sound) return false
  if (typeof ctx?.client?.message?.upload === 'function') {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { uploaded, fromCache } = await uploadMenuMedia(ctx, sound, {
          force: attempt > 0,
          settings
        })
        const soundInfo = await readMenuSoundInfo(settings, sound)
        try {
          await ctx.reply({
            audioMessage: {
              url: uploaded.url,
              directPath: uploaded.directPath,
              mediaKey: uploaded.mediaKey,
              fileSha256: uploaded.fileSha256,
              fileEncSha256: uploaded.fileEncSha256,
              fileLength: uploaded.fileLength,
              mediaKeyTimestamp: uploaded.mediaKeyTimestamp,
              mimetype: sound.mimetype,
              ptt: false,
              ...(soundInfo.seconds > 0 ? { seconds: soundInfo.seconds } : {}),
              ...(soundInfo.waveform ? { waveform: soundInfo.waveform } : {})
            }
          })
        } catch (sendError) {
          if (fromCache && attempt === 0) {
            await invalidateMenuUpload(sound, settings)
            continue
          }
          throw sendError
        }
        return true
      } catch (error) {
        logger?.warn?.('gagal kirim sound menu lewat upload, coba jalur biasa', {
          path: sound.path,
          error: errorMessage(error)
        })
        break
      }
    }
  }
  try {
    await ctx.reply({
      type: 'audio',
      media: sound.data,
      mimetype: sound.mimetype,
      ptt: false,
      fileName: 'menu.mp3'
    })
    return true
  } catch (error) {
    logger?.warn?.('gagal kirim sound menu', { path: sound.path, error: errorMessage(error) })
    return false
  }
}

export function clearMenuMediaCache() {
  mediaCache.clear()
  uploadCache.clear()
  uploadCacheLoadedFrom = null
}

function uploadCacheKey(media) {
  return `${media.path}|${media.mtimeMs ?? ''}|${media.size ?? media.data?.length ?? ''}`
}

function uploadCachePath(settings) {
  const config = menuConfig(settings)
  const configured = String(config.uploadCacheFile ?? '').trim()
  if (configured) return isAbsolute(configured) ? configured : resolve(configured)
  return resolve(String(config.mediaDir || './media'), '.menu-upload-cache.json')
}

// Descriptor upload berisi Uint8Array (mediaKey, hash). Di disk disimpan
// base64 supaya cache tetap hidup setelah bot restart.
function encodeDescriptor(value) {
  if (value instanceof Uint8Array) return { __u8: Buffer.from(value).toString('base64') }
  if (Array.isArray(value)) return value.map(encodeDescriptor)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeDescriptor(v)]))
  }
  return value
}

function decodeDescriptor(value) {
  if (value && typeof value === 'object' && typeof value.__u8 === 'string') {
    return Buffer.from(value.__u8, 'base64')
  }
  if (Array.isArray(value)) return value.map(decodeDescriptor)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeDescriptor(v)]))
  }
  return value
}

async function loadUploadCache(settings) {
  const file = uploadCachePath(settings)
  if (uploadCacheLoadedFrom === file) return
  uploadCacheLoadedFrom = file
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    for (const [key, entry] of Object.entries(parsed ?? {})) {
      if (entry && Date.now() - Number(entry.at) < UPLOAD_CACHE_TTL_MS && entry.uploaded) {
        uploadCache.set(key, { at: Number(entry.at), uploaded: decodeDescriptor(entry.uploaded) })
      }
    }
  } catch {
    // Belum ada cache di disk / rusak: mulai dari kosong, tidak fatal.
  }
}

async function saveUploadCache(settings) {
  const file = uploadCachePath(settings)
  try {
    const entries = {}
    for (const [key, entry] of uploadCache.entries()) {
      if (Date.now() - entry.at < UPLOAD_CACHE_TTL_MS) {
        entries[key] = { at: entry.at, uploaded: encodeDescriptor(entry.uploaded) }
      }
    }
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, JSON.stringify(entries), { mode: 0o600 })
  } catch {
    // Cache disk gagal ditulis: cache memori tetap jalan sesi ini.
  }
}

/**
 * Upload media menu ke WhatsApp dengan cache + 1x retry.
 * Descriptor hasil upload dipakai ulang selama file tidak berubah dan
 * cache belum kedaluwarsa (24 jam, tersimpan di disk), jadi .menu
 * berikutnya tidak upload lagi dan HP tidak download berulang.
 */
export async function uploadMenuMedia(ctx, media, { force = false, settings } = {}) {
  await loadUploadCache(settings)
  const key = uploadCacheKey(media)
  if (!force) {
    const cached = uploadCache.get(key)
    if (cached && Date.now() - cached.at < UPLOAD_CACHE_TTL_MS) {
      return { uploaded: cached.uploaded, fromCache: true }
    }
  }
  let lastError
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const uploaded = await ctx.client.message.upload(media.data, {
        type: media.type,
        mimetype: media.mimetype
      })
      const value = { ...uploaded, mimetype: uploaded.mimetype ?? media.mimetype }
      uploadCache.set(key, { at: Date.now(), uploaded: value })
      await saveUploadCache(settings)
      return { uploaded: value, fromCache: false }
    } catch (error) {
      lastError = error
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500))
    }
  }
  throw lastError
}

export async function invalidateMenuUpload(media, settings) {
  if (!media) return
  await loadUploadCache(settings)
  uploadCache.delete(uploadCacheKey(media))
  await saveUploadCache(settings)
}

/** Pecah teks panjang di batas paragraf supaya tidak kepotong WhatsApp. */
export function chunkText(text, max = 3500) {
  const value = String(text ?? '')
  if (value.length <= max) return [value]
  const chunks = []
  let current = ''
  for (const block of value.split('\n\n')) {
    const piece = current ? `${current}\n\n${block}` : block
    if (piece.length <= max) {
      current = piece
      continue
    }
    if (current) chunks.push(current)
    if (block.length <= max) {
      current = block
    } else {
      for (let i = 0; i < block.length; i += max) chunks.push(block.slice(i, i + max))
      current = ''
    }
  }
  if (current) chunks.push(current)
  return chunks
}

/**
 * Pecah daftar menu: potongan awal teks biasa (besar), potongan terakhir
 * cukup pendek untuk body pesan interaktif berbutton.
 */
export function splitMenuChunks(text, interactiveMax = 950) {
  const value = String(text ?? '')
  if (value.length <= interactiveMax) return [value]
  const blocks = value.split('\n\n')
  let tail = ''
  let i = blocks.length - 1
  while (i >= 0) {
    const piece = tail ? `${blocks[i]}\n\n${tail}` : blocks[i]
    if (piece.length > interactiveMax && tail) break
    tail = piece
    i--
    if (tail.length > interactiveMax) break
  }
  const head = blocks.slice(0, i + 1).join('\n\n')
  return [...(head ? chunkText(head, 3000) : []), tail]
}

async function replyLongText(ctx, text) {
  for (const chunk of chunkText(text)) await ctx.reply(chunk)
}

/**
 * Kirim menu sesuai argumen:
 * - home     : media (kalau ada) caption identitas + tombol Lihat Menu.
 *              Media/list gagal -> teks identitas + petunjuk, tidak crash,
 *              dan daftar fitur tetap tidak dikirim sendiri.
 * - list     : halaman pilih kategori (tujuan tombol Kembali).
 * - all      : daftar semua fitur, tombol Kembali/Menu Utama/Lihat Menu
 *              menempel di pesan terakhir.
 * - category : daftar fitur kategori itu + tombol navigasi yang sama.
 * - unknown  : beri tahu pilihan yang benar + tombol navigasi.
 */
export async function sendMenu(ctx, settings, logger, arg = '') {
  const bot = ctx?.bot
  const commands = Array.isArray(bot?.commands) ? bot.commands : []
  const prefix = bot?.options?.prefix ?? settings?.prefix
  const uptimeMs = Number(bot?.uptimeMs) || 0
  // phoneNumber di settings masih placeholder? pakai nomor sesi yang aktif.
  const runtimeBotNumber = bot?.getSelfJids?.()?.map(digitsFromJid).find(Boolean) ?? ''
  const menuSettings = runtimeBotNumber ? { ...settings, runtimeBotNumber } : settings
  const target = resolveMenuArg(arg, commands)
  const main = mainPrefix(prefix, settings)
  const f = (text) => menuFontText(settings, text)

  if (target.kind === 'list') {
    const input = buildMenuListInput({ settings: menuSettings, commands, prefix, uptimeMs })
    const text = [
      input.body,
      '',
      `${f('Klik')} *${f('Lihat Menu')}* ${f('untuk memilih,')}`,
      `${f('atau')} *${f('Menu Utama')}* ${f('untuk kembali ke awal.')}`
    ].join('\n')
    try {
      await ctx.reply(
        buildMenuInteractive({ settings: menuSettings, commands, prefix, uptimeMs, body: text, variant: 'list' })
      )
      return { mode: 'list', text }
    } catch (error) {
      logger?.warn?.('gagal kirim halaman pilih kategori, pakai teks polos', {
        error: errorMessage(error)
      })
    }
    try {
      await ctx.reply(
        `${text}\n\n${f('Ketik')} *${main}menu all* ${f('atau')} *${main}menu* ${f('untuk menu utama.')}`
      )
      return { mode: 'list', text, listSent: false }
    } catch (error) {
      logger?.error?.('gagal kirim halaman pilih kategori', { error: errorMessage(error) })
      return { mode: 'failed', text }
    }
  }

  if (target.kind === 'all' || target.kind === 'category') {
    const text = buildMenuText({
      settings: menuSettings,
      commands,
      prefix,
      uptimeMs,
      onlyKey: target.kind === 'category' ? target.key : ''
    })
    // Body pesan interaktif WhatsApp terbatas, jadi hanya potongan
    // terakhir (maks ±950 karakter) yang jadi pesan berbutton; bagian
    // awal dikirim teks biasa dalam potongan besar supaya tidak jadi
    // banyak bubble.
    const chunks = splitMenuChunks(text)
    try {
      for (let i = 0; i < chunks.length; i++) {
        const isLast = i === chunks.length - 1
        if (!isLast) {
          await ctx.reply(chunks[i])
          continue
        }
        try {
          await ctx.reply(
            buildMenuInteractive({
              settings: menuSettings, commands, prefix, uptimeMs,
              body: chunks[i], variant: 'navigation'
            })
          )
        } catch (buttonError) {
          logger?.warn?.('gagal kirim tombol navigasi menu, pakai teks polos', {
            error: errorMessage(buttonError)
          })
          await ctx.reply(
            `${chunks[i]}\n\n${f('Ketik')} *${main}menu* ${f('untuk menu utama atau')} *${main}menu list* ${f('untuk pilih kategori.')}`
          )
        }
      }
      return { mode: target.kind, key: target.key ?? 'all', text, chunks: chunks.length }
    } catch (error) {
      logger?.error?.('gagal kirim daftar menu', { error: errorMessage(error) })
      return { mode: 'failed', text }
    }
  }

  if (target.kind === 'unknown') {
    const choices = ['all', ...groupCommands(commands).map((group) => group.key)]
    const text = [
      `❌ ${f('Menu')} "${target.arg}" ${f('tidak ada.')}`,
      '',
      f('Pilihan yang tersedia:'),
      ...choices.map((choice) => `• *${main}menu ${choice}*`),
      '',
      f('Atau klik tombol di bawah ini.')
    ].join('\n')
    try {
      // Satu pesan: teks + tombol Kembali / Menu Utama / Lihat Menu.
      await ctx.reply(
        buildMenuInteractive({
          settings: menuSettings, commands, prefix, uptimeMs, body: text, variant: 'navigation'
        }),
        styledReplyOptions(settings)
      )
      return { mode: 'unknown', arg: target.arg, text }
    } catch (error) {
      logger?.error?.('gagal kirim menu tidak dikenal', { error: errorMessage(error) })
      return { mode: 'failed', text }
    }
  }

  // home: SATU pesan foto/video + caption identitas + tombol Lihat Menu.
  const weather = await fetchWeatherText(settings)
  const caption = buildMenuCaption({ settings: menuSettings, commands, prefix, uptimeMs, weather, ctx })
  const media = await readMenuMedia(settings)

  if (media && typeof ctx?.client?.message?.upload === 'function') {
    // Coba descriptor cache dulu; kalau kirimnya gagal (descriptor basi),
    // buang cache lalu upload ulang sekali sebelum fallback teks.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { uploaded, fromCache } = await uploadMenuMedia(ctx, media, {
          force: attempt > 0,
          settings: menuSettings
        })
        const thumbnail = await readMenuThumbnail(settings, media)
        const dimensions = media.type === 'image' ? imageDimensions(media.data) : null
        try {
          await ctx.reply(
            buildMenuInteractive({
              settings: menuSettings, commands, prefix, uptimeMs, body: caption,
              mediaType: media.type, uploaded, thumbnail,
              width: dimensions?.width ?? 0, height: dimensions?.height ?? 0
            }),
            styledReplyOptions(settings)
          )
        } catch (sendError) {
          if (fromCache && attempt === 0) {
            await invalidateMenuUpload(media, settings)
            continue
          }
          throw sendError
        }
        // Sound MP3 terpisah, muncul DI BAWAH menu foto.
        const soundSent = await sendMenuSound(ctx, settings, logger)
        return { mode: 'media', path: media.path, caption, listSent: true, fromCache, soundSent }
      } catch (error) {
        logger?.warn?.('gagal kirim menu satu pesan bermedia, coba tanpa media', {
          path: media.path,
          error: errorMessage(error)
        })
        break
      }
    }
  }

  // Tanpa media / upload gagal: tetap satu pesan teks + tombol.
  try {
    await ctx.reply(
      buildMenuInteractive({ settings: menuSettings, commands, prefix, uptimeMs, body: caption }),
      styledReplyOptions(settings)
    )
    const soundSent = await sendMenuSound(ctx, settings, logger)
    return { mode: 'text', caption, listSent: true, soundSent }
  } catch (error) {
    logger?.warn?.('gagal kirim menu interaktif, pakai teks polos', { error: errorMessage(error) })
  }
  try {
    await ctx.reply(caption, styledReplyOptions(settings))
    const soundSent = await sendMenuSound(ctx, settings, logger)
    return { mode: 'text', caption, listSent: false, soundSent }
  } catch (error) {
    logger?.error?.('gagal kirim menu teks', { error: errorMessage(error) })
    return { mode: 'failed', text: caption }
  }
}

/** Kirim tombol list Lihat Menu saja (satu pesan, nama bot sekali). */
export async function sendMenuList(ctx, settings, logger, { commands, prefix, uptimeMs } = {}) {
  const input = buildMenuListInput({ settings, commands, prefix, uptimeMs })
  if (typeof ctx?.replyList === 'function') {
    try {
      await ctx.replyList(input)
      return true
    } catch (error) {
      logger?.warn?.('gagal kirim tombol list menu, pakai petunjuk teks', {
        error: errorMessage(error)
      })
    }
  }
  try {
    await ctx.reply(buildMenuHint({ settings, commands, prefix }))
  } catch (error) {
    logger?.error?.('gagal kirim petunjuk menu', { error: errorMessage(error) })
    return false
  }
  return false
}
