// Menu dan perintah inti milik starter. Menggantikan menu bawaan library.
import { definePlugin } from 'habibih-bailys-zapo'
import settings from '../settings.js'
import { digitsFromJid, formatDuration } from '../lib/helpers.js'
import { buildOwnerText, sendMenu } from '../lib/menu.js'
import { logger } from '../lib/logger.js'

export default definePlugin({
  name: 'menu',
  version: '1.0.0',
  description: 'Menu, ping, dan kontak owner',
  commands: [
    {
      name: 'menu',
      aliases: ['help', 'bantuan'],
      description: 'Tampilkan menu dan daftar perintah',
      category: 'umum',
      cooldownMs: 0,
      async handler(ctx) {
        await sendMenu(ctx, settings, logger)
      }
    },
    {
      name: 'ping',
      description: 'Cek apakah bot merespons',
      category: 'umum',
      cooldownMs: 0,
      async handler(ctx) {
        const started = Date.now()
        await ctx.reply(
          [
            'Pong! 🏓',
            `Latensi: ${Date.now() - started} ms`,
            `Uptime: ${formatDuration(ctx.bot.uptimeMs)}`
          ].join('\n')
        )
      }
    },
    {
      name: 'owner',
      description: 'Tampilkan kontak owner bot',
      category: 'umum',
      cooldownMs: 0,
      async handler(ctx) {
        // Kalau phoneNumber masih placeholder, pakai nomor dari sesi aktif.
        const runtimeBotNumber = ctx.bot?.getSelfJids?.()?.map(digitsFromJid).find(Boolean) ?? ''
        const ownerSettings = runtimeBotNumber
          ? { ...settings, runtimeBotNumber }
          : settings
        await ctx.reply(buildOwnerText(ownerSettings))
      }
    }
  ]
})
