import { deflateSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { blankMix, moveTrack, orderedTracks, publishSchema, safeImage, type Mix } from '../src/lib/model'
import { metadata, parseVideo } from '../src/lib/youtube'
import { decodeMix, encodeMix, MAX_LINK_PAYLOAD, readShare } from '../src/lib/share'
import { nextIndex, playbackError } from '../src/lib/playback'
import { parseImport, recoverLibrary } from '../src/lib/storage'

const video = 'dQw4w9WgXcQ'
const track = {key:'one',video,title:'First song',note:'เพลงนี้ให้เธอ',side:'B'} as const
const mix:Mix = {...blankMix(),title:'春の音楽 💿',note:'Մեղեդի für dich',tracks:[track]}
describe('YouTube URLs and metadata',()=>{
  it.each([
    video,'youtu.be/'+video+'?si=123','https://m.youtube.com/watch?feature=share&v='+video,
    'https://www.youtube.com/shorts/'+video,'https://www.youtube-nocookie.com/embed/'+video,
    'https://www.youtube.com/live/'+video,'https://music.youtube.com/watch?v='+video,
  ])('accepts %s',url=>expect(parseVideo(url)).toBe(video))
  it.each(['javascript:alert(1)','https://youtube.com.example/watch?v='+video,'https://youtube.com@evil.com/watch?v='+video,
    'https://evil.com/youtu.be/'+video,'https://youtu.be/'+video+'extra','https://youtu.be:445/'+video,'https://youtube.com/playlist?list='+video])('rejects %s',url=>expect(parseVideo(url)).toBeNull())
  it('reads title from the official endpoint',async()=>{
    const request=vi.fn(async(input: string|URL|Request)=>{const url=new URL(input instanceof Request?input.url:input);expect(url.hostname).toBe('www.youtube.com');expect(url.pathname).toBe('/oembed');return Response.json({title:'  Title  '})})
    await expect(metadata(video,request)).resolves.toEqual({status:'found',title:'Title'})
  })
  it('falls back on network failures and quota limits',async()=>{
    const reject=vi.fn().mockRejectedValue(new TypeError('CORS'))
    await expect(metadata(video,reject)).resolves.toEqual({status:'manual'})
    await expect(metadata(video,vi.fn().mockResolvedValue(new Response(null,{status:429})))).resolves.toEqual({status:'manual'})
  })
  it('distinguishes an unavailable video',async()=>{
    await expect(metadata(video,vi.fn().mockResolvedValue(new Response(null,{status:404})))).resolves.toEqual({status:'unavailable'})
  })
})
describe('Format and playback',()=>{
  it('orders both sides and moves individual tracks',()=>{
    expect(moveTrack(['a','b','c'],2,0)).toEqual(['c','a','b'])
    expect(moveTrack(['a','b'],1,-1)).toEqual(['a','b'])
    expect(orderedTracks({...mix,sides:true,tracks:[track,{...track,key:'two',side:'A'}]}).map(item=>item.key)).toEqual(['two','one'])
  })
  it('allows intentional repeated videos while rejecting repeated row keys',()=>{
    expect(publishSchema.safeParse({...mix,tracks:[track,{...track,key:'two'}]}).success).toBe(true)
    expect(publishSchema.safeParse({...mix,tracks:[track,track]}).success).toBe(false)
  })
  it('rejects unknown fields and invalid covers, titles or track counts',()=>{
    expect(publishSchema.safeParse({...mix,foreign:true}).success).toBe(false)
    expect(publishSchema.safeParse({...mix,title:''}).success).toBe(false)
    expect(publishSchema.safeParse({...mix,tracks:Array.from({length:21},(_,i)=>({...track,key:String(i)}))}).success).toBe(false)
    expect(publishSchema.safeParse({...mix,cover:'javascript:alert(1)'}).success).toBe(false)
    expect(safeImage('https://user:password@example.org/a.jpg')).toBe(false)
    expect(safeImage('data:image/svg+xml;base64,AAAA')).toBe(false)
  })
  it('advances through the final song and maps recoverable errors',()=>{
    expect(nextIndex(0,3)).toBe(1)
    expect(nextIndex(2,3)).toBeNull()
    expect(playbackError(150)).toContain('only be played on YouTube')
    expect(playbackError(100)).toContain('removed')
  })
})
describe('Share format',()=>{
  it('round trips compressed Unicode', async()=>{
    const payload=await encodeMix(mix)
    expect(payload).toMatch(/^z1\.[\w-]+$/)
    expect(payload.length).toBeLessThan(Buffer.from(JSON.stringify(mix)).toString('base64').length)
    await expect(decodeMix(payload)).resolves.toEqual(mix)
    expect(readShare('#mix='+payload,'?mix=old')).toBe(payload)
  })
  it('migrates the original Python zlib payload',async()=>{
    const payload=deflateSync(JSON.stringify({title:'以前のテープ',skin:'Cassette tape',copy:{side_label:'A面'},tracks:[{title:'Old song',url:'youtu.be/'+video}]})).toString('base64url')
    expect(readShare('','?mix='+payload)).toBe(payload)
    await expect(decodeMix(payload)).resolves.toMatchObject({title:'以前のテープ',skin:'cassette',copy:{side_label:'A面'},tracks:[{video,title:'Old song'}]})
  })
  it('rejects malformed, oversized and expanded payloads',async()=>{
    const compressed = deflateSync(JSON.stringify({...mix,note:'x'.repeat(130000)})).toString('base64url')
    await expect(decodeMix('z1.'+compressed)).rejects.toThrow()
    await expect(decodeMix('z1.bad!')).rejects.toThrow()
    await expect(decodeMix('a'.repeat(MAX_LINK_PAYLOAD+1))).rejects.toThrow('too large')
  })
  it('uses a different salt and IV each time and rejects wrong passwords or edits',async()=>{
    const password='keep-this-secret'
    const payload=await encodeMix(mix,password)
    expect(payload).toMatch(/^e1\./)
    expect(payload).not.toContain(password)
    expect(await encodeMix(mix,password)).not.toBe(payload)
    await expect(decodeMix(payload,password)).resolves.toEqual(mix)
    await expect(decodeMix(payload,'incorrect')).rejects.toThrow('password')
    const changed=payload.slice(0,60)+(payload[60]==='A'?'B':'A')+payload.slice(61)
    await expect(decodeMix(changed,password)).rejects.toThrow()
    await expect(encodeMix(mix,'short')).rejects.toThrow('8 characters')
  })
})
describe('Local drafts and imports',()=>{
  const draft={id:'test',mix,updated:10}
  it('preserves valid local drafts and recovers records from corrupt data',()=>{
    expect(recoverLibrary({v:1,drafts:[draft]})).toEqual({drafts:[draft],recovered:false})
    expect(recoverLibrary({v:1,drafts:[{id:1},draft]})).toEqual({drafts:[draft],recovered:true})
  })
  it('accepts individual and complete exports and rejects corrupt imports',()=>{
    expect(parseImport(mix)).toEqual({mix})
    expect(parseImport({v:1,drafts:[draft]})).toEqual({drafts:[draft]})
    expect(()=>parseImport({v:2,drafts:[draft]})).toThrow()
  })
})
