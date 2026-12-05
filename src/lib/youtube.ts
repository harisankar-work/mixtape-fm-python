import { videoId } from './model'

const hosts = new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com'])
export function parseVideo(input: string): string | null {
  const value = input.trim()
  if (videoId.test(value)) return value
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null
    let id: string | null = null
    if (url.hostname === 'youtu.be') id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null
    if (hosts.has(url.hostname)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(?:embed|shorts|live|v)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null
    }
    return id && videoId.test(id) ? id : null
  } catch { return null }
}

export const youtubeLink = (id: string) => 'https://www.youtube.com/watch?v=' + id
export const thumbnail = (id: string) => 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'
type Metadata = { title?: string; status: 'found' | 'unavailable' | 'manual' }
const cache = new Map<string, { expires: number; value: Promise<Metadata> }>()
export async function metadata(id: string, request = fetch): Promise<Metadata> {
  if (!videoId.test(id)) return {status:'manual'}
  const endpoint = new URL('https://www.youtube.com/oembed')
  endpoint.searchParams.set('url', youtubeLink(id))
  endpoint.searchParams.set('format','json')
  try {
    const response = await request(endpoint, {signal:AbortSignal.timeout(4500), referrerPolicy:'no-referrer', credentials:'omit'})
    if ([401, 403, 404, 410].includes(response.status)) return {status:'unavailable'}
    if (!response.ok) return {status:'manual'}
    const body = await response.json()
    return typeof body.title === 'string' && body.title.trim()
      ? {status:'found', title:body.title.trim().slice(0,120)}
      : {status:'manual'}
  } catch { return {status:'manual'} }
}
export async function cachedMetadata(id: string) {
  const cached = cache.get(id)
  if (cached && cached.expires > Date.now()) return cached.value
  if (cache.size >= 100) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  const value = metadata(id)
  cache.set(id, {expires:Date.now() + 300000, value})
  if ((await value).status === 'manual' && cache.get(id)?.value === value) cache.delete(id)
  return value
}
