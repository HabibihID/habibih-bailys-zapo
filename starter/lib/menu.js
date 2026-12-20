// Menu custom starter: teks, gambar/video dari folder media, dan info owner.
// File ini sengaja tidak mengimpor library WhatsApp supaya bisa dites tanpa koneksi.

import { readdir, readFile, stat } from 'node:fs/promises'
import { extname, isAbsolute, resolve } from 'node:path'
import { digitsFromJid, formatDuration, normalizeOwnerList, truncate, validPhone } from './helpers.js'

export const CAPTION_LIMIT = 1024

const DEFAULT_MENU = {
  verifiedBadge: true,
  badge: '☑️',
  ownerName: '',
  showOwnerNumber: true,
  mediaDir: './media',
  mediaFile: '',
  mediaMaxMB: 5,
  footer: ''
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
// Urutan tampil kategori. Nama urutan di sini juga dipakai untuk deteksi
// bentrok alias perintah antar kategori (lihat lib/guard.js).
const CATEGORY_ORDER = [
  'umum',
  'info',
  'grup',
  'group',
  'owner',
  'tools',
  'fun',
  'hiburan',
  'core',
  'lainnya'
]

const mediaCache = new Map()

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

export function menuConfig(settings) {
  const raw = settings?.menu && typeof settings.menu === 'object' ? settings.menu : {}
  return { ...DEFAULT_MENU, ...raw }
}

/** Centang hanya hiasan teks. Bisa dimatikan lewat settings.menu.verifiedBadge. */
export function menuBadge(settings) {
  const config = menuConfig(settings)
  if (config.verifiedBadge === false) return ''
  return String(config.badge ?? '☑️').trim()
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

function visibleCommands(commands) {
  if (!Array.isArray(commands)) return []
  return commands.filter(
    (command) => command && typeof command.name === 'string' && command.name && !command.hidden
  )
}

function categoryLabel(category) {
  const text = String(category || 'lainnya').replace(/[-_]+/g, ' ').trim() || 'lainnya'
  return text.toUpperCase()
}

function categoryRank(category) {
  const index = CATEGORY_ORDER.indexOf(String(category || '').toLowerCase())
  return index === -1 ? CATEGORY_ORDER.length : index
}

/** Daftar perintah lengkap per kategori. Hidden tidak ikut. */
export function buildCommandList(commands, prefix = '.') {
  const list = visibleCommands(commands)
  if (list.length === 0) return 'Belum ada perintah yang bisa ditampilkan.'

  const mainPrefix = prefixList(prefix)[0]
  const groups = new Map()
  for (const command of list) {
    const key = String(command.category || 'lainnya')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(command)
  }

  const sorted = [...groups.entries()].sort((a, b) => {
    const rank = categoryRank(a[0]) - categoryRank(b[0])
    return rank !== 0 ? rank : a[0].localeCompare(b[0])
  })

  const blocks = []
  for (const [category, items] of sorted) {
    const lines = [`*${categoryLabel(category)}*`]
    for (const command of items) {
      const aliases = Array.isArray(command.aliases) ? command.aliases.filter(Boolean) : []
      const aliasText = aliases.length > 0 ? ` (${aliases.join(', ')})` : ''
      const description = command.description || command.usage || 'Tanpa deskripsi'
      lines.push(`• ${mainPrefix}${command.name}${aliasText} — ${description}`)
    }
    blocks.push(lines.join('\n'))
  }
  return blocks.join('\n\n')
}

/** Header menu: nama bot, nomor, owner, prefix, jumlah perintah, uptime. */
export function buildMenuHeader({ settings, commands = [], prefix, uptimeMs = 0 }) {
  const badge = menuBadge(settings)
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const owner = ownerInfo(settings)
  // Nomor bot: settings dulu, lalu kredensial sesi aktif (kalau sudah login).
  const botNumber =
    validPhone(settings?.phoneNumber) ||
    validPhone(settings?.botNumber) ||
    validPhone(settings?.runtimeBotNumber) ||
    ''
  const prefixes = prefixList(prefix ?? settings?.prefix).join(' ')
  const total = visibleCommands(commands).length

  const lines = [`*${botName}*${badge ? ` ${badge}` : ''}`]
  lines.push(`Nomor bot: ${botNumber || 'belum diisi di settings.js'}`)

  if (!owner.showNumber) {
    lines.push('Nomor owner: disembunyikan')
  } else if (owner.numbers.length === 0) {
    lines.push('Nomor owner: belum diisi di settings.js')
  } else {
    lines.push(
      `Nomor owner: ${owner.numbers.map((number) => `${number} (wa.me/${number})`).join(', ')}`
    )
  }

  if (owner.name) lines.push(`Nama owner: ${owner.name}`)
  lines.push(`Prefix: ${prefixes}`)
  lines.push(`Total perintah: ${total}`)
  lines.push(`Uptime: ${formatDuration(uptimeMs)}`)
  return lines.join('\n')
}

function menuFooter(settings) {
  const config = menuConfig(settings)
  const custom = String(config.footer ?? '').trim()
  if (custom) return custom
  if (menuBadge(settings)) return 'Centang di nama cuma hiasan, bukan verifikasi resmi WhatsApp.'
  return ''
}

export function buildMenuText({ settings, commands = [], prefix, uptimeMs = 0 }) {
  const header = buildMenuHeader({ settings, commands, prefix, uptimeMs })
  const list = buildCommandList(commands, prefix ?? settings?.prefix)
  const footer = menuFooter(settings)
  return [header, '', list, footer ? `\n${footer}` : ''].filter(Boolean).join('\n')
}

/** Caption pendek untuk media. Daftar perintah dikirim terpisah supaya tidak terpotong. */
export function buildMenuCaption({ settings, commands = [], prefix, uptimeMs = 0 }) {
  const header = buildMenuHeader({ settings, commands, prefix, uptimeMs })
  const note = 'Daftar perintah lengkap dikirim di pesan berikutnya.'
  return truncate([header, '', note].join('\n'), CAPTION_LIMIT - 24)
}

/** Teks untuk perintah .owner, dibuat konsisten dengan menu. */
export function buildOwnerText(settings) {
  const badge = menuBadge(settings)
  const botName = String(settings?.botName || 'Bot').trim() || 'Bot'
  const owner = ownerInfo(settings)
  const botNumber =
    validPhone(settings?.phoneNumber) ||
    validPhone(settings?.botNumber) ||
    validPhone(settings?.runtimeBotNumber) ||
    ''

  const lines = [`*${botName}*${badge ? ` ${badge}` : ''}`]
  if (owner.name) lines.push(`Nama owner: ${owner.name}`)

  if (!owner.showNumber) {
    lines.push('Nomor owner: disembunyikan')
  } else if (owner.numbers.length === 0) {
    lines.push('Nomor owner: belum diisi di settings.js')
  } else {
    lines.push('Nomor owner:')
    for (const number of owner.numbers) lines.push(`• ${number} (wa.me/${number})`)
  }

  lines.push(`Nomor bot: ${botNumber || 'belum diisi di settings.js'}`)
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
 * Baca file menu jadi Buffer. Cache kecil memakai mtime + ukuran, jadi file yang
 * diganti user tetap kebaca tanpa restart.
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
      return { ...found, data: cached.data }
    }

    const data = await readFile(found.path)
    if (!data || data.length === 0) return null
    mediaCache.set(found.path, {
      mtimeMs: info.mtimeMs,
      ctimeMs: info.ctimeMs,
      size: info.size,
      data
    })
    return { ...found, data }
  } catch {
    return null
  }
}

export function clearMenuMediaCache() {
  mediaCache.clear()
}

/**
 * Kirim menu. Kalau media ada, caption berisi header; daftar perintah dikirim
 * terpisah saat teks kepanjangan. Kalau media gagal, otomatis balik ke teks.
 */
export async function sendMenu(ctx, settings, logger) {
  const bot = ctx?.bot
  const commands = Array.isArray(bot?.commands) ? bot.commands : []
  const prefix = bot?.options?.prefix ?? settings?.prefix
  const uptimeMs = Number(bot?.uptimeMs) || 0
  // Sumber nomor bot: settings dulu; kalau masih placeholder, pakai kredensial
  // sesi yang sedang jalan supaya menu tetap tampil wajar.
  const runtimeBotNumber = bot?.getSelfJids?.()?.map(digitsFromJid).find(Boolean) ?? ''
  const menuSettings = runtimeBotNumber
    ? { ...settings, runtimeBotNumber }
    : settings
  const fullText = buildMenuText({ settings: menuSettings, commands, prefix, uptimeMs })
  const media = await readMenuMedia(settings)
  const maxBytes = Number(menuConfig(settings).mediaMaxMB) * 1024 * 1024
  const mediaTooLarge = media && maxBytes > 0 && media.data.length > maxBytes

  if (media) {
    if (mediaTooLarge) {
      logger?.warn?.('menu media terlalu besar, pakai teks', {
        path: media.path,
        sizeMB: (media.data.length / 1024 / 1024).toFixed(2),
        maxMB: menuConfig(settings).mediaMaxMB
      })
    }
  }

  if (media && !mediaTooLarge) {
    const longText = fullText.length > CAPTION_LIMIT
    const caption = longText
      ? buildMenuCaption({ settings: menuSettings, commands, prefix, uptimeMs })
      : fullText

    let mediaSent = false
    try {
      await ctx.reply({
        type: media.type,
        media: media.data,
        mimetype: media.mimetype,
        caption
      })
      mediaSent = true
    } catch (error) {
      logger?.warn?.('gagal kirim menu media, pakai teks', {
        path: media.path,
        error: errorMessage(error)
      })
    }

    if (mediaSent) {
      if (longText) {
        try {
          await ctx.reply(buildCommandList(commands, prefix))
        } catch (error) {
          logger?.warn?.('gagal kirim daftar perintah setelah media', {
            error: errorMessage(error)
          })
          try {
            await ctx.reply(fullText)
          } catch (fallbackError) {
            logger?.error?.('gagal kirim menu teks setelah media', {
              error: errorMessage(fallbackError)
            })
          }
        }
      }
      return { mode: 'media', path: media.path, caption }
    }
  }

  try {
    await ctx.reply(fullText)
    return { mode: 'text', text: fullText }
  } catch (error) {
    logger?.error?.('gagal kirim menu teks', { error: errorMessage(error) })
    return { mode: 'failed', text: fullText }
  }
}
