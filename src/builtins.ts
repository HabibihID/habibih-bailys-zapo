import type { ListSectionInput } from './buttons.js'
import type { BotContext, PluginDefinition, RegisteredCommand } from './types.js'

/** Format durasi milidetik menjadi teks singkat, mis. `1j 2m 3d`. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const parts: string[] = []
  if (days) parts.push(`${days}h`)
  if (hours) parts.push(`${hours}j`)
  if (minutes) parts.push(`${minutes}m`)
  if (parts.length === 0) parts.push(`${seconds}d`)
  return parts.join(' ')
}

function visibleCommands(ctx: BotContext): RegisteredCommand[] {
  return ctx.bot.commands.filter((command) => !command.hidden)
}

function buildMenuSections(
  commands: readonly RegisteredCommand[],
  prefix: string
): ListSectionInput[] {
  const groups = new Map<string, RegisteredCommand[]>()
  for (const command of commands) {
    const list = groups.get(command.category) ?? []
    list.push(command)
    groups.set(command.category, list)
  }
  return [...groups.entries()].map(([category, list]) => ({
    title: category.charAt(0).toUpperCase() + category.slice(1),
    rows: list.map((command) => ({
      id: `${prefix}${command.name}`,
      title: `${prefix}${command.name}`,
      description: command.description ?? command.usage ?? 'Tanpa deskripsi'
    }))
  }))
}

export interface BuiltinPluginOptions {
  /** Tampilkan menu sebagai tombol daftar (single_select). Default: true. */
  readonly menuWithButtons?: boolean
}

/** Plugin bawaan: `ping`, `menu` (alias `help`, `bantuan`), dan `owner`. */
export function createBuiltinPlugin(options: BuiltinPluginOptions = {}): PluginDefinition {
  const useButtons = options.menuWithButtons ?? true
  return {
    name: 'core',
    version: '0.1.0',
    description: 'Perintah bawaan habibih-bailys-zapo',
    commands: [
      {
        name: 'ping',
        description: 'Cek apakah bot merespons',
        category: 'core',
        cooldownMs: 0,
        async handler(ctx) {
          const started = Date.now()
          await ctx.reply(
            `Pong! 🏓\nLatensi: ${Date.now() - started} ms\nUptime: ${formatDuration(ctx.bot.uptimeMs)}`
          )
        }
      },
      {
        name: 'menu',
        aliases: ['help', 'bantuan'],
        description: 'Tampilkan daftar perintah bot',
        category: 'core',
        cooldownMs: 0,
        async handler(ctx) {
          const prefix = ctx.bot.options.prefix[0] ?? '.'
          const commands = visibleCommands(ctx)
          const header = `*${ctx.bot.options.botName}*\nPrefix: ${ctx.bot.options.prefix.join(' ')}`
          const footer = `Total ${commands.length} perintah • uptime ${formatDuration(ctx.bot.uptimeMs)}`

          if (!useButtons || commands.length === 0) {
            const text = [
              header,
              '',
              ...commands.map(
                (command) =>
                  `${prefix}${command.name}${command.aliases.length ? ` (${command.aliases.join(', ')})` : ''} — ${command.description ?? 'Tanpa deskripsi'}`
              ),
              '',
              footer
            ].join('\n')
            await ctx.reply(text)
            return
          }

          await ctx.replyList({
            header: ctx.bot.options.botName,
            body: header,
            footer,
            title: 'Lihat Menu',
            sections: buildMenuSections(commands, prefix)
          })
        }
      },
      {
        name: 'owner',
        description: 'Tampilkan kontak owner bot',
        category: 'core',
        cooldownMs: 0,
        async handler(ctx) {
          const owners = ctx.bot.options.owner
          if (owners.length === 0) {
            await ctx.reply('Owner bot belum diatur di konfigurasi.')
            return
          }
          const lines = owners
            .filter((jid) => jid.endsWith('@s.whatsapp.net'))
            .map((jid) => `wa.me/${jid.split('@')[0]}`)
          await ctx.reply(`Owner bot:\n${lines.join('\n')}`)
        }
      }
    ]
  }
}
