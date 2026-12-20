// Perintah grup: kelola anggota, pengaturan, welcome/goodbye.
import { definePlugin } from 'habibih-bailys-zapo'
import settings from '../settings.js'
import { argsOf, normalizePhone, targetJid, validPhone } from '../lib/helpers.js'

function onOff(value) {
  const text = String(value ?? '').trim().toLowerCase()
  if (['on', '1', 'true', 'ya', 'yes'].includes(text)) return true
  if (['off', '0', 'false', 'tidak', 'no'].includes(text)) return false
  return null
}

export default definePlugin({
  name: 'group',
  version: '1.0.0',
  description: 'Perintah dan event grup',
  commands: [
    {
      name: 'kick',
      description: 'Keluarkan anggota dari grup',
      usage: '.kick @tag / reply',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const jid = targetJid(ctx)
        if (!jid || (!jid.endsWith('@s.whatsapp.net') && !jid.endsWith('@lid'))) {
          await ctx.reply('Tag anggota, reply pesannya, atau tulis nomornya.')
          return
        }
        if (await ctx.isGroupAdmin(jid)) {
          await ctx.reply('Tidak bisa mengeluarkan admin grup.')
          return
        }
        const result = await ctx.client.group.removeParticipants(ctx.chatJid, [jid])
        const ok = result?.some((item) => item.status === 'ok')
        await ctx.reply(ok ? `Berhasil mengeluarkan ${jid.split('@')[0]}.` : 'Gagal mengeluarkan anggota.')
      }
    },
    {
      name: 'add',
      description: 'Tambahkan anggota ke grup',
      usage: '.add 628123456789',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const raw = argsOf(ctx)[0]
        if (!raw) {
          await ctx.reply('Format: .add 628123456789')
          return
        }
        const phone = normalizePhone(raw, settings.defaultCountryCode)
        if (!validPhone(phone)) {
          await ctx.reply('Nomor tidak valid.')
          return
        }
        const jid = `${phone}@s.whatsapp.net`
        const result = await ctx.client.group.addParticipants(ctx.chatJid, [jid])
        const entry = result?.[0]
        if (entry?.status === 'ok') await ctx.reply(`Berhasil menambahkan ${phone}.`)
        else await ctx.reply(`Gagal menambahkan ${phone} (kode ${entry?.code ?? '-'}).`)
      }
    },
    {
      name: 'promote',
      description: 'Jadikan anggota sebagai admin',
      usage: '.promote @tag / reply',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const jid = targetJid(ctx)
        if (!jid) {
          await ctx.reply('Tag anggota atau reply pesannya.')
          return
        }
        const result = await ctx.client.group.promoteParticipants(ctx.chatJid, [jid])
        const ok = result?.some((item) => item.status === 'ok')
        await ctx.reply(ok ? 'Berhasil menjadikan admin.' : 'Gagal menjadikan admin.')
      }
    },
    {
      name: 'demote',
      description: 'Cabut status admin anggota',
      usage: '.demote @tag / reply',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const jid = targetJid(ctx)
        if (!jid) {
          await ctx.reply('Tag anggota atau reply pesannya.')
          return
        }
        const result = await ctx.client.group.demoteParticipants(ctx.chatJid, [jid])
        const ok = result?.some((item) => item.status === 'ok')
        await ctx.reply(ok ? 'Status admin dicabut.' : 'Gagal mencabut status admin.')
      }
    },
    {
      name: 'link',
      aliases: ['linkgc'],
      description: 'Ambil link undangan grup',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const code = await ctx.client.group.queryInviteCode(ctx.chatJid)
        if (!code) {
          await ctx.reply('Gagal mengambil link grup.')
          return
        }
        await ctx.reply(`https://chat.whatsapp.com/${code}`)
      }
    },
    {
      name: 'revoke',
      aliases: ['resetlink'],
      description: 'Buat ulang link undangan grup',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const result = await ctx.client.group.revokeInvite(ctx.chatJid)
        if (!result?.code) {
          await ctx.reply('Gagal membuat link baru.')
          return
        }
        await ctx.reply(`Link baru: https://chat.whatsapp.com/${result.code}`)
      }
    },
    {
      name: 'open',
      description: 'Buka grup agar semua anggota bisa mengirim pesan',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        await ctx.client.group.setSetting(ctx.chatJid, 'announcement', false)
        await ctx.reply('Grup dibuka. Semua anggota bisa mengirim pesan.')
      }
    },
    {
      name: 'close',
      description: 'Tutup grup (hanya admin yang bisa mengirim)',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      botAdminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        await ctx.client.group.setSetting(ctx.chatJid, 'announcement', true)
        await ctx.reply('Grup ditutup. Hanya admin yang bisa mengirim pesan.')
      }
    },
    {
      name: 'welcome',
      description: 'Aktifkan/matikan pesan selamat datang',
      usage: '.welcome on|off',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const value = onOff(argsOf(ctx)[0])
        if (value === null) {
          await ctx.reply(`Welcome saat ini: *${settings.features.welcome ? 'ON' : 'OFF'}*\nFormat: .welcome on|off`)
          return
        }
        settings.features.welcome = value
        await ctx.reply(`Pesan welcome ${value ? 'diaktifkan' : 'dimatikan'}.`)
      }
    },
    {
      name: 'goodbye',
      description: 'Aktifkan/matikan pesan perpisahan',
      usage: '.goodbye on|off',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const value = onOff(argsOf(ctx)[0])
        if (value === null) {
          await ctx.reply(`Goodbye saat ini: *${settings.features.goodbye ? 'ON' : 'OFF'}*\nFormat: .goodbye on|off`)
          return
        }
        settings.features.goodbye = value
        await ctx.reply(`Pesan goodbye ${value ? 'diaktifkan' : 'dimatikan'}.`)
      }
    },
    {
      name: 'antilink',
      description: 'Aktifkan/matikan anti-link',
      usage: '.antilink on|off',
      category: 'group',
      groupOnly: true,
      adminOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const value = onOff(argsOf(ctx)[0])
        if (value === null) {
          await ctx.reply(`Anti-link saat ini: *${settings.features.antiLink ? 'ON' : 'OFF'}*\nFormat: .antilink on|off`)
          return
        }
        settings.features.antiLink = value
        await ctx.reply(`Anti-link ${value ? 'diaktifkan' : 'dimatikan'}.`)
      }
    },
    {
      name: 'groupinfo',
      aliases: ['ginfo'],
      description: 'Info grup ini',
      category: 'group',
      groupOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        const meta = await ctx.groupMetadata(true)
        if (!meta) {
          await ctx.reply('Gagal mengambil info grup.')
          return
        }
        const participants = Array.isArray(meta.participants) ? meta.participants : []
        await ctx.reply(
          [
            `*${meta.subject || 'Tanpa nama'}*`,
            `ID: ${meta.jid || ctx.chatJid}`,
            `Anggota: ${meta.size ?? participants.length ?? '?'}`,
            `Admin: ${participants.filter((p) => p.isAdmin).length}`,
            meta.desc ? `\n${meta.desc}` : ''
          ]
            .filter(Boolean)
            .join('\n')
        )
      }
    }
  ]
})
