/** Test helper (unit and e2e tests): builds .zip files like .docx and .xlsx. Not part of the app. */
import { deflateRawSync } from 'node:zlib'

/** A minimal .zip (method 0 = stored, 8 = deflated), like .docx and .xlsx files are. */
export function zipMany(files: Record<string, string>, method: 0 | 8 = 8): ArrayBuffer {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const raw = enc.encode(content)
    const data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw
    const n = enc.encode(name)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(8, method, true)
    local.setUint32(18, data.length, true)
    local.setUint32(22, raw.length, true)
    local.setUint16(26, n.length, true)
    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(10, method, true)
    central.setUint32(20, data.length, true)
    central.setUint32(24, raw.length, true)
    central.setUint16(28, n.length, true)
    central.setUint32(42, offset, true)
    const l = new Uint8Array([...new Uint8Array(local.buffer), ...n, ...data])
    locals.push(l)
    centrals.push(new Uint8Array([...new Uint8Array(central.buffer), ...n]))
    offset += l.length
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, centrals.length, true)
  end.setUint16(10, centrals.length, true)
  end.setUint32(12, cdSize, true)
  end.setUint32(16, offset, true)
  const parts = [...locals, ...centrals, new Uint8Array(end.buffer)]
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out.buffer
}
