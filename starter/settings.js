// ============================================================================
//  settings.js — CUKUP UBAH DI FILE INI
// ----------------------------------------------------------------------------
//  1. Isi phoneNumber dengan nomor WhatsApp bot kamu (format 628xxx, tanpa +).
//  2. Isi owner dengan nomor kamu.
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

  // ── 3. MENU & MEDIA ──────────────────────────────────────────────────────

  menu: {
    /**
     * Header verified / styled reply di .menu: strip header status +
     * nama channel di atas bubble menu.
     * false = matikan, menu quote pesan user biasa.
     */
    styledReply: true,

    /**
     * ID channel WhatsApp untuk header styled reply.
     * Format: 120363xxxxxxxxxx@newsletter. Kosong = header mati.
     */
    channelId: '',

    /** Nama channel yang tampil di header. Kosong = pakai botName. */
    channelName: '',

    /** Nama owner yang tampil di menu. Kosongkan kalau tidak perlu. */
    ownerName: '',

    /** false = nomor owner disembunyikan di menu. */
    showOwnerNumber: true,

    /** Folder tempat gambar/video menu. */
    mediaDir: './media',

    /**
     * Nama file menu. Kosongkan = otomatis cari:
     * media/menu.jpg | jpeg | png | webp | mp4 | mov | mkv | webm
     * Boleh juga isi path relatif, mis. './media/menu.mp4'.
     */
    mediaFile: '',

    /**
     * Sound menu MP3 terpisah: dikirim sebagai pesan audio sendiri
     * di bawah menu foto. Taruh file di media/menu.mp3.
     * false = matikan sound.
     */
    sendSound: true,

    /** Nama file sound. Kosongkan = otomatis cari media/menu.mp3. */
    soundFile: '',

    /**
     * Thumbnail foto menu supaya preview langsung tampil di HP tanpa
     * download foto penuh dulu. Kosongkan = otomatis media/menu-thumb.jpg.
     * Kalau ganti foto menu, ganti/hapus juga thumbnail-nya.
     */
    thumbnailFile: '',

    /**
     * Cache hasil upload foto + sound (disimpan di disk, 24 jam) supaya
     * restart bot tidak upload ulang dan HP tidak download berulang.
     * Kosongkan = media/.menu-upload-cache.json (dibuat bot sendiri,
     * jangan dibagikan).
     */
    uploadCacheFile: '',

    /** Versi bot yang tampil di PROFILE menu. */
    version: '1.0.0',

    /** Cuaca di menu. false = sembunyikan baris cuaca. */
    showWeather: true,
    weatherCity: 'Cikande',
    latitude: -6.19,
    longitude: 106.42,
    timezone: 'Asia/Jakarta',

    /**
     * Font tampilan menu: 'smallcaps' = Unicode Small Caps (ᴀʙᴄᴅᴇꜰ...).
     * Ganti 'normal' kalau mau huruf biasa.
     * Perintah (.menu all), nomor, dan link wa.me tetap huruf biasa.
     */
    font: 'smallcaps',

    /** Teks tambahan di bawah menu. Kosongkan kalau tidak perlu. */
    footer: ''
  },

  // ── 4. MODE KERJA ────────────────────────────────────────────────────────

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

  // ── 5. PERILAKU BOT ──────────────────────────────────────────────────────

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

  /** true = perintah dari chat diri sendiri (nomor bot) ikut diproses. */
  handleOwnMessages: true,

  /** Kalau user mengetik perintah tak dikenal: 'reply' = balas, 'ignore' = diam. */
  onUnknownCommand: 'reply',

  /** Balas pesan kalau perintah error. */
  replyOnError: true,

  /** Sembunyikan banner saat start. */
  silent: false,
  banner: true,

  // ── 6. SESI (biarkan default) ────────────────────────────────────────────

  /** ID sesi. Ganti kalau mau bot lain dengan sesi berbeda. */
  sessionId: 'default',

  /**
   * Lokasi file sesi. Hapus file ini untuk login ulang.
   * Sesi disimpan pakai node:sqlite bawaan Node (driver 'node'),
   * jadi wajib Node 22.13+ dan tidak butuh better-sqlite3.
   */
  authPath: './sessions/state.sqlite',

  // ── 7. SALURAN WHATSAPP ──────────────────────────────────────────────────

  /** true = ikut (follow) saluran WhatsApp resmi secara otomatis. */
  followChannel: true,

  // ── 8. FITUR ─────────────────────────────────────────────────────────────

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

  // ── 9. TEKS PESAN (bisa kamu ubah) ───────────────────────────────────────

  messages: {
    welcome: 'Selamat datang, @user! 👋',
    goodbye: 'Sampai jumpa, @user! 👋',
    antiLink: 'Link tidak diizinkan di grup ini.',
    antiSpam: 'Jangan spam, tunggu sebentar ya.',
    blocked: 'Maaf, kamu tidak diizinkan memakai bot ini.'
  },

  // ── 10. PLUGIN (biarkan default) ─────────────────────────────────────────

  /** Folder plugin lokal. Tambahkan file baru di ./plugins otomatis terbaca. */
  pluginsDir: './plugins'
}

// ── Rapi-rapi kecil ─────────────────────────────────────────────────────────
// Biar salah tulis di atas tidak bikin bot crash, nilai aneh dirapikan di sini.

if (!Array.isArray(settings.prefix) || settings.prefix.length === 0) {
  settings.prefix = ['.']
}
settings.prefix = settings.prefix.filter((item) => typeof item === 'string' && item.length > 0)
if (settings.prefix.length === 0) settings.prefix = ['.']

if (!['private', 'group', 'both'].includes(settings.mode)) {
  settings.mode = 'both'
}

if (!Number.isFinite(settings.cooldownMs) || settings.cooldownMs < 0) {
  settings.cooldownMs = 3000
}

if (settings.login?.method !== 'pairing') {
  settings.login.method = 'qr'
}

if (!Array.isArray(settings.owner)) {
  settings.owner = settings.owner ? [settings.owner] : []
}

if (!Array.isArray(settings.allowedGroups)) settings.allowedGroups = []
if (!Array.isArray(settings.allowedUsers)) settings.allowedUsers = []

if (!settings.menu || typeof settings.menu !== 'object') {
  settings.menu = {}
}

if (!settings.features || typeof settings.features !== 'object') {
  settings.features = {}
}

if (!settings.messages || typeof settings.messages !== 'object') {
  settings.messages = {}
}

export { settings }
export default settings
