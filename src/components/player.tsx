'use client'
import { useRef, useState, type ReactNode } from 'react'
import { Disc3, FlipHorizontal, Music2, Pause, Play, SkipBack, SkipForward, Square, ChevronDown, ChevronUp, Mail, ArrowUpRight } from 'lucide-react'
import { type Mix, orderedTracks, skinName } from '@/lib/model'
import { youtubeLink } from '@/lib/youtube'
import { Cover } from './art'
import { usePlayback, type Playback } from './use-playback'

import { clock } from '@/lib/playback'
function Controls({mix,p,length,stop = false}: {mix: Mix; p: Playback; length:number; stop?:boolean}) {
  return <div className="transport">
    <button type="button" aria-label="Previous track" title={mix.copy.previous_button_label || 'Previous track'} onClick={p.previous} disabled={!p.index}><SkipBack size={18}/></button>
    <button type="button" className="transport-play" aria-label={p.playing ? 'Pause' : 'Play'} onClick={p.toggle} disabled={!length}>
      {p.playing ? <Pause size={20}/> : <Play size={20}/>}
      {(p.playing ? mix.copy.pause_button_label : mix.copy.play_button_label) && <span>{p.playing ? mix.copy.pause_button_label : mix.copy.play_button_label}</span>}
    </button>
    {stop && <button type="button" aria-label="Stop" onClick={p.stop} disabled={!p.requested}><Square size={16}/></button>}
    <button type="button" aria-label="Next track" title={mix.copy.next_button_label || 'Next track'} onClick={p.next} disabled={p.index >= length-1}><SkipForward size={18}/></button>
  </div>
}

function Device({mix,p,children}: {mix:Mix;p:Playback;children:ReactNode}) {
  const [open,setOpen] = useState(false)
  const [menu,setMenu] = useState(false)
  const [cursor,setCursor] = useState(0)
  const tracks = orderedTracks(mix)
  const track = tracks[p.index]
  const controls = <Controls mix={mix} p={p} length={tracks.length} stop={mix.skin === 'cassette' || mix.skin === 'webcore'}/>
  if (mix.skin === 'cd') return <div className="device cd">
    <div className={'jewel '+(open?'is-open':'')}>
      <div className="jewel-lid"><Cover mix={mix}/></div>
      <div className="jewel-tray"><div className={'disc '+(p.playing?'rotating':'')}><i/></div></div>
    </div>
    <button type="button" className="device-button" aria-expanded={open} onClick={() => setOpen(!open)}><Disc3 size={17}/>{open?'Close jewel case':'Open jewel case'}</button>
    {open && <div className="liner"><strong>Liner notes</strong><p>{mix.note || 'A mix of '+tracks.length+' songs.'}</p></div>}
    {controls}{children}
  </div>
  if (mix.skin === 'cassette') return <div className="device cassette">
    <div className="tape">
      <div className="tape-label"><b>{mix.title || 'Your mixtape'}</b><span>{track?.side === 'B' && mix.sides ? 'SIDE B' : mix.copy.side_label || 'SIDE A'}</span></div>
      <div className="tape-window"><i className={p.playing?'rotating':''}/><span/><i className={p.playing?'rotating':''}/></div>
      <div className="tape-bottom"><i/><i/></div>
    </div>
    <button className="device-button" type="button" disabled={!mix.sides || !tracks.some(t=>t.side !== track?.side)} onClick={() => p.select(tracks.findIndex(t=>t.side !== track?.side))}><FlipHorizontal size={16}/>Flip cassette</button>
    {controls}{children}
  </div>
  if (mix.skin === 'ipod') return <div className="device ipod">
    <div className="pocket-player">
      <div className="pocket-screen">
        <div><b>{menu?'Track menu':'Now playing'}</b><Music2 size={14}/></div>
        {menu ? <p aria-live="polite">{cursor+1}. {tracks[cursor]?.title || 'No songs yet'}</p> :
          <><p>{track?.title || 'Your mixtape'}</p><span>{clock(p.position)} / {clock(p.duration)}</span></>}
      </div>
      <div className="wheel">
        <button type="button" className="wheel-top" aria-expanded={menu} onClick={() => {setMenu(!menu);setCursor(p.index)}}>Menu</button>
        <button type="button" className="wheel-left" aria-label={menu?'Previous menu item':'Previous track'} onClick={() => menu?setCursor(Math.max(0,cursor-1)):p.previous()}>{menu?<ChevronUp size={20}/>:<SkipBack size={19}/>}</button>
        <button type="button" className="wheel-right" aria-label={menu?'Next menu item':'Next track'} onClick={() => menu?setCursor(Math.max(0,Math.min(tracks.length-1,cursor+1))):p.next()}>{menu?<ChevronDown size={20}/>:<SkipForward size={19}/>}</button>
        <button type="button" className="wheel-center" aria-label={menu?'Select menu track':'Play or pause'} disabled={!tracks.length} onClick={() => {if(menu){p.select(cursor,true);setMenu(false)}else p.toggle()}}>{menu?'OK':<Music2 size={22}/>}</button>
        <button type="button" className="wheel-bottom" aria-label={p.playing?'Pause':'Play'} disabled={!tracks.length} onClick={p.toggle}>{p.playing?<Pause size={18}/>:<Play size={18}/>}</button>
      </div>
    </div>{children}
  </div>
  if (mix.skin === 'scrapbook') return <div className="device scrapbook">
    <div className="memory"><Cover mix={mix}/><span>{mix.recipient ? 'For '+mix.recipient : 'For you, always'}</span></div>
    <p className="scrap-note">{track?.note || mix.note || 'A song to remember this by.'}</p>
    {controls}{children}
  </div>
  return <div className="device webcore">
    <div className="window-bar"><b>mixtape.exe</b><span aria-hidden="true">▣ ▫</span></div>
    <div className="crt"><b>{track?.title || 'Ready to play'}</b><div className={'equalizer '+(p.playing?'equalizer-on':'')} aria-hidden="true">{[25,60,35,72,52,87,64,30,52,70,37,55].map((h,i)=><i key={i} style={{height:h+'%',animationDelay:(i*-0.11)+'s'}}/>)}</div><small>Decorative visualiser</small></div>
    {controls}{children}
  </div>
}

export default function Player({mix,progressKey,haptics,reply}: {mix:Mix;progressKey?:string;haptics?:boolean;reply?:()=>void}) {
  const [unwrapped,setUnwrapped] = useState(!mix.wrap)
  const tracks = orderedTracks(mix)
  const container = useRef<HTMLDivElement>(null)
  const p = usePlayback(tracks,container,progressKey,haptics)
  const track = tracks[p.index]
  return <section className="gift">
    <header className="gift-header">
      {mix.copy.recipient_eyebrow && <p className="eyebrow">{mix.copy.recipient_eyebrow}</p>}
      <p className="eyebrow">{skinName[mix.skin]} · {tracks.length} {tracks.length===1?'track':'tracks'}</p>
      <h1>{mix.copy.recipient_title || mix.title || 'Your mixtape'}{mix.copy.recipient_accent && <em> {mix.copy.recipient_accent}</em>}</h1>
      {mix.copy.recipient_title && <p className="subtitle">{mix.title}</p>}
      {(mix.sender || mix.recipient) && <p>{mix.sender && 'From '+mix.sender}{mix.sender && mix.recipient && ' · '}{mix.recipient && 'For '+mix.recipient}</p>}
      {mix.copy.recipient_description && <p>{mix.copy.recipient_description}</p>}
    </header>
    {!unwrapped ? <div className="wrapped"><Mail size={46}/><button className="button primary" type="button" onClick={() => setUnwrapped(true)}>Open your gift</button></div> :
      <>
        {mix.note && <div className="dedication"><h2>{mix.copy.dedication_heading || 'The dedication'}</h2><p>{mix.note}</p></div>}
        {mix.copy.player_kicker && <p className="eyebrow">{mix.copy.player_kicker}</p>}
        <Device mix={mix} p={p}>
          {track && <div className="player-readout">
            <p className="eyebrow">{mix.copy.now_playing_label || 'Now playing'} · {p.index+1}/{tracks.length}</p>
            <strong>{track.title}</strong>
            <label className="seek"><span>{clock(p.position)}</span><input type="range" aria-label="Playback position" min={0} max={p.duration || track.duration || 1} value={Math.min(p.position,p.duration || track.duration || 1)} disabled={!p.duration} onChange={e=>p.seek(Number(e.target.value))}/><span>{p.duration || track.duration ? clock(p.duration || track.duration || 0) : '—'}</span></label>
          </div>}
        </Device>
        {p.requested && <div className="video-frame" ref={container}/>}
        {mix.copy.player_hint && <p>{mix.copy.player_hint}</p>}
        <p className="player-provider">{mix.copy.playback_note || 'Playback provided by YouTube.'}{track && <> <a href={youtubeLink(track.video)} target="_blank" rel="noreferrer">Open on YouTube <ArrowUpRight size={13}/></a></>}</p>
        {p.loading && <p role="status">Loading YouTube…</p>}
        {p.error && <div className="notice error" role="alert">{p.error} <button className="button compact" onClick={p.retry}>Retry</button>{p.index<tracks.length-1 && <button className="button compact" onClick={p.next}>Skip track</button>}</div>}
        {track?.note && <div className="song-note"><h2>A note for this song</h2><p>{track.note}</p></div>}
        {p.ended && <div className="dedication" role="status"><h2>That’s the last song.</h2><p>Keep the link for another listen, or send a few songs back.</p><button className="button" onClick={p.toggle}>Play it again</button></div>}
        <div className="recipient-tracks"><h2>{mix.copy.tracklist_heading || 'Tracklist'}</h2>
          {tracks.map((song,i)=><div key={song.key}>
            {mix.sides && (i===0 || tracks[i-1].side !== song.side) && <h3>Side {song.side}</h3>}
            <button type="button" aria-current={i===p.index?'true':undefined} onClick={()=>p.select(i,true)}><span>{String(i+1).padStart(2,'0')}</span><b>{song.title}</b><Play size={15}/></button>
          </div>)}
        </div>
      </>}
    {reply && <button type="button" className="button primary" onClick={reply}>{mix.copy.make_own_label || 'Make a reply mixtape'} <ArrowUpRight size={16}/></button>}
    {mix.copy.footer_text && <p>{mix.copy.footer_text}</p>}
  </section>
}
