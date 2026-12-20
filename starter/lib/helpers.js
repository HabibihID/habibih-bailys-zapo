// Helper umum untuk plugin. Semua fungsi aman dipanggil dengan input kosong.

export function pickText(ctx) {
  return typeof ctx.text === 'string' ? ctx.text.trim() : ''
}

/** Ambil argumen perintah: `ctx.args` atau potong teks setelah command. */
export function argsOf(ctx) {
  if (Array.isArray(ctx.args) && ctx.args.length > 0) return [...ctx.args]
  const text = pickText(ctx)
  if (!text) return []
  const parts = text.split(/\s+/)
  return ctx.command ? parts.slice(1) : parts
}

/** Gabungkan argumen mulai index tertentu. */
export function restArgs(ctx, start = 0) {
  return argsOf(ctx)
    .slice(start)
    .join(' ')
    .trim()
}

/** JID aman: buang segmen device dan spasi. */
export function cleanJid(jid) {
  if (!jid || typeof jid !== 'string') return ''
  const at = jid.indexOf('@')
  if (at === -1) return jid.trim()
  // Awalan nomor (mis. "628xxx:3@s.whatsapp.net") dibuang, sisa user + server.
  const user = jid.slice(0, at).split(':')[0]
  return `${user}${jid.slice(at)}`.trim()
}

/** Nomor dari JID apapun: PN langsung, atau LID yang berformat angka. */
export function digitsFromJid(jid) {
  const bare = cleanJid(jid)
  const at = bare.indexOf('@')
  if (at === -1) return ''
  const user = bare.slice(0, at)
  return /^\d{6,}$/.test(user) ? user : ''
}

export function isGroupJid(jid) {
  return cleanJid(jid).endsWith('@g.us')
}

export function isPhoneJid(jid) {
  return cleanJid(jid).endsWith('@s.whatsapp.net')
}

/** Nomor dari JID WA; null untuk LID/grup. */
export function phoneFromJid(jid) {
  const bare = cleanJid(jid)
  if (!bare.endsWith('@s.whatsapp.net')) return null
  const user = bare.slice(0, bare.indexOf('@'))
  return /^\d+$/.test(user) ? user : null
}

/** Ambil JID target dari argumen, mention, atau pesan yang di-quote. */
export function targetJid(ctx) {
  const explicit = argsOf(ctx)[0]
  if (explicit && /@(s\.whatsapp\.net|g\.us|lid)$/.test(explicit)) {
    return cleanJid(explicit)
  }
  if (explicit && /^\d{6,}$/.test(explicit)) {
    return `${explicit}@s.whatsapp.net`
  }
  if (Array.isArray(ctx.mentionedJids) && ctx.mentionedJids.length > 0) {
    return cleanJid(ctx.mentionedJids[0])
  }
  if (ctx.quoted?.senderJid) return cleanJid(ctx.quoted.senderJid)
  // Jangan pernah default ke pengirim sendiri. Perintah kick/promote/demote
  // tanpa target harus minta target dulu, bukan mengenai diri sendiri.
  return ''
}

/** Format durasi ms menjadi teks Indonesia singkat. */
export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000))
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const parts = []
  if (days) parts.push(`${days} hari`)
  if (hours) parts.push(`${hours} jam`)
  if (minutes) parts.push(`${minutes} menit`)
  if (parts.length === 0) parts.push(`${seconds} detik`)
  return parts.join(' ')
}

/** Potong teks panjang agar rapi di WhatsApp. */
export function truncate(text, max = 1500) {
  const value = String(text ?? '')
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`
}

/** Deteksi link sederhana (untuk anti-link). */
export function hasLink(text) {
  return /(https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/)/i.test(String(text ?? ''))
}

/** Normalisasi nomor telepon ke digit, mendukung awalan 0. */
export function normalizePhone(input, defaultCountryCode = '62') {
  let digits = String(input ?? '').replace(/\D+/g, '')
  if (!digits) return ''
  const cc = String(defaultCountryCode ?? '62').replace(/\D+/g, '') || '62'
  if (digits.startsWith('0')) digits = `${cc}${digits.replace(/^0+/, '')}`
  return digits
}

/**
 * Ambil nomor yang benar-benar bisa dipakai.
 * Placeholder seperti "628xxxxxxxxxx" cuma menyisakan 3 digit, jadi dianggap kosong.
 */
export function validPhone(input, minLength = 8) {
  const raw = String(input ?? '').trim()
  // Placeholder seperti "628xxxxxxxxxx" atau "62xx" bukan nomor asli.
  if (/x/i.test(raw)) return ''
  const digits = raw.replace(/\D+/g, '')
  return digits.length >= minLength ? digits : ''
}

/** Daftar owner yang valid dari string/array; entri placeholder dibuang. */
export function normalizeOwnerList(owner) {
  const list = Array.isArray(owner) ? owner : [owner]
  const out = new Set()
  for (const item of list) {
    const digits = validPhone(item)
    if (digits) out.add(digits)
  }
  return [...out]
}
