// Perintah khusus owner. Semua memakai ownerOnly: true.
import { definePlugin } from 'habibih-bailys-zapo'
import settings from '../settings.js'
import { argsOf, cleanJid } from '../lib/helpers.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default definePlugin({
  name: 'owner',
  version: '1.0.0',
  description: 'Perintah khusus owner bot',
  commands: [
    {
      name: 'self',
      aliases: ['mode'],
      description: 'Lihat mode bot (private/group/both)',
      category: 'owner',
      cooldownMs: 0,
      async handler(ctx) {
        const prefixList = Array.isArray(settings.prefix) ? settings.prefix : [settings.prefix]
        await ctx.reply(
          [
            `Mode bot: *${settings.mode}*`,
            `Login: *${settings.login.method}*`,
            `Prefix: ${prefixList.filter(Boolean).join(' ')}`,
            `Anti-link: ${settings.features.antiLink ? 'ON' : 'OFF'}`,
            `Anti-spam: ${settings.features.antiSpam ? 'ON' : 'OFF'}`
          ].join('\n')
        )
      }
    },
    {
      name: 'broadcast',
      aliases: ['bc'],
      description: 'Kirim pesan ke semua grup',
      usage: '.broadcast <pesan>',
      category: 'owner',
      ownerOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const text = argsOf(ctx).join(' ').trim()
        if (!text) {
          await ctx.reply('Format: .broadcast <pesan>')
          return
        }
        let groups = []
        try {
          groups = await ctx.client.group.queryAllGroups()
        } catch {
          await ctx.reply('Gagal mengambil daftar grup.')
          return
        }
        groups = (Array.isArray(groups) ? groups : []).filter(
          (group) => group && typeof group.jid === 'string' && group.jid
        )
        let sent = 0
        for (const group of groups) {
          try {
            await ctx.client.message.send(group.jid, text)
            sent += 1
            await sleep(700)
          } catch {
            // lewati grup yang gagal
          }
        }
        await ctx.reply(`Broadcast terkirim ke ${sent}/${groups.length} grup.`)
      }
    },
    {
      name: 'leave',
      description: 'Keluarkan bot dari grup ini',
      category: 'owner',
      ownerOnly: true,
      groupOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        await ctx.reply('Baik, bot keluar dari grup ini.')
        await sleep(800)
        await ctx.client.group.leaveGroup([ctx.chatJid])
      }
    },
    {
      name: 'stats',
      description: 'Statistik bot',
      category: 'owner',
      ownerOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const memory = process.memoryUsage()
        const commands = ctx.bot.commands.filter((command) => !command.hidden).length
        const plugins = ctx.bot.plugins.length
        await ctx.reply(
          [
            '📊 *Statistik bot*',
            `• Uptime: ${Math.floor(ctx.bot.uptimeMs / 1000)} detik`,
            `• Plugin: ${plugins}`,
            `• Perintah: ${commands}`,
            `• RAM: ${(memory.rss / 1024 / 1024).toFixed(1)} MB`,
            `• Node: ${process.version}`
          ].join('\n')
        )
      }
    },
    {
      name: 'say',
      description: 'Kirim pesan sebagai bot ke chat ini',
      usage: '.say <teks>',
      category: 'owner',
      ownerOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const text = argsOf(ctx).join(' ').trim()
        if (!text) {
          await ctx.reply('Format: .say <teks>')
          return
        }
        await ctx.send(text)
      }
    },
    {
      name: 'tagall',
      aliases: ['all'],
      description: 'Tag semua anggota grup',
      usage: '.tagall [pesan]',
      category: 'owner',
      ownerOnly: true,
      groupOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const meta = await ctx.groupMetadata()
        if (!meta?.participants?.length) {
          await ctx.reply('Gagal mengambil anggota grup.')
          return
        }
        const message = argsOf(ctx).join(' ').trim() || 'Halo semua!'
        const mentions = meta.participants
          .map((item) => cleanJid(item?.jid ?? item?.phoneJid ?? ''))
          .filter(Boolean)
        if (mentions.length === 0) {
          await ctx.reply('Tidak ada anggota yang bisa ditag.')
          return
        }
        const text = `${message}\n\n${mentions.map((jid) => `@${jid.split('@')[0]}`).join(' ')}`
        await ctx.send(text, { mentions })
      }
    }
  ]
})
