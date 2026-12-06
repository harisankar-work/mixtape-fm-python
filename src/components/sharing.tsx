'use client'
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight, Check, Copy, Download, FileJson, Printer, QrCode, Share2 } from 'lucide-react'
import QRCode from 'qrcode'
import { encodePreparedMix, MAX_LINK_PAYLOAD, prepareShare, sharePayloadLength } from '@/lib/share'
import { compactCover, coverDownload, downloadJson, slug } from '@/lib/artwork'
import { type Mix } from '@/lib/model'
import { Cover } from './art'
import { preference, remember } from '@/lib/storage'

const shareOrigin = process.env.NEXT_PUBLIC_SHARE_ORIGIN || 'https://mixtape-fm.vercel.app'
const recipientUrl = new URL('/listen/',shareOrigin).href
const MAX_QR_BYTES = 2953
const LONG_LINK = 2000
const urlLength = (size:number,protect:boolean) => recipientUrl.length+'#mix='.length+sharePayloadLength(size,protect)
function readLastLink(draftId: string) {
  const url = preference('last-gift.'+draftId) ?? ''
  return url.startsWith(recipientUrl+'#mix=') && url.length <= recipientUrl.length+5+MAX_LINK_PAYLOAD ? url : ''
}

const burnMotion = {
  cd:{initial:{scale:.78,rotate:-170},animate:{scale:1,rotate:180}},
  cassette:{initial:{scale:.9,y:10},animate:{scale:1,y:0}},
  ipod:{initial:{scale:1,y:15},animate:{scale:1,y:0}},
  scrapbook:{initial:{rotate:-18,x:-45,y:14},animate:{rotate:-4,x:0,y:0}},
  webcore:{initial:{scale:.92,opacity:.3},animate:{scale:1,opacity:1}},
}
const burnCopy = {cd:'Burning your CD',cassette:'Recording your cassette',ipod:'Syncing your tracks',scrapbook:'Putting the pages together',webcore:'Transferring files'}
export function Sharing({mix,draftId}: {mix:Mix;draftId:string}) {
  const [password,setPassword] = useState('')
  const [protect,setProtect] = useState(false)
  const [busy,setBusy] = useState(false)
  const [burning,setBurning] = useState(false)
  const [link,setLink] = useState('')
  const [error,setError] = useState('')
  const [status,setStatus] = useState('')
  const [qr,setQr] = useState('')
  const [card,setCard] = useState(false)
  const [lastLink,setLastLink] = useState(()=>readLastLink(draftId))
  const [compact,setCompact] = useState(false)
  const [prepared,setPrepared] = useState<{mix:Mix;bytes:Uint8Array<ArrayBuffer>;compact:boolean}|null>(null)
  const [preparationError,setPreparationError] = useState<{compact:boolean;message:string}|null>(null)
  const active = prepared?.compact===compact ? prepared : null
  const sizingError = preparationError?.compact===compact ? preparationError.message : ''
  const estimate = active ? urlLength(active.bytes.length,protect) : 0
  const exceedsLimit = active && sharePayloadLength(active.bytes.length,protect)>MAX_LINK_PAYLOAD
  const canShowQr = link.length <= MAX_QR_BYTES
  const publicMix = active?.mix ?? mix
  useEffect(()=>{
    let current=true
    async function prepare(){
      try {
        const version = compact ? {...mix,cover:await compactCover(mix.cover)} : mix
        const bytes=await prepareShare(version)
        if(current){setPreparationError(null);setPrepared({mix:version,bytes,compact})}
      } catch(cause) {
        if(current)setPreparationError({compact,message:cause instanceof Error?cause.message:'Could not prepare your mixtape.'})
      }
    }
    void prepare()
    return ()=>{current=false}
  },[mix,compact])
  const reduce = useReducedMotion()
  useEffect(() => {
    if (!burning) return
    const timer = setTimeout(()=>setBurning(false),1150)
    return ()=>clearTimeout(timer)
  },[burning])
  async function generate() {
    if(!active || exceedsLimit)return
    setError('');setStatus('');setBusy(true);setQr('');setLink('')
    try {
      if (protect && password.length < 8) throw new Error('Use at least 8 characters for the password.')
      const payload = await encodePreparedMix(active.bytes,protect?password:undefined)
      const url=recipientUrl+'#mix='+payload
      setLink(url);setLastLink(url);remember('last-gift.'+draftId,url)
      setPassword('');setBurning(!reduce)
    } catch (cause) { setError(cause instanceof Error?cause.message:'Could not create a share link.') }
    finally {setBusy(false)}
  }
  async function copy(url=link) {
    try {await navigator.clipboard.writeText(url);setStatus('Link copied.')}
    catch {setStatus('Select the link below to copy it manually.')}
  }
  async function nativeShare() {
    if (!navigator.share) {await copy();return}
    try{await navigator.share({title:mix.title,url:link});setStatus('Share completed.')}
    catch(cause){if(!(cause instanceof DOMException) || cause.name!=='AbortError')await copy()}
  }
  async function showQr() {
    try {setQr(await QRCode.toDataURL([{data:new TextEncoder().encode(link),mode:'byte'}],{width:480,margin:3,errorCorrectionLevel:'L'}))}
    catch { setError('This link is too long for a QR code. Share the link directly.') }
  }
  return <div className="share-panel">
    {!link && <>
      <p className="share-summary">{mix.title || 'Untitled mixtape'} · {mix.tracks.length} {mix.tracks.length===1?'track':'tracks'}</p>
      <label className="check"><input type="checkbox" checked={protect} onChange={e=>{setProtect(e.target.checked);setPassword('')}}/>Password protect this gift</label>
      {protect ? <label>Password<input aria-label="Password" aria-describedby="gift-password-hint" type="password" autoComplete="new-password" minLength={8} maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/><small id="gift-password-hint">Send the password separately. It can’t be recovered.</small></label> :
      <p className="field-hint">Anyone with the link can open it. Standard links are encoded without encryption.</p>}
      {mix.cover.startsWith('data:') && <label className="check"><input type="checkbox" checked={compact} disabled={busy} onChange={event=>setCompact(event.target.checked)}/>Use compact artwork for this gift link</label>}
      {sizingError && <p className="error" role="alert">{sizingError}</p>}
      {exceedsLimit ? <p className="notice">This gift is too large to share. Try compact or generated artwork or shorten the notes.</p> :
      estimate>MAX_QR_BYTES ? <p className="notice">This gift link is too long for a QR code. Try compact artwork or send the link directly.</p> :
      estimate>LONG_LINK ? <p className="notice">This gift makes a long link. Some messaging apps may truncate it.</p> :
      !active && !sizingError && <p className="field-hint" role="status">Checking gift link size…</p>}
      <button className="button primary" type="button" disabled={busy || !active || Boolean(sizingError || exceedsLimit)} onClick={()=>void generate()}>{busy?'Creating link…':(mix.copy.burn_button_label || 'Burn mixtape')} <ArrowUpRight size={17}/></button>
      {lastLink && <details className="notice"><summary>Last generated gift link</summary>
        <p className="field-hint">This link contains the version you shared at the time.</p>
        <label>Previous gift link<input readOnly value={lastLink} onFocus={event=>event.currentTarget.select()}/></label>
        <div className="button-row"><button className="button compact" onClick={()=>void copy(lastLink)}><Copy size={16}/>Copy previous link</button><a className="button compact" href={lastLink} target="_blank" rel="noreferrer">Open previous gift <ArrowUpRight size={15}/></a></div>
      </details>}
    </>}
    {burning && <div className={'burn-effect burn-'+mix.skin}>
      <motion.div className="burn-art" aria-hidden="true" {...burnMotion[mix.skin]} transition={{duration:.83}}>
        <Cover mix={publicMix}/>
        {mix.skin==='cassette' && <div className="burn-reels"><i/><i/></div>}
        {(mix.skin==='ipod' || mix.skin==='webcore') && <div className="burn-progress"><motion.i initial={{scaleX:0}} animate={{scaleX:1}} transition={{duration:1,ease:'linear'}}/></div>}
      </motion.div>
      <p role="status">{mix.copy.burning_text || burnCopy[mix.skin]}…</p>
      {mix.copy.burn_complete_text && <p>{mix.copy.burn_complete_text}</p>}
      <button className="button compact" onClick={()=>setBurning(false)}>Skip animation</button>
    </div>}
    {link && !burning && <>
      <div className="notice success"><Check size={18}/>Your mixtape is ready to send.</div>
      <p className="field-hint">{protect ? 'Send the link and give the recipient the password separately.' : 'Send this link to your recipient. Anyone with the link can open it without signing in.'}</p>
      <label>Gift link<input readOnly value={link} onFocus={e=>e.currentTarget.select()}/></label>
      {!canShowQr ? <p className="notice">This link is too long for a QR code. Share the link directly.</p> :
      link.length>LONG_LINK && <p className="notice">This link is long. Some messaging apps may truncate it.</p>}
      <div className="button-row">
        <button className="button primary" onClick={()=>void copy()}><Copy size={16}/>Copy link</button>
        <button className="button" onClick={()=>void nativeShare()}><Share2 size={16}/>Share</button>
        <a className="button" href={'https://wa.me/?text='+encodeURIComponent(link)} rel="noreferrer" target="_blank">WhatsApp <ArrowUpRight size={15}/></a>
        <button className="button" disabled={!canShowQr} onClick={()=>void showQr()}><QrCode size={16}/>QR code</button>
        <a className="button" href={link} target="_blank" rel="noreferrer">{mix.copy.share_button_label || 'Open gift'} <ArrowUpRight size={15}/></a>
      </div>
      {qr && <div className="qr">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR code is generated locally as a data URL. */}
        <img src={qr} alt="QR code for this mixtape" width={210} height={210}/><a className="button" href={qr} download="mixtape-qr.png"><Download size={16}/>Download QR code</a>
      </div>}
      <div className="button-row share-downloads">
        <button className="button compact" onClick={()=>void coverDownload(publicMix).catch(cause=>setError(cause.message))}><Download size={16}/>Cover artwork</button>
        <button className="button compact" onClick={()=>downloadJson(publicMix,slug(mix.title)+'.json')}><FileJson size={16}/>Export JSON</button>
        <button className="button compact" onClick={()=>setCard(!card)} aria-expanded={card}><Printer size={16}/>Gift card</button>
      </div>
      {card && <><article className="gift-card"><Cover mix={publicMix}/><h2>{mix.title}</h2><p>{mix.sender && 'From '+mix.sender}{mix.recipient && ' · For '+mix.recipient}</p>{mix.note && <p>{mix.note}</p>}{qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- QR code is generated locally.
        <img src={qr} alt="Scan to open mixtape" width={140} height={140}/>
      ) : <p className="gift-print-url">{link}</p>}</article><button className="button" onClick={()=>window.print()}><Printer size={16}/>Print gift card</button></>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <p role="status">{status}</p>
  </div>
}
