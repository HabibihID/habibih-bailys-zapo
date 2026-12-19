// ============================================================================
//  settings.js — CUKUP UBAH DI FILE INI
// ----------------------------------------------------------------------------
//  1. Isi BOT_NUMBER dengan nomor WhatsApp bot kamu (format 628xxx, tanpa +).
//  2. Isi OWNER_NUMBER dengan nomor kamu.
//  3. Pilih metode login: 'pairing' (pakai kode) atau 'qr' (scan QR).
//  4. Simpan, lalu jalankan: npm start
//
//  Tidak perlu edit file lain. Semua di sini.
// ============================================================================

const settings = {
  // ── 1. IDENTITAS BOT ─────────────────────────────────────────────────────

  /** Nama bot yang tampil di menu dan log. */
  botName: 'Bot Habibih',

  /**
   * Nomor WhatsApp BOT kamu (bukan nomor kamu).
   * Format: 62 + nomor tanpa 0 di depan, tanpa + dan tanpa spasi.
   * Contoh: 628123456789
   */
  phoneNumber: '62xxxxxxxxxx',

  /**
   * Nomor owner bot. Boleh lebih dari satu: ['628111', '628222'].
   * Nomor ini otomatis dianggap owner (bisa pakai perintah owner).
   */
  owner: ['628xxxxxxxxxx'],

  /** Kode negara default untuk perintah .add (tanpa awalan 0). */
  defaultCountryCode: '62',

  // ── 2. LOGIN ─────────────────────────────────────────────────────────────

  login: {
    /**
     * 'pairing' = masuk pakai 8 karakter kode (tanpa scan QR).
     * 'qr'      = masuk dengan scan QR di terminal.
     */
    method: 'pairing',
    /** Tampilkan kode pairing di terminal? */
    showCode: true,
    /** Tampilkan QR di terminal? (set false kalau pakai pairing) */
    showQR: false,
    /**
     * Nomor yang dipakai untuk minta kode pairing.
     * Kosongkan ('') untuk memakai phoneNumber di atas.
     */
    phoneNumber: ''
  },

  // ── 3. MODE KERJA ────────────────────────────────────────────────────────

  /** 'private' = hanya chat pribadi | 'group' = hanya grup | 'both' = dua-duanya */
  mode: 'both',

  /**
   * Daftar putih grup. Kosong [] = semua grup boleh.
   * Contoh: ['1203630xxxxxx@g.us']
   */
  allowedGroups: [],

  /**
   * Daftar putih nomor. Kosong [] = semua nomor boleh.
   * Contoh: ['628111', '628222']
   */
  allowedUsers: [],

  /** true = balas pesan dari yang diblokir/di luar daftar putih. */
  replyBlocked: false,

  // ── 4. PERILAKU BOT ──────────────────────────────────────────────────────

  /** Awalan perintah. Boleh lebih dari satu: ['.', '!'] */
  prefix: ['.'],

  /** true = pesan tanpa awalan juga dibaca sebagai perintah. */
  allowWithoutPrefix: false,

  /** Jeda minimal antar perintah dari user yang sama (milidetik). */
  cooldownMs: 3000,

  /** Sambung ulang otomatis kalau koneksi putus. */
  autoReconnect: true,
  maxReconnectAttempts: 10,

  /** Tandai pesan dibaca otomatis. */
  readReceipts: true,

  /** Tampilkan status "sedang mengetik". */
  typingIndicator: true,

  /** Kalau user mengetik perintah tak dikenal: 'reply' = balas, 'ignore' = diam. */
  onUnknownCommand: 'reply',

  /** Balas pesan kalau perintah error. */
  replyOnError: true,

  /** Sembunyikan banner saat start. */
  silent: false,
  banner: true,

  // ── 5. SESI (biarkan default) ────────────────────────────────────────────

  /** ID sesi. Ganti kalau mau bot lain dengan sesi berbeda. */
  sessionId: 'default',

  /** Lokasi file sesi. Hapus file ini untuk login ulang. */
  authPath: './.auth/state.sqlite',

  // ── 6. SALURAN WHATSAPP ──────────────────────────────────────────────────

  /** true = ikut (follow) saluran WhatsApp resmi secara otomatis. */
  followChannel: true,

  // ── 7. FITUR ─────────────────────────────────────────────────────────────

  features: {
    /** Hapus + tegur pesan berisi link di grup. */
    antiLink: false,
    /** Batasi spam (maks 3 pesan / 5 detik). */
    antiSpam: false,
    /** Tandai pesan dibaca otomatis. */
    autoRead: false,
    /** Pesan sambutan saat anggota baru masuk grup. */
    welcome: false,
    /** Pesan perpisahan saat anggota keluar grup. */
    goodbye: false
  },

  // ── 8. TEKS PESAN (bisa kamu ubah) ───────────────────────────────────────

  messages: {
    welcome: 'Selamat datang, @user! 👋',
    goodbye: 'Sampai jumpa, @user! 👋',
    antiLink: 'Link tidak diizinkan di grup ini.',
    antiSpam: 'Jangan spam, tunggu sebentar ya.',
    blocked: 'Maaf, kamu tidak diizinkan memakai bot ini.'
  },

  // ── 9. PLUGIN (biarkan default) ──────────────────────────────────────────

  /** Folder plugin lokal. Tambahkan file baru di ./plugins otomatis terbaca. */
  pluginsDir: './plugins'
}

export { settings }
export default settings
