// Guard global: mode privat/grup, allowlist, anti-link, anti-spam.
// Middleware berjalan sebelum plugin dan perintah.

import { digitsFromJid, isGroupJid, hasLink, cleanJid, phoneFromJid, validPhone } from './helpers.js'
import { logger } from './logger.js'

const spamState = new Map()

let duplicateWarned = false

/**
 * Cek sekali nama/alias perintah yang dobel. Cuma menulis peringatan di
 * log, bot tetap jalan. Dipanggil saat pesan pertama masuk karena daftar
 * plugin baru lengkap setelah loadPlugins selesai.
 */
function warnDuplicateCommands(instance) {
  if (duplicateWarned) return
  const commands = Array.isArray(instance?.commands) ? instance.commands : []
  if (commands.length === 0) return
  duplicateWarned = true
  const seen = new Map()
  const duplicates = new Set()
  for (const command of commands) {
    for (const key of [command?.name, ...(Array.isArray(command?.aliases) ? command.aliases : [])]) {
      if (!key) continue
      const token = String(key).toLowerCase()
      if (seen.has(token)) duplicates.add(`${token} (${seen.get(token)} & ${command.name})`)
      else seen.set(token, command?.name ?? token)
    }
  }
  if (duplicates.size > 0) {
    logger.warn('ada perintah/alias dobel', { duplicates: [...duplicates].join(', ') })
  }
}

function allowed(list, values) {
  if (!Array.isArray(list) || list.length === 0) return true
  const set = new Set(list.map((item) => cleanJid(String(item))))
  return values.some((value) => value && set.has(cleanJid(value)))
}

function isAllowedUser(settings, ctx) {
  const allowedUsers = Array.isArray(settings.allowedUsers) ? settings.allowedUsers : []
  const candidates = [ctx.senderJid, ctx.senderAltJid, phoneFromJid(ctx.senderJid) ? ctx.senderJid : null]
    .filter(Boolean)
    .map(cleanJid)
  for (const item of allowedUsers) {
    const bare = cleanJid(String(item))
    if (candidates.includes(bare)) return true
    const phone = phoneFromJid(bare)
    if (phone) {
      const pnJid = `${phone}@s.whatsapp.net`
      if (candidates.includes(pnJid)) return true
    }
  }
  return false
}

/** Nomor bot sendiri: dari settings, atau dari kredensial sesi kalau settings kosong. */
function ownPhoneNumber(settings, ctx) {
  const configured = validPhone(settings.phoneNumber)
  if (configured) return configured
  try {
    for (const jid of ctx.bot?.getSelfJids?.() ?? []) {
      const phone = phoneFromJid(jid)
      if (phone) return phone
    }
  } catch {
    // kredensial belum siap; biarkan kosong
  }
  return ''
}

export function createGuard(settings) {
  const features = settings.features ?? {}

  return async function guard(ctx, next) {
    try {
      warnDuplicateCommands(ctx.bot)

      // Pesan sendiri hanya diproses di chat diri sendiri, biar balasan bot
      // di chat lain tidak memicu perintah (anti-loop).
      if (ctx.isFromMe) {
        const ownPhone = ownPhoneNumber(settings, ctx)
        const selfChat = !ctx.isGroup && !isGroupJid(ctx.chatJid) && ctx.isPrivate !== false
        const chatPhone = digitsFromJid(ctx.chatJid) || digitsFromJid(ctx.senderAltJid ?? '')
        logger.info('pesan sendiri masuk', {
          chatJid: ctx.chatJid,
          senderAltJid: ctx.senderAltJid ?? '-',
          text: String(ctx.text ?? '').slice(0, 40)
        })
        if (!selfChat || !ownPhone || chatPhone !== ownPhone) return

        // Di chat diri sendiri, pengirimnya ya nomor bot sendiri. Anggap owner
        // hanya untuk context pesan ini, bukan untuk semua orang.
        try {
          ctx.isOwner = () => true
        } catch {
          // kalau properti tidak bisa ditimpa, lanjut saja
        }
      }

      const group = isGroupJid(ctx.chatJid) || ctx.isGroup

      // Mode bot
      if (settings.mode === 'private' && group) return
      if (settings.mode === 'group' && !group) return

      // Allowlist grup
      const allowedGroups = Array.isArray(settings.allowedGroups) ? settings.allowedGroups : []
      if (group && allowedGroups.length > 0 && !allowed(allowedGroups, [ctx.chatJid])) {
        if (settings.replyBlocked) await ctx.reply(settings.messages.blocked)
        return
      }

      // Allowlist user (owner selalu boleh)
      const allowedUsers = Array.isArray(settings.allowedUsers) ? settings.allowedUsers : []
      const senderIsOwner = ctx.isOwner()
      if (!group && !senderIsOwner && allowedUsers.length > 0 && !isAllowedUser(settings, ctx)) {
        if (settings.replyBlocked) await ctx.reply(settings.messages.blocked)
        return
      }

      // Anti-link (hanya grup, admin & owner dikecualikan)
      if (features.antiLink && group && !senderIsOwner) {
        const isAdmin = await ctx.isGroupAdmin().catch(() => false)
        if (!isAdmin && hasLink(ctx.text)) {
          await ctx.reply(settings.messages.antiLink).catch(() => {})
          if (ctx.key?.id) await ctx.revoke().catch(() => {})
          return
        }
      }

      // Anti-spam sederhana (3 pesan / 5 detik)
      if (features.antiSpam) {
        const key = `${ctx.chatJid}:${ctx.senderJid}`
        const now = Date.now()
        const entry = spamState.get(key) ?? { count: 0, since: now, warned: false }
        if (now - entry.since > 5000) {
          entry.count = 0
          entry.since = now
          entry.warned = false
        }
        entry.count += 1
        if (entry.count > 3) {
          if (!entry.warned) {
            entry.warned = true
            await ctx.reply(settings.messages.antiSpam).catch(() => {})
          }
          spamState.set(key, entry)
          return
        }
        spamState.set(key, entry)
        if (spamState.size > 2000) spamState.clear()
      }

    } catch (error) {
      logger.error('guard gagal', { error: error instanceof Error ? error.message : String(error) })
      return
    }

    // Jalankan handler tepat satu kali; error di handler tidak boleh mematikan bot.
    try {
      await next()
    } catch (error) {
      logger.error('handler gagal', { error: error instanceof Error ? error.message : String(error) })
    }
  }
}
