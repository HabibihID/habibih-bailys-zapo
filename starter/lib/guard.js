// Guard global: mode privat/grup, allowlist, anti-link, anti-spam.
// Middleware berjalan sebelum plugin dan perintah.

import { isGroupJid, hasLink, cleanJid, phoneFromJid } from './helpers.js'
import { logger } from './logger.js'

const spamState = new Map()

function allowed(list, values) {
  if (!Array.isArray(list) || list.length === 0) return true
  const set = new Set(list.map((item) => cleanJid(String(item))))
  return values.some((value) => value && set.has(cleanJid(value)))
}

function isAllowedUser(settings, ctx) {
  const candidates = [ctx.senderJid, ctx.senderAltJid, phoneFromJid(ctx.senderJid) ? ctx.senderJid : null]
    .filter(Boolean)
    .map(cleanJid)
  for (const item of settings.allowedUsers) {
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

export function createGuard(settings) {
  const adminNumbers = new Set(
    (settings.owner ?? []).flatMap((item) => {
      const raw = String(item)
      if (raw.includes('@')) return [cleanJid(raw)]
      const digits = raw.replace(/\D+/g, '')
      return digits ? [`${digits}@s.whatsapp.net`] : []
    })
  )

  return async function guard(ctx, next) {
    try {
      const group = isGroupJid(ctx.chatJid) || ctx.isGroup

      // Mode bot
      if (settings.mode === 'private' && group) return
      if (settings.mode === 'group' && !group) return

      // Allowlist grup
      if (group && settings.allowedGroups.length > 0 && !allowed(settings.allowedGroups, [ctx.chatJid])) {
        if (settings.replyBlocked) await ctx.reply(settings.messages.blocked)
        return
      }

      // Allowlist user (owner selalu boleh)
      const senderIsOwner = ctx.isOwner()
      if (
        !group &&
        !senderIsOwner &&
        settings.allowedUsers.length > 0 &&
        !isAllowedUser(settings, ctx)
      ) {
        if (settings.replyBlocked) await ctx.reply(settings.messages.blocked)
        return
      }

      // Anti-link (hanya grup, admin & owner dikecualikan)
      if (settings.features.antiLink && group && !senderIsOwner) {
        const isAdmin = await ctx.isGroupAdmin().catch(() => false)
        if (!isAdmin && hasLink(ctx.text)) {
          await ctx.reply(settings.messages.antiLink).catch(() => {})
          if (ctx.key?.id) await ctx.revoke().catch(() => {})
          return
        }
      }

      // Anti-spam sederhana (3 pesan / 5 detik)
      if (settings.features.antiSpam) {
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
    }

    // Jalankan handler tepat satu kali; error di handler tidak boleh mematikan bot.
    try {
      await next()
    } catch (error) {
      logger.error('handler gagal', { error: error instanceof Error ? error.message : String(error) })
    }
  }
}
