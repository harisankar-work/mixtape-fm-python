import { z } from 'zod'
import { blankMix, labels, publishSchema, safeImage, type Mix } from './model'
import { parseVideo } from './youtube'

export const MAX_LINK_PAYLOAD = 16000
const MAX_JSON_BYTES = 100000
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', {fatal:true})
const aad = encoder.encode('mixtape.fm/e1')
const legacy = z.object({
  title:z.string().max(100).optional(), sender:z.string().max(80).optional(), recipient:z.string().max(80).optional(),
  note:z.string().max(700).optional(), cover:z.string().max(700).optional(), skin:z.string().max(80).optional(),
  tracks:z.array(z.object({title:z.string().max(120).optional(), url:z.string().max(500)})).max(20),
  copy:z.record(z.string().max(100),z.string().max(500)).optional(),
})

function base64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function unbase64(encoded: string) {
  if (encoded.length > MAX_LINK_PAYLOAD || !/^[\w-]+$/.test(encoded)) throw new Error('This mixtape link is malformed or too large.')
  return Uint8Array.from(atob(encoded.replace(/-/g,'+').replace(/_/g,'/')), character => character.charCodeAt(0))
}
async function transform(bytes: Uint8Array<ArrayBuffer>, compress: boolean) {
  const stream = compress ? new CompressionStream('deflate') : new DecompressionStream('deflate')
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      length += chunk.value.byteLength
      if (length > MAX_JSON_BYTES) throw new Error('This mixtape exceeds the decompression limit.')
      chunks.push(chunk.value)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  const result = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) { result.set(chunk,offset); offset += chunk.length }
  return result
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!password || password.length > 256) throw new Error('Enter a password of up to 256 characters.')
  if (!globalThis.crypto?.subtle) throw new Error('Password protection requires a secure browser connection.')
  const material = await crypto.subtle.importKey('raw', encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
const encryptedOverhead = 16 + 12 + 16
export function sharePayloadLength(compressedBytes: number, encrypted: boolean) {
  return 3 + Math.ceil((compressedBytes + (encrypted ? encryptedOverhead : 0)) * 4 / 3)
}
export async function prepareShare(mix: Mix) {
  const validated = publishSchema.safeParse(mix)
  if (!validated.success) throw new Error('Add a title and at least one valid song, and check your cover URL.')
  const json = encoder.encode(JSON.stringify(validated.data))
  if (json.length > MAX_JSON_BYTES) throw new Error('This mixtape is too large to share.')
  return transform(json,true)
}
export async function encodePreparedMix(bytes: Uint8Array<ArrayBuffer>, password?: string) {
  if (sharePayloadLength(bytes.length,Boolean(password)) > MAX_LINK_PAYLOAD) {
    throw new Error('This link is too long. Use generated art, an image URL, or shorter notes.')
  }
  if (!password) return 'z1.' + base64(bytes)
  if (password.length < 8) throw new Error('Use at least 8 characters for the password.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const derived = await key(password,salt)
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},derived,bytes))
  const body = new Uint8Array(salt.length+iv.length+encrypted.length)
  body.set(salt); body.set(iv,salt.length); body.set(encrypted,salt.length+iv.length)
  return 'e1.' + base64(body)
}
export async function encodeMix(mix: Mix, password?: string) {
  return encodePreparedMix(await prepareShare(mix),password)
}
function migrate(raw: unknown): Mix {
  const old = legacy.parse(raw)
  const previousSkins: Record<string,Mix['skin']> = {'CD player':'cd','Cassette tape':'cassette','iPod classic':'ipod','Scrapbook':'scrapbook','Webcore':'webcore'}
  return publishSchema.parse({
    ...blankMix(), title:old.title?.trim() || 'A little mixtape for you', sender:old.sender ?? '', recipient:old.recipient ?? '',
    note:old.note ?? '', cover:old.cover && safeImage(old.cover) ? old.cover : '', skin:previousSkins[old.skin ?? ''] ?? 'cd',
    copy:Object.fromEntries(Object.entries(old.copy ?? {}).filter(([name]) => Object.hasOwn(labels,name))),
    tracks:old.tracks.flatMap((track,index) => {
      const video = parseVideo(track.url)
      return video ? [{key:'legacy-'+index, title:track.title?.trim() || 'Untitled track', video, note:'', side:'A'}] : []
    }),
  })
}
export function readShare(hash: string, search: string) {
  if (hash.startsWith('#mix=')) return hash.slice(5)
  return new URLSearchParams(search).get('mix')
}
export async function decodeMix(payload: string, password?: string) {
  if (payload.length > MAX_LINK_PAYLOAD) throw new Error('This mixtape link is too large.')
  const modern = payload.startsWith('z1.') || payload.startsWith('e1.')
  const encrypted = payload.startsWith('e1.')
  let bytes = unbase64(modern ? payload.slice(3) : payload.replace(/={1,2}$/,''))
  if (encrypted) {
    if (bytes.length < 45) throw new Error('This encrypted link is incomplete.')
    if (!password) throw new Error('Enter the password for this mixtape.')
    const salt = bytes.slice(0,16)
    const iv = bytes.slice(16,28)
    const derived = await key(password,salt)
    try {
      bytes = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},derived,bytes.slice(28)))
    } catch { throw new Error('That password did not open the mixtape. Check the password and try again.') }
  }
  try {
    const raw: unknown = JSON.parse(decoder.decode(await transform(bytes,false)))
    return modern ? publishSchema.parse(raw) : migrate(raw)
  } catch { throw new Error('This mixtape link is damaged, unsupported, or too large.') }
}
