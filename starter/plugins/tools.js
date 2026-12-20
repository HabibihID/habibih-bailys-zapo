// Perintah utilitas: kalkulator, fetch, simpan media.
import { definePlugin } from 'habibih-bailys-zapo'
import { mkdir, unlink } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { argsOf, pickText, truncate } from '../lib/helpers.js'

/** Parser aritmetika kecil tanpa eval. Mendukung + - * / % ^ dan tanda kurung. */
function evaluate(expression) {
  const input = String(expression ?? '').replace(/\s+/g, '')
  if (!input || !/^[0-9+\-*/%^().]+$/.test(input)) throw new Error('Ekspresi tidak valid')
  let index = 0

  const peek = () => input[index]
  const eat = (char) => {
    if (input[index] === char) {
      index += 1
      return true
    }
    return false
  }

  const parseNumber = () => {
    const match = input.slice(index).match(/^(\d+(\.\d+)?|\.\d+)/)
    if (!match) throw new Error('Angka tidak valid')
    index += match[0].length
    return Number(match[0])
  }

  const parsePrimary = () => {
    if (eat('(')) {
      const value = parseExpression()
      if (!eat(')')) throw new Error('Kurung tidak seimbang')
      return value
    }
    if (eat('-')) return -parsePrimary()
    if (eat('+')) return parsePrimary()
    return parseNumber()
  }

  const parsePower = () => {
    const base = parsePrimary()
    if (eat('^')) return base ** parsePower()
    return base
  }

  const parseTerm = () => {
    let value = parsePower()
    for (;;) {
      if (eat('*')) value *= parsePower()
      else if (eat('/')) value /= parsePower()
      else if (eat('%')) value %= parsePower()
      else break
    }
    return value
  }

  const parseExpression = () => {
    let value = parseTerm()
    for (;;) {
      if (eat('+')) value += parseTerm()
      else if (eat('-')) value -= parseTerm()
      else break
    }
    return value
  }

  const result = parseExpression()
  if (index !== input.length) throw new Error('Ekspresi tidak valid')
  if (!Number.isFinite(result)) throw new Error('Hasil bukan angka valid')
  return result
}

function extensionFor(media) {
  const fromName = media?.fileName ? extname(media.fileName) : ''
  if (fromName) return fromName
  const mime = String(media?.mimetype ?? '')
  if (mime.includes('jpeg')) return '.jpg'
  if (mime.includes('png')) return '.png'
  if (mime.includes('webp')) return '.webp'
  if (mime.includes('mp4')) return '.mp4'
  if (mime.includes('mpeg')) return '.mp3'
  if (mime.includes('pdf')) return '.pdf'
  return '.bin'
}

/** Info media dari pesan yang di-quote, karena ctx.quoted tidak membawa field media. */
function mediaFromMessage(message) {
  if (!message || typeof message !== 'object') return null
  const candidates = [
    ['image', message.imageMessage],
    ['video', message.videoMessage ?? message.ptvMessage],
    ['audio', message.audioMessage],
    ['document', message.documentMessage],
    ['sticker', message.stickerMessage]
  ]
  for (const [type, media] of candidates) {
    if (!media) continue
    return {
      type,
      mimetype: media.mimetype,
      caption: media.caption,
      fileName: media.fileName,
      sizeBytes: media.fileLength
    }
  }
  return null
}

export default definePlugin({
  name: 'tools',
  version: '1.0.0',
  description: 'Kalkulator, fetch, dan simpan media',
  commands: [
    {
      name: 'calc',
      aliases: ['hitung'],
      description: 'Hitung ekspresi matematika',
      usage: '.calc 2 + 3 * (4 - 1)',
      category: 'tools',
      cooldownMs: 1000,
      async handler(ctx) {
        const expression = argsOf(ctx).join(' ').trim()
        if (!expression) {
          await ctx.reply('Format: .calc 2 + 3 * (4 - 1)')
          return
        }
        try {
          await ctx.reply(`= ${evaluate(expression)}`)
        } catch (error) {
          await ctx.reply(`Gagal menghitung: ${error instanceof Error ? error.message : 'tidak valid'}`)
        }
      }
    },
    {
      name: 'fetch',
      aliases: ['get', 'curl'],
      description: 'Ambil isi URL (teks)',
      usage: '.fetch https://example.com',
      category: 'tools',
      ownerOnly: true,
      cooldownMs: 3000,
      async handler(ctx) {
        const url = argsOf(ctx)[0]
        if (!url || !/^https?:\/\//i.test(url)) {
          await ctx.reply('Format: .fetch https://example.com')
          return
        }
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 15000)
        try {
          const response = await fetch(url, {
            signal: controller.signal,
            headers: { 'user-agent': 'habibih-bailys-zapo-starter/1.0' }
          })
          const text = await response.text()
          await ctx.reply(
            truncate(`HTTP ${response.status} ${response.statusText}\n\n${text}`, 1500)
          )
        } catch (error) {
          await ctx.reply(`Gagal fetch: ${error instanceof Error ? error.message : 'unknown'}`)
        } finally {
          clearTimeout(timer)
        }
      }
    },
    {
      name: 'save',
      aliases: ['dl'],
      description: 'Simpan media dari pesan ini atau pesan yang di-reply',
      usage: 'Reply media atau kirim media dengan caption .save',
      category: 'tools',
      cooldownMs: 2000,
      async handler(ctx) {
        const media = ctx.media ?? mediaFromMessage(ctx.quoted?.message)
        const source = ctx.media ? ctx.event : ctx.quoted?.message
        if (!media || !source) {
          await ctx.reply('Kirim atau reply media, lalu ketik .save')
          return
        }

        const dir = join(process.cwd(), 'downloads')
        await mkdir(dir, { recursive: true })
        const name = `media-${Date.now()}${extensionFor(media)}`
        const dest = join(dir, name)

        try {
          if (ctx.media) await ctx.download(dest)
          else await ctx.client.message.downloadToFile(source, dest)
          await ctx.reply(`Tersimpan: ${dest}`)
        } catch (error) {
          await unlink(dest).catch(() => {})
          await ctx.reply(`Gagal menyimpan media: ${error instanceof Error ? error.message : 'unknown'}`)
        }
      }
    },
    {
      name: 'media',
      aliases: ['mediainfo'],
      description: 'Info media pada pesan atau pesan yang di-reply',
      category: 'tools',
      cooldownMs: 0,
      async handler(ctx) {
        const media = ctx.media ?? mediaFromMessage(ctx.quoted?.message)
        if (!media) {
          await ctx.reply('Tidak ada media. Reply media lalu ketik .media')
          return
        }
        await ctx.reply(
          [
            `Tipe: ${media.type}`,
            `MIME: ${media.mimetype ?? '-'}`,
            `Ukuran: ${media.sizeBytes ? `${(media.sizeBytes / 1024).toFixed(1)} KB` : '-'}`,
            `Nama: ${media.fileName ?? '-'}`,
            media.caption ? `Caption: ${truncate(media.caption, 300)}` : ''
          ]
            .filter(Boolean)
            .join('\n')
        )
      }
    },
    {
      name: 'cekid',
      description: 'Tampilkan ID dari teks (debug)',
      category: 'tools',
      hidden: true,
      ownerOnly: true,
      cooldownMs: 0,
      async handler(ctx) {
        await ctx.reply(truncate(pickText(ctx), 300) || '(kosong)')
      }
    }
  ]
})
