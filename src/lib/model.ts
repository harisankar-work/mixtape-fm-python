import { z } from 'zod'

export const MAX_TRACKS = 20
export const skins = ['cd', 'cassette', 'ipod', 'scrapbook', 'webcore'] as const
export const skinName = {cd:'CD player', cassette:'Cassette tape', ipod:'iPod Classic', scrapbook:'Scrapbook', webcore:'Webcore'} as const
export const patterns = ['sunset', 'waves', 'checker', 'stars'] as const
export const videoId = /^[A-Za-z0-9_-]{11}$/
export const imageData = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/
export const labels = {
  brand_tagline: 'Header tagline', hero_eyebrow:'Home eyebrow', hero_title:'Home headline',
  hero_accent:'Home highlighted line', hero_description:'Home introduction',
  recipient_eyebrow:'Recipient eyebrow', recipient_title:'Recipient headline',
  recipient_accent:'Recipient highlighted line', recipient_description:'Recipient introduction',
  player_kicker:'Player kicker', player_hint:'Player hint', side_label:'Disc or side label',
  dedication_heading:'Dedication heading', tracklist_heading:'Tracklist heading', preview_heading:'Preview heading',
  burn_button_label:'Burn button', share_button_label:'Share button', make_own_label:'Reply button',
  now_playing_label:'Now playing label', previous_button_label:'Previous button', play_button_label:'Play button',
  pause_button_label:'Pause button', next_button_label:'Next button', playback_note:'Playback note',
  burning_text:'Burning headline', burn_complete_text:'Burning subtitle', footer_text:'Footer text',
}
const copySchema = z.partialRecord(z.enum(Object.keys(labels) as [keyof typeof labels, ...(keyof typeof labels)[]]), z.string().max(500))

export function safeImage(value: string) {
  if (value.length <= 60000 && imageData.test(value)) return true
  if (value.length > 700) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}

export const trackSchema = z.strictObject({
  key:z.string().min(1).max(64), video:z.string().regex(videoId), title:z.string().max(120),
  note:z.string().max(300), side:z.enum(['A','B']), duration:z.number().int().min(1).max(86400).optional(),
})
export const mixSchema = z.strictObject({
  v:z.literal(1), title:z.string().max(100), sender:z.string().max(80), recipient:z.string().max(80),
  note:z.string().max(700), cover:z.string().max(60000).refine(value => !value || safeImage(value)),
  skin:z.enum(skins), pattern:z.enum(patterns), color:z.string().regex(/^#[0-9a-fA-F]{6}$/),
  wrap:z.boolean(), sides:z.boolean(), copy:copySchema, tracks:z.array(trackSchema).max(MAX_TRACKS),
}).refine(mix => new Set(mix.tracks.map(track => track.key)).size === mix.tracks.length)
export const publishSchema = mixSchema.refine(mix => Boolean(mix.title.trim()) && mix.tracks.length > 0 && mix.tracks.every(track => Boolean(track.title.trim())), 'Add a title and at least one valid song.')
export type Mix = z.infer<typeof mixSchema>
export type Track = z.infer<typeof trackSchema>
export type Skin = Mix['skin']
export const blankMix = (): Mix => ({
  v:1, title:'', sender:'', recipient:'', note:'', cover:'', skin:'cd', pattern:'sunset',
  color:'#ff663c', wrap:false, sides:false, copy:{}, tracks:[],
})
export function orderedTracks(mix: Mix) {
  return mix.sides ? [...mix.tracks.filter(t => t.side === 'A'), ...mix.tracks.filter(t => t.side === 'B')] : mix.tracks
}
export function moveTrack<T>(items: T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const result = [...items]
  const [item] = result.splice(from, 1)
  result.splice(to, 0, item)
  return result
}
