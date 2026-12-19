// Demo tombol Native Flow ala "interactive button" Baileys.
//
// Cara kerja:
// - Tombol quick_reply / single_select mengirim balik `id` saat ditekan.
// - Kalau `id` sama dengan nama perintah (dengan atau tanpa prefix), bot
//   otomatis menjalankan perintah itu — jadi tombol bisa dipakai sebagai menu.
// - Semua tekanan tombol juga memicu hook `onButton(ctx, button)`, berguna
//   untuk tombol dengan id khusus seperti 'konfirmasi:ya'.
//
// Coba di WhatsApp:
//   .tombol   -> 3 tombol quick reply (.menu, .ping, info tombol)
//   .list     -> menu daftar satu pilihan (single_select)
//   .link     -> tombol tautan (cta_url)
//   .campur   -> campuran quick_reply + cta_url dalam satu pesan

import { definePlugin } from 'habibih-bailys-zapo'

const EXPIRED = 30_000

export default definePlugin({
  name: 'button-demo',
  version: '1.0.0',
  description: 'Contoh fitur bot dengan tombol Native Flow',

  commands: [
    {
      name: 'tombol',
      description: 'Demo tombol quick reply (maks 3)',
      category: 'demo',
      async handler(ctx) {
        await ctx.replyButtons({
          header: 'Quick Reply',
          body: 'Mau ngapain sekarang?',
          footer: 'Pilih salah satu tombol di bawah',
          buttons: [
            { id: '.menu', text: '📋 Menu' },
            { id: '.ping', text: '🏓 Ping' },
            { id: 'info-tombol', text: 'ℹ️ Info' }
          ]
        })
      }
    },
    {
      name: 'list',
      description: 'Demo menu daftar single_select',
      category: 'demo',
      async handler(ctx) {
        await ctx.replyList({
          header: 'Menu Daftar',
          body: 'Silakan pilih kategori:',
          footer: 'Sekali tekan langsung dijalankan',
          title: 'Buka Daftar',
          sections: [
            {
              title: 'Perintah',
              rows: [
                { id: '.tombol', title: 'Quick Reply', description: 'Contoh 3 tombol balas cepat' },
                { id: '.link', title: 'Tombol Link', description: 'Contoh tombol cta_url' }
              ]
            },
            {
              title: 'Lainnya',
              rows: [{ id: 'info-tombol', title: 'Info Tombol', description: 'Ditangani hook onButton' }]
            }
          ]
        })
      }
    },
    {
      name: 'link',
      description: 'Demo tombol tautan (cta_url)',
      category: 'demo',
      async handler(ctx) {
        await ctx.replyCtaUrl({
          header: 'Tautan',
          body: 'Kunjungi situs berikut:',
          footer: 'cta_url membuka browser',
          buttons: [
            { text: '🌐 Contoh', url: 'https://example.com' },
            { text: '📖 Dokumentasi', url: 'https://zapo.to' }
          ]
        })
      }
    },
    {
      name: 'campur',
      description: 'Demo campuran quick_reply + cta_url',
      category: 'demo',
      async handler(ctx) {
        await ctx.replyMixed({
          body: 'Tombol biasa dan tombol link dalam satu pesan.',
          footer: 'campuran',
          buttons: [
            { text: '🌐 Website', url: 'https://example.com', kind: 'cta_url' },
            { id: '.menu', text: '📋 Menu' },
            { id: 'info-tombol', text: 'ℹ️ Info' }
          ]
        })
      }
    },
    {
      // Tombol konfirmasi memakai id khusus: konfirmasi:ya / konfirmasi:tidak
      name: 'hapus',
      description: 'Contoh konfirmasi dengan tombol',
      category: 'demo',
      async handler(ctx) {
        await ctx.replyButtons({
          body: 'Yakin ingin menghapus data sesi?',
          footer: 'ID tombol: konfirmasi:ya / konfirmasi:tidak',
          buttons: [
            { id: 'konfirmasi:ya', text: '✅ Ya' },
            { id: 'konfirmasi:tidak', text: '❌ Batal' }
          ]
        })
      }
    }
  ],

  hooks: {
    // Dipanggil setiap kali pengguna menekan tombol/list.
    // `button` = { kind: 'quick_reply' | 'list' | 'button', id, title }
    async onButton(ctx, button) {
      if (button.id === 'info-tombol') {
        await ctx.reply(
          `Kamu menekan tombol "${button.title ?? '-'}" (jenis: ${button.kind}).\n` +
            'Tombol dengan id perintah akan otomatis menjalankan perintahnya.'
        )
        return
      }
      if (button.id === 'konfirmasi:ya') {
        await ctx.reply('✅ Data dihapus! (contoh)')
        return
      }
      if (button.id === 'konfirmasi:tidak') {
        await ctx.reply('❌ Dibatalkan.')
      }
    }
  }
})
