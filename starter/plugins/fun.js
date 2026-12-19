// Perintah hiburan ringan: quote, dadu, koin, pantun.
import { definePlugin } from 'habibih-bailys-zapo'
import { argsOf } from '../lib/helpers.js'

const QUOTES = [
  'Jangan takut gagal, takutlah kalau tidak pernah mencoba.',
  'Sedikit demi sedikit, lama-lama menjadi bukit.',
  'Istirahat bukan berarti menyerah.',
  'Kode yang rapi dimulai dari niat yang rapi.',
  'Jangan bandingkan prosesmu dengan hasil orang lain.',
  'Belajar hari ini, tenang besok.',
  'Yang penting bukan cepat, tapi konsisten.',
  'Bot juga butuh tidur, tapi server tidak. 😴'
]

const PANTUN = [
  ['Pergi ke pasar membeli duku,', 'Pulangnya singgah ke rumah tetangga.', 'Kalau kamu sedang rindu,', 'Kirim pesan saja ke bot ini ya.'],
  ['Bunga mawar bunga melati,', 'Ditanam rapi di halaman.', 'Jangan lupa berbagi,', 'Walau hanya senyuman.'],
  ['Malam gelap ada bintang,', 'Bintang bersinar di langit luas.', 'Jangan takut untuk bertanya,', 'Karena bertanya adalah kunci.'],
  ['Ikan hiu makan tomat,', 'Tomat dibeli dari pasar.', 'Kalau kamu butuh format,', 'Ketik .menu saja biar jelas.']
]

export default definePlugin({
  name: 'fun',
  version: '1.0.0',
  description: 'Perintah hiburan',
  commands: [
    {
      name: 'quote',
      aliases: ['quotes'],
      description: 'Quote motivasi acak',
      category: 'fun',
      cooldownMs: 1000,
      async handler(ctx) {
        const quote = QUOTES[Math.floor(Math.random() * QUOTES.length)]
        await ctx.reply(`💬 ${quote}`)
      }
    },
    {
      name: 'dadu',
      aliases: ['dice'],
      description: 'Lempar dadu 1-6',
      category: 'fun',
      cooldownMs: 1000,
      async handler(ctx) {
        const value = 1 + Math.floor(Math.random() * 6)
        await ctx.reply(`🎲 Dadu: *${value}*`)
      }
    },
    {
      name: 'koin',
      aliases: ['coin'],
      description: 'Lempar koin',
      category: 'fun',
      cooldownMs: 1000,
      async handler(ctx) {
        await ctx.reply(`🪙 ${Math.random() < 0.5 ? 'Angka' : 'Gambar'}!`)
      }
    },
    {
      name: 'pantun',
      description: 'Pantun acak',
      category: 'fun',
      cooldownMs: 1000,
      async handler(ctx) {
        const lines = PANTUN[Math.floor(Math.random() * PANTUN.length)]
        await ctx.reply(lines.join('\n'))
      }
    },
    {
      name: 'pilih',
      aliases: ['choose'],
      description: 'Pilih salah satu opsi',
      usage: '.pilih kopi | teh | susu',
      category: 'fun',
      cooldownMs: 1000,
      async handler(ctx) {
        const options = argsOf(ctx)
          .join(' ')
          .split('|')
          .map((item) => item.trim())
          .filter(Boolean)
        if (options.length < 2) {
          await ctx.reply('Format: .pilih opsi1 | opsi2 | opsi3')
          return
        }
        const pick = options[Math.floor(Math.random() * options.length)]
        await ctx.reply(`Aku pilih: *${pick}*`)
      }
    }
  ]
})
