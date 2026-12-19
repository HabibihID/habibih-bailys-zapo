// Event handler global: log koneksi, welcome/goodbye, dan error yang aman.
import { cleanJid } from './helpers.js'
import { logger } from './logger.js'

function participantJid(participant) {
  return cleanJid(participant?.jid ?? participant?.phoneJid ?? participant?.lidJid ?? '')
}

function participantName(participant) {
  const jid = participantJid(participant)
  return participant?.displayName || participant?.username || (jid ? jid.split('@')[0] : 'teman')
}

function renderTemplate(template, participant) {
  const jid = participantJid(participant)
  if (!jid) return null
  const text = String(template ?? '').replace(/@user/gi, `@${jid.split('@')[0]}`)
  return { text, mentions: [jid], name: participantName(participant) }
}

async function sendTemplate(bot, groupJid, template, participant) {
  const rendered = renderTemplate(template, participant)
  if (!rendered) return
  await bot.client.message.send(groupJid, rendered.text, { mentions: rendered.mentions })
}

export function attachEvents(bot, settings) {
  bot.on('ready', ({ meJid }) => {
    logger.info('bot terhubung', { me: meJid ?? 'unknown' })
  })

  bot.on('pairing_code', ({ code }) => {
    logger.info('kode pairing diterima', { code })
  })

  bot.on('paired', ({ credentials }) => {
    logger.info('perangkat berhasil ditautkan', { me: credentials?.meJid ?? 'unknown' })
  })

  bot.on('reconnect', ({ attempt, delayMs }) => {
    logger.warn('menjadwalkan reconnect', { attempt, delayMs })
  })

  bot.on('channel_followed', ({ channelJid }) => {
    logger.info('saluran di-follow', { channelJid })
  })

  bot.on('command_error', (error, info) => {
    logger.error('perintah gagal', {
      command: info?.command?.name ?? '-',
      error: error instanceof Error ? error.message : String(error)
    })
  })

  bot.on('error', (error, info) => {
    logger.error('error internal', {
      phase: info?.phase ?? '-',
      error: error instanceof Error ? error.message : String(error)
    })
  })

  bot.on('group', async (event) => {
    try {
      const groupJid = event.groupJid ?? event.chatJid
      if (!groupJid) return
      if (event.action === 'add' && settings.features.welcome) {
        for (const participant of event.participants ?? []) {
          await sendTemplate(bot, groupJid, settings.messages.welcome, participant).catch(() => {})
        }
      }
      if (event.action === 'remove' && settings.features.goodbye) {
        for (const participant of event.participants ?? []) {
          await sendTemplate(bot, groupJid, settings.messages.goodbye, participant).catch(() => {})
        }
      }
    } catch (error) {
      logger.warn('gagal memproses event grup', {
        error: error instanceof Error ? error.message : String(error)
      })
    }
  })
}
