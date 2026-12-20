// Menu dan perintah inti milik starter. Menggantikan menu bawaan library.
// .menu           -> foto/video + identitas + tombol Lihat Menu
// .menu all       -> semua fitur + tombol Kembali/Menu Utama
// .menu <kategori>-> fitur satu kategori, mis. .menu fun, + tombol navigasi
// .menu list      -> pilih kategori (tujuan tombol Kembali)
import { definePlugin } from 'habibih-bailys-zapo'
import settings from '../settings.js'
import { digitsFromJid, formatDuration } from '../lib/helpers.js'
import { buildOwnerText, sendMenu } from '../lib/menu.js'
import { logger } from '../lib/logger.js'

export default definePlugin({
  name: 'menu',
  version: '1.1.0',
  description: 'Menu, ping, dan kontak owner',
  commands: [
    {
      name: 'menu',
      aliases: ['help', 'bantuan'],
      description: 'Tampilkan menu bot',
      usage: '.menu [all|list|umum|info|group|owner|tools|fun]',
      category: 'umum',
      cooldownMs: 0,
      async handler(ctx) {
        const arg = Array.isArray(ctx.args) ? ctx.args[0] ?? '' : ''
        await sendMenu(ctx, settings, logger, arg)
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
        // Placeholder di settings? pakai nomor dari sesi yang aktif.
        const runtimeBotNumber = ctx.bot?.getSelfJids?.()?.map(digitsFromJid).find(Boolean) ?? ''
        const ownerSettings = runtimeBotNumber
          ? { ...settings, runtimeBotNumber }
          : settings
        await ctx.reply(buildOwnerText(ownerSettings))
      }
    }
  ]
})
