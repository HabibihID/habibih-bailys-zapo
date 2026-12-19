// Perintah info dasar: id, grup, waktu, versi.
import { definePlugin } from 'habibih-bailys-zapo'
import { formatDuration, isGroupJid } from '../lib/helpers.js'

export default definePlugin({
  name: 'info',
  version: '1.0.0',
  description: 'Informasi bot, chat, dan waktu',
  commands: [
    {
      name: 'id',
      description: 'Tampilkan JID chat dan pengirim',
      category: 'info',
      cooldownMs: 0,
      async handler(ctx) {
        const lines = [
          `*Chat:* ${ctx.chatJid}`,
          `*Pengirim:* ${ctx.senderJid}`,
          ctx.senderAltJid ? `*Alt:* ${ctx.senderAltJid}` : null,
          `*Tipe:* ${ctx.isGroup ? 'Grup' : 'Pribadi'}`
        ].filter(Boolean)
        await ctx.reply(lines.join('\n'))
      }
    },
    {
      name: 'groupid',
      aliases: ['gcid'],
      description: 'Tampilkan ID grup ini',
      category: 'info',
      groupOnly: true,
      async handler(ctx) {
        await ctx.reply(`ID grup: ${ctx.chatJid}`)
      }
    },
    {
      name: 'waktu',
      aliases: ['time', 'jam'],
      description: 'Waktu server saat ini',
      category: 'info',
      cooldownMs: 0,
      async handler(ctx) {
        const now = new Date()
        await ctx.reply(
          [
            `🕐 ${now.toLocaleTimeString('id-ID', { hour12: false })}`,
            `📅 ${now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
            `🌏 ${Intl.DateTimeFormat().resolvedOptions().timeZone}`
          ].join('\n')
        )
      }
    },
    {
      name: 'runtime',
      aliases: ['uptime'],
      description: 'Lama bot berjalan',
      category: 'info',
      cooldownMs: 0,
      async handler(ctx) {
        await ctx.reply(`Bot sudah berjalan selama ${formatDuration(ctx.bot.uptimeMs)}.`)
      }
    },
    {
      name: 'chatid',
      description: 'Cek apakah chat ini grup',
      category: 'info',
      hidden: true,
      async handler(ctx) {
        await ctx.reply(String(isGroupJid(ctx.chatJid)))
      }
    }
  ]
})
