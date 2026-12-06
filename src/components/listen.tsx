'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { decodeMix, readShare } from '@/lib/share'
import { preference } from '@/lib/storage'
import type { Mix } from '@/lib/model'
import { Shell } from './shell'
import Player from './player'

async function fingerprint(payload:string) {
  if (!crypto.subtle) return undefined
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload)))
  return Array.from(hash.slice(0,12),byte=>byte.toString(16).padStart(2,'0')).join('')
}

export default function Listen() {
  const router = useRouter()
  const [payload,setPayload] = useState<string|null>(null)
  const [progress,setProgress] = useState<string>()
  const [mix,setMix] = useState<Mix>()
  const [error,setError] = useState('')
  const [password,setPassword] = useState('')
  const [loading,setLoading] = useState(true)
  const [haptics,setHaptics] = useState(true)
  const revision = useRef<symbol | null>(null)
  const encrypted = payload?.startsWith('e1.')
  useEffect(()=>{
    async function load() {
      const generation=Symbol(); revision.current=generation
      const value=readShare(location.hash,location.search)
      setMix(undefined);setError('');setPassword('');setPayload(value);setProgress(undefined)
      setHaptics(preference('haptics')!=='off')
      if(!value){setLoading(false);setError('This gift link is missing its mixtape.');return}
      if(value.length>16000){setLoading(false);setError('This mixtape link is too large.');return}
      setLoading(true)
      const progressKey=await fingerprint(value).catch(()=>undefined)
      if(generation!==revision.current)return
      setProgress(progressKey)
      try {
        if(!value.startsWith('e1.')) {
          const next=await decodeMix(value)
          if(generation===revision.current)setMix(next)
        }
      } catch(cause) {
        if(generation===revision.current)setError(cause instanceof Error?cause.message:'The gift could not be opened.')
      } finally {
        if(generation===revision.current)setLoading(false)
      }
    }
    void load()
    addEventListener('hashchange',load)
    return ()=>{revision.current=null;removeEventListener('hashchange',load)}
  },[])
  async function unlock(){
    if(!payload)return
    const generation=revision.current
    setLoading(true);setError('')
    try {
      const next=await decodeMix(payload,password)
      if(generation===revision.current){setMix(next);setPassword('')}
    } catch(cause) {
      if(generation===revision.current)setError(cause instanceof Error?cause.message:'The gift could not be opened.')
    } finally {
      if(generation===revision.current)setLoading(false)
    }
  }
  return <Shell tagline={mix?.copy.brand_tagline}>
    <main className="listen-main content-width" id="main" tabIndex={-1}>
      {mix ? <Player mix={mix} progressKey={progress} haptics={haptics} reply={()=>{
        try { sessionStorage.setItem('mixtape.reply',JSON.stringify({recipient:mix.sender,sender:mix.recipient})) } catch {}
        router.push('/')
      }}/> : <section className="listen-state">
        {encrypted ? <><LockKeyhole size={34}/><h1>A mixtape, under lock.</h1><p>Enter the password from the person who sent it.</p><form className="fields" onSubmit={event=>{event.preventDefault();void unlock()}}><label>Gift password<input type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button primary" disabled={loading}>Unlock mixtape <ArrowUpRight size={17}/></button></form></> :
        <><h1>{loading?'Opening your mixtape…':'This mixtape couldn’t open.'}</h1>{loading && <p role="status">Reading gift link…</p>}</>}
        {error && <p className="error" role="alert">{error}</p>}
        {!encrypted && !loading && <Link className="button" href="/">Go to the studio <ArrowUpRight size={17}/></Link>}
      </section>}
    </main>
  </Shell>
}
