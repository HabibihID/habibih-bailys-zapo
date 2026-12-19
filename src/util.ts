/** Buang segmen `:device` dari JID (mis. `62812:3@s.whatsapp.net` → `62812@s.whatsapp.net`). */
export function stripDevice(jid: string): string {
  const at = jid.indexOf('@')
  if (at === -1) return jid
  const user = jid.slice(0, at)
  const colon = user.indexOf(':')
  return (colon === -1 ? user : user.slice(0, colon)) + jid.slice(at)
}

/** Ambil bagian user dari JID (sebelum `@` dan tanpa `:device`). */
export function jidUser(jid: string): string {
  const bare = stripDevice(jid)
  const at = bare.indexOf('@')
  return at === -1 ? bare : bare.slice(0, at)
}

/** Normalisasi nomor telepon menjadi digit saja (hapus `+`, spasi, `-`, dll). */
export function normalizePhoneNumber(
  input: string | number,
  defaultCountryCode = '62'
): string {
  let digits = String(input).replace(/\D+/g, '')
  const cc = defaultCountryCode.replace(/\D+/g, '')
  if (digits.startsWith('0') && cc) {
    digits = cc + digits.replace(/^0+/, '')
  }
  return digits
}

/**
 * Ubah nomor telepon atau JID menjadi JID WhatsApp.
 * - `'628123456789'` → `'628123456789@s.whatsapp.net'`
 * - `'08123456789'` → `'628123456789@s.whatsapp.net'` (dengan kode negara default)
 * - `'123@g.us'` / `'123@lid'` → dikembalikan apa adanya
 */
export function toJid(input: string | number, defaultCountryCode = '62'): string {
  const raw = String(input).trim()
  if (!raw) throw new Error('JID / nomor tidak boleh kosong')
  if (raw.includes('@')) return stripDevice(raw)
  const digits = normalizePhoneNumber(raw, defaultCountryCode)
  if (!digits) throw new Error(`Nomor tidak valid: ${String(input)}`)
  return `${digits}@s.whatsapp.net`
}

/** Nomor telepon (digit) dari JID PN; `null` untuk JID LID / grup. */
export function jidToPhone(jid: string): string | null {
  const bare = stripDevice(jid)
  if (!bare.endsWith('@s.whatsapp.net')) return null
  const user = bare.slice(0, bare.indexOf('@'))
  return /^\d+$/.test(user) ? user : null
}

/** Bandingkan dua JID setelah membuang segmen device. */
export function sameJid(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  return stripDevice(a) === stripDevice(b)
}

/** Bentuk kandidat JID dari daftar owner (nomor atau JID). */
export function resolveOwnerJids(
  owner: string | number | readonly (string | number)[] | undefined,
  defaultCountryCode = '62'
): string[] {
  if (owner === undefined) return []
  const list = Array.isArray(owner) ? owner : [owner]
  const out = new Set<string>()
  for (const item of list) {
    const raw = String(item).trim()
    if (!raw) continue
    try {
      out.add(toJid(raw, defaultCountryCode))
      const phone = jidToPhone(toJid(raw, defaultCountryCode))
      if (phone) out.add(`${phone}@s.whatsapp.net`)
    } catch {
      // abaikan entri owner yang tidak valid
    }
  }
  return [...out]
}
