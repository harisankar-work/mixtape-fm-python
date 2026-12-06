'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, AudioLines, BookOpen, CassetteTape, Check, Disc3, Eye, FolderOpen, Gift, Headphones, Heart, Monitor, Music2, Play, Radio, Smartphone, Upload } from 'lucide-react'
import { blankMix, labels, patterns, safeImage, skinName, skins, type Mix } from '@/lib/model'
import { DraftConflict, draftRevision, loadLibrary, preference, remember, saveDraft, type Draft } from '@/lib/storage'
import { readShare } from '@/lib/share'
import { downloadJson, prepareCover, slug } from '@/lib/artwork'
import { Cover, HeroArt } from './art'
import { Dialog } from './dialog'
import { Library } from './library'
import { Shell } from './shell'
import { Tracks, type TrackStatus } from './tracks'
import { cachedMetadata } from '@/lib/youtube'
import type { Track } from '@/lib/model'

const Player = dynamic(()=>import('./player'),{loading:()=> <p role="status">Loading player…</p>})
const Sharing = dynamic(()=>import('./sharing').then(module=>module.Sharing))
const Listen = dynamic(()=>import('./listen'))
const formats = {cd:Disc3,cassette:CassetteTape,ipod:Headphones,scrapbook:BookOpen,webcore:Radio}
const steps = [{name:'Tracks',icon:Music2},{name:'Details',icon:Heart},{name:'Player',icon:Disc3},{name:'Share',icon:Gift}]
const colors = ['#ff663c','#f0be64','#a3c8ae','#8bb5d6','#e19aac','#d7cdb5']
const formatNotes = {cd:'Jewel case and liner notes',cassette:'Reels, sides and a flip',ipod:'Pocket player with click wheel',scrapbook:'Photos and paper notes',webcore:'A little window to 1999'}
const demo:Mix = {...blankMix(),title:'Songs for the long way home',sender:'mixtape.fm',recipient:'you',note:'For the roads you take when you need a little longer with the music.',tracks:[
  {key:'demo-1',title:'Never Gonna Give You Up',video:'dQw4w9WgXcQ',note:'A little joy for the road.',side:'A'},
  {key:'demo-2',title:'Take On Me',video:'djV11Xbc914',note:'One to sing along to.',side:'A'},
]}

function Details({mix,update,haptics,setHaptics,titleRequired}: {
  mix:Mix;update:(value:Partial<Mix>)=>void;haptics:boolean;setHaptics:(value:boolean)=>void;titleRequired:boolean
}) {
  const [error,setError] = useState('')
  const [url,setUrl] = useState(mix.cover.startsWith('data:')?'':mix.cover)
  const [uploading,setUploading] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  useEffect(()=>{if(titleRequired)titleInput.current?.focus()},[titleRequired])
  return <div className="fields">
    <label>Mixtape title<input ref={titleInput} required aria-invalid={titleRequired || undefined} aria-describedby={titleRequired?'required-title':undefined} value={mix.title} maxLength={100} placeholder="Songs for the long way home" onChange={e=>update({title:e.target.value})}/></label>
    {titleRequired && <p id="required-title" className="error" role="alert">Give your mixtape a title before sharing.</p>}
    <div className="field-pair"><label>From<input value={mix.sender} maxLength={80} placeholder="Your name" onChange={e=>update({sender:e.target.value})}/></label><label>For<input value={mix.recipient} maxLength={80} placeholder="Their name" onChange={e=>update({recipient:e.target.value})}/></label></div>
    <label>Dedication<textarea rows={4} value={mix.note} maxLength={700} placeholder="Tell them why you picked these songs." onChange={e=>update({note:e.target.value})}/></label>
    <fieldset className="art-options"><legend>Cover artwork</legend>
      <div className="swatches">{colors.map((color,i)=><button type="button" key={color} style={{background:color}} aria-label={['Tomato','Honey','Sage','Sky','Rose','Oat'][i]} aria-pressed={mix.color===color} onClick={()=>update({color})}>{mix.color===color && <Check size={17}/>}</button>)}</div>
      <label>Pattern<select value={mix.pattern} onChange={e=>update({pattern:e.target.value as Mix['pattern']})}>{patterns.map(pattern=><option key={pattern} value={pattern}>{pattern[0].toUpperCase()+pattern.slice(1)}</option>)}</select></label>
      <label>Cover image URL<input type="url" placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)} onBlur={()=>{
        if(!url.trim() && !mix.cover.startsWith('data:')){update({cover:''});setError('');return}
        if(url.trim() && safeImage(url.trim())){update({cover:url.trim()});setError('')}
        else if(url.trim())setError('Enter a secure HTTPS image URL.')
      }}/></label>
      <input type="file" ref={upload} hidden accept="image/png,image/jpeg,image/avif,image/webp" aria-label="Upload cover image" onChange={e=>{
        const file=e.target.files?.[0];e.target.value=''
        if(!file)return
        setUploading(true);setError('')
        void prepareCover(file).then(cover=>{update({cover});setUrl('')}).catch(cause=>setError(cause.message)).finally(()=>setUploading(false))
      }}/>
      <div className="button-row"><button className="button compact" type="button" disabled={uploading} onClick={()=>upload.current?.click()}><Upload size={16}/>{uploading?'Preparing image…':'Upload an image'}</button>{mix.cover && <button className="button compact" type="button" onClick={()=>{update({cover:''});setUrl('');setError('')}}>Use generated art</button>}</div>
      <p className="field-hint">Uploads are compressed and travel inside the gift link. Linked images stay with their original host.</p>
      {error && <p role="alert" className="error">{error}</p>}
    </fieldset>
    <label className="check"><input type="checkbox" checked={mix.wrap} onChange={e=>update({wrap:e.target.checked})}/>Wrap it as a gift</label>
    <label className="check"><input type="checkbox" checked={mix.sides} onChange={e=>update({sides:e.target.checked})}/>Group songs into Side A and Side B</label>
    <details className="advanced"><summary>Advanced customisation</summary>
      <label className="check"><input type="checkbox" checked={haptics} onChange={e=>setHaptics(e.target.checked)}/>Haptic feedback on this device</label>
      <label>Custom cover colour<input type="color" value={mix.color} onChange={e=>update({color:e.target.value})}/></label>
      <div className="field-pair">{Object.entries(labels).map(([key,text])=><label key={key}>{text}<input value={mix.copy[key as keyof typeof labels] ?? ''} maxLength={500} onChange={e=>update({copy:{...mix.copy,[key]:e.target.value}})}/></label>)}</div>
    </details>
  </div>
}

function editSession(revision?:string) {
  return {revision,queue:Promise.resolve(),conflict:false,lookups:new Map<string,symbol>()}
}

export default function Studio() {
  const [mix,setMix] = useState(blankMix)
  const [id,setId] = useState('')
  const [drafts,setDrafts] = useState<Draft[]>([])
  const [tab,setTab] = useState(0)
  const [view,setView] = useState<'studio'|'library'>('studio')
  const [dialog,setDialog] = useState<'preview'|'demo'|null>(null)
  const [mobile,setMobile] = useState(false)
  const [save,setSave] = useState('')
  const [haptics,setHaptics] = useState(true)
  const [legacy,setLegacy] = useState(false)
  const [ready,setReady] = useState(false)
  const [titleRequired,setTitleRequired] = useState(false)
  const [conflict,setConflict] = useState('')
  const [trackStatus,setTrackStatus] = useState<Record<string,TrackStatus>>({})
  const editor = useRef(editSession())
  const edited = useRef(false)
  const writes = useRef(0)
  const studio = useRef<HTMLElement>(null)
  const hasSongs = mix.tracks.length > 0
  function openDraft(draft:Draft) {
    edited.current = false
    editor.current = editSession(draftRevision(draft))
    setConflict('');setTitleRequired(false);setTrackStatus({})
    setMix(draft.mix);setId(draft.id);setTab(0);setView('studio');setSave('Saved on this device')
    remember('active-draft',draft.id)
    requestAnimationFrame(()=>studio.current?.scrollIntoView({block:'start'}))
  }
  useEffect(()=>{
    /* eslint-disable react-hooks/set-state-in-effect -- Read the fragment and local preferences after hydration. */
    if(readShare(location.hash,location.search)!==null){setLegacy(true);return}
    setHaptics(preference('haptics')!=='off')
    const initialEditor = editor.current
    let reply:string|null = null
    try { reply=sessionStorage.getItem('mixtape.reply') } catch {}
    if(reply){
      try{
        sessionStorage.removeItem('mixtape.reply')
        const info=JSON.parse(reply) as {recipient?:string;sender?:string}
        edited.current=true
        setMix({...blankMix(),recipient:typeof info.recipient==='string'?info.recipient.slice(0,80):'',sender:typeof info.sender==='string'?info.sender.slice(0,80):''})
        const fresh=crypto.randomUUID()
        setId(fresh);setTab(0);remember('active-draft',fresh)
        requestAnimationFrame(()=>studio.current?.scrollIntoView())
      } catch {}
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    void loadLibrary().then(result=>{
      setDrafts(result.drafts)
      const active = result.drafts.find(draft=>draft.id===preference('active-draft'))
      if(active && !reply && !edited.current && editor.current===initialEditor){
        editor.current=editSession(draftRevision(active))
        setId(active.id);setMix(active.mix);setSave('Saved on this device')
      }
      if(result.recovered)setSave('Recovered readable drafts from browser storage')
      setReady(true)
    })
  },[])
  useEffect(()=>{
    if(!edited.current || !id || !ready)return
    const session=editor.current
    const write = ++writes.current
    const draft={id,mix,updated:Date.now()}
    const latest=()=>editor.current===session && writes.current===write
    session.queue=session.queue.then(async()=>{
      if(session.conflict)return
      if(latest())setSave('Saving draft…')
      try {
        const saved=await saveDraft(draft,session.revision)
        session.revision=draftRevision(saved)
        setDrafts(old=>[saved,...old.filter(item=>item.id!==id)])
        if(latest())setSave('Saved on this device')
      } catch(cause) {
        if(cause instanceof DraftConflict){
          session.conflict=true
          if(editor.current===session){
            setConflict('This draft changed in another tab or was deleted. Your edits are still here.')
            setSave('Draft could not be saved')
          }
        } else if(latest())setSave('Draft could not be saved. Export a copy before leaving.')
      }
    })
  },[mix,id,ready])
  useEffect(()=>{
    if(save!=='Saving draft…' && !save.startsWith('Draft could'))return
    const warn = (event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=''}
    addEventListener('beforeunload',warn)
    return ()=>removeEventListener('beforeunload',warn)
  },[save])
  function update(value:Partial<Mix>) {
    edited.current=true
    if(!editor.current.conflict)setSave('Saving draft…')
    if(!id){const fresh=crypto.randomUUID();setId(fresh);remember('active-draft',fresh)}
    setMix(current=>({...current,...value}))
  }
  function newMix(){
    edited.current=false
    editor.current=editSession()
    setConflict('');setTitleRequired(false);setTrackStatus({})
    remember('active-draft','')
    setId('');setMix(blankMix());setSave('');setTab(0);setView('studio')
    requestAnimationFrame(()=>studio.current?.scrollIntoView({block:'start'}))
  }
  async function lookupTrack(track:Track, replaceTitle=false) {
    const session=editor.current
    const lookup=Symbol()
    session.lookups.set(track.key,lookup)
    setTrackStatus(status=>({...status,[track.key]:'checking'}))
    const meta=await cachedMetadata(track.video)
    if(editor.current!==session || session.lookups.get(track.key)!==lookup)return
    session.lookups.delete(track.key)
    setTrackStatus(status=>({...status,[track.key]:meta.status}))
    if(meta.title && replaceTitle){
      const title=meta.title
      setMix(current=>{
        const song=current.tracks.find(item=>item.key===track.key)
        if(!song || song.video!==track.video || song.title!==track.title)return current
        return {...current,tracks:current.tracks.map(item=>item===song?{...item,title}:item)}
      })
    }
  }
  function goStep(next:number){
    if(next>0 && !hasSongs)return
    if(next===3 && !mix.title.trim()){
      setTitleRequired(true)
      setTab(1)
      return
    }
    setTitleRequired(false)
    setTab(next)
  }
  async function reloadDraft(){
    const session=editor.current
    const {drafts}=await loadLibrary()
    if(editor.current!==session)return
    const newer=drafts.find(draft=>draft.id===id)
    if(newer)openDraft(newer)
    else setConflict('The saved draft was deleted. Save a copy to keep your edits.')
  }
  function saveCopy(){
    editor.current=editSession()
    edited.current=true
    setConflict('')
    const fresh=crypto.randomUUID()
    setId(fresh);remember('active-draft',fresh)
    setMix(current=>({...current,title:(current.title || 'Untitled').slice(0,92)+' (copy)'}))
    setSave('Saving draft…')
  }
  function goStudio(){setView('studio');requestAnimationFrame(()=>studio.current?.scrollIntoView({block:'start'}))}
  async function goLibrary(){
    setView('library');window.scrollTo({top:0})
    const stored = (await loadLibrary()).drafts
    setDrafts(stored)
  }
  if(legacy)return <Listen/>
  return <Shell tagline={mix.copy.brand_tagline} navigation={<nav className="navigation" aria-label="Main navigation">
    <button type="button" className={view==='studio'?'nav-active':''} onClick={goStudio}><AudioLines size={16}/>Studio</button>
    <button type="button" className={view==='library'?'nav-active':''} onClick={()=>void goLibrary()}><FolderOpen size={16}/>My mixtapes</button>
  </nav>}>
    <main id="main" tabIndex={-1}>
      {view==='library' ? <Library drafts={drafts} onOpen={openDraft} onChange={setDrafts} onNew={newMix}/> :
      <>
        <section className="hero content-width">
          <div className="hero-copy">
            <p className="eyebrow hero-label"><span/>THE DIGITAL MIXTAPE STUDIO</p>
            <h1>{mix.copy.hero_title || 'A love letter,'}<br/><em>{mix.copy.hero_accent || 'told through music.'}</em></h1>
            <p className="hero-description">{mix.copy.hero_description || 'Pick the songs. Write the note. Make a little piece of music for someone who matters.'}</p>
            {mix.copy.hero_eyebrow && <p className="field-hint">{mix.copy.hero_eyebrow}</p>}
            <div className="button-row hero-actions"><button className="button primary" onClick={goStudio}>Make a mixtape <ArrowDown size={17}/></button><button className="text-button" onClick={()=>setDialog('demo')}><Play size={16}/>Hear a sample</button></div>
          </div>
          <HeroArt/>
        </section>
        <section className="studio" ref={studio} id="studio">
          <div className="content-width studio-inner">
            <div className="studio-heading"><div><p className="eyebrow"><AudioLines size={16}/> MIXTAPE STUDIO</p><h2>Make it yours.</h2></div><div className="save-status"><span role="status">{save || 'Drafts save on this device'}</span>{save.startsWith('Draft could') && <button className="button compact" onClick={()=>downloadJson(mix,slug(mix.title)+'.json')}>Export draft</button>}</div></div>
            {conflict && <div className="notice draft-conflict" role="alert"><p>{conflict}</p>
              <div className="button-row"><button className="button compact" type="button" onClick={()=>void reloadDraft()}>Reload saved draft</button><button className="button primary compact" type="button" onClick={saveCopy}>Save a copy</button></div>
            </div>}
            <div className="studio-grid">
              <div className="workbench">
                <nav className="steps" aria-label="Creator steps">{steps.map(({name,icon:Icon},index)=><button key={name} type="button" aria-current={tab===index?'step':undefined} disabled={index>0 && !hasSongs} onClick={()=>goStep(index)}><Icon size={16}/><span>{name}</span></button>)}</nav>
                <div className="step-body">
                  {tab===0 && <><h3>{mix.copy.tracklist_heading || 'Choose your songs'}</h3><p className="step-description">{hasSongs ? 'Start with the songs you want them to hear.' : 'Add at least one song to continue.'}</p><Tracks tracks={mix.tracks} sides={mix.sides} status={trackStatus} lookup={(track,replace)=>void lookupTrack(track,replace)} onChange={tracks=>update({tracks})}/></>}
                  {tab===1 && <><h3>Make it personal</h3><p className="step-description">A few words can change how a song feels.</p><Details mix={mix} update={update} titleRequired={titleRequired && !mix.title.trim()} haptics={haptics} setHaptics={value=>{setHaptics(value);remember('haptics',value?'on':'off')}}/></>}
                  {tab===2 && <><h3>Choose a player</h3><p className="step-description">Pick how the mixtape will look and feel.</p><div className="formats">{skins.map(skin=>{
                    const Icon=formats[skin]
                    return <button type="button" key={skin} aria-pressed={mix.skin===skin} onClick={()=>update({skin})}><Icon size={23}/><span><b>{skinName[skin]}</b><small>{formatNotes[skin]}</small></span>{mix.skin===skin && <Check size={17}/>}</button>
                  })}</div></>}
                  {tab===3 && <><h3>Burn and share</h3><p className="step-description">Preview the gift, then make a link to send.</p><Sharing mix={mix} draftId={id} key={id+JSON.stringify(mix)}/></>}
                </div>
                {tab<3 && <div className="step-foot">{tab>0?<button className="text-button" onClick={()=>goStep(tab-1)}><ArrowLeft size={17}/>Back</button>:<span/>}<button className="button" disabled={!hasSongs} onClick={()=>goStep(tab+1)}>{tab===0?'Add details':tab===1?'Choose player':'Continue to sharing'} <ArrowRight size={17}/></button></div>}
              </div>
              <aside className="preview-card" aria-label="Live preview">
                <div className="preview-head"><h3>{mix.copy.preview_heading || 'Live preview'}</h3><span><i/> LIVE</span></div>
                <div className="preview-stage">
                  <div className={'preview-object object-'+mix.skin}><div className="preview-disc"/><Cover mix={mix}/></div>
                </div>
                <div className="preview-meta"><div><strong>{mix.title || 'Untitled mixtape'}</strong><small>{skinName[mix.skin]} · {mix.tracks.length} {mix.tracks.length===1?'track':'tracks'}</small></div><button className="button compact" disabled={!hasSongs} onClick={()=>setDialog('preview')}><Eye size={16}/>Preview</button></div>
              </aside>
            </div>
            {mix.copy.footer_text && <p>{mix.copy.footer_text}</p>}
          </div>
        </section>
      </>}
    </main>
    {dialog && <Dialog title={dialog==='demo'?'Sample mixtape':'Recipient preview'} onClose={()=>setDialog(null)} wide>
      {dialog==='preview' && <div className="preview-modes"><button className="button compact" aria-pressed={!mobile} onClick={()=>setMobile(false)}><Monitor size={16}/>Desktop</button><button className="button compact" aria-pressed={mobile} onClick={()=>setMobile(true)}><Smartphone size={16}/>Mobile</button></div>}
      <div className={mobile && dialog==='preview'?'mobile-preview':''}><Player mix={dialog==='demo'?demo:mix} haptics={haptics}/></div>
      {dialog==='demo' && <button className="button primary" onClick={()=>{setDialog(null);goStudio()}}>Make your own <ArrowUpRight size={16}/></button>}
    </Dialog>}
  </Shell>
}
