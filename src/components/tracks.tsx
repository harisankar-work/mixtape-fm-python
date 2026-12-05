'use client'
import { useEffect, useRef, useState, type FormEvent, type CSSProperties } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, Copy, GripVertical, Music2, Pencil, Plus, Trash2 } from 'lucide-react'
import { MAX_TRACKS, moveTrack, type Track } from '@/lib/model'
import { cachedMetadata, parseVideo, thumbnail } from '@/lib/youtube'
import { clock } from '@/lib/playback'

type Status = 'checking'|'found'|'unavailable'|'manual'
function Row({track,index,total,sides,status,update,remove,duplicate,move,lookup}: {
  track:Track;index:number;total:number;sides:boolean;status?:Status;
  update:(track:Track)=>void;remove:()=>void;duplicate:()=>void;move:(to:number)=>void;lookup:(track:Track)=>void;
}) {
  const [editing,setEditing] = useState(false)
  const [input,setInput] = useState(track.video)
  const [invalid,setInvalid] = useState(false)
  /* eslint-disable react-hooks/refs -- dnd-kit exposes ref callbacks and render state in the same result. */
  const sortable = useSortable({id:track.key})
  const style:CSSProperties = {transform:CSS.Transform.toString(sortable.transform),transition:sortable.transition,zIndex:sortable.isDragging?1:undefined}
  return <li style={style} className={'track-row '+(sortable.isDragging?'dragging':'')}>
    <div className="track-main" ref={sortable.setNodeRef}>
      <button type="button" className="icon drag" aria-label={'Reorder '+track.title} ref={sortable.setActivatorNodeRef} {...sortable.attributes} {...sortable.listeners}><GripVertical size={18}/></button>
      {/* eslint-disable-next-line @next/next/no-img-element -- This provider URL is built from a validated YouTube ID. */}
      <img className="track-thumb" src={thumbnail(track.video)} alt="" loading="lazy" referrerPolicy="no-referrer"/>
      <div className="track-title"><b>{track.title}</b><small>{status === 'checking' ? 'Looking up title…' : status === 'unavailable' ? 'Unavailable via YouTube' : status === 'manual' ? 'Title can be edited' : 'Valid YouTube ID'}{sides?' · Side '+track.side:''}{track.duration?' · '+clock(track.duration):''}</small></div>
      <button type="button" className="icon" aria-label={'Edit '+track.title} onClick={()=>{setEditing(!editing);setInput(track.video)}} aria-expanded={editing}><Pencil size={16}/></button>
      <button type="button" className="icon danger" aria-label={'Remove '+track.title} onClick={remove}><Trash2 size={16}/></button>
    </div>
    {editing && <div className="track-edit fields">
      <label>Track title<input maxLength={120} value={track.title} onChange={e=>update({...track,title:e.target.value})} onBlur={()=>{if(!track.title.trim())update({...track,title:'Untitled track'})}}/></label>
      <label>YouTube link or ID<input value={input} aria-invalid={invalid} onChange={e=>{setInput(e.target.value);setInvalid(false)}} onBlur={()=>{
        const video = parseVideo(input)
        setInvalid(!video)
        if(video && video!==track.video){ const next={...track,video,duration:undefined};update(next);lookup(next) }
      }}/></label>
      {invalid && <p className="error" role="alert">Enter a valid YouTube link or video ID. The previous video is still saved.</p>}
      <label>Song note<textarea rows={2} value={track.note} maxLength={300} onChange={e=>update({...track,note:e.target.value})}/></label>
      {sides && <label>Side<select aria-label="Side" value={track.side} onChange={e=>update({...track,side:e.target.value as Track['side']})}><option value="A">Side A</option><option value="B">Side B</option></select></label>}
      <div className="button-row">
        <button type="button" className="button compact" disabled={index===0} onClick={()=>move(index-1)}><ArrowUp size={15}/>Move up</button>
        <button type="button" className="button compact" disabled={index===total-1} onClick={()=>move(index+1)}><ArrowDown size={15}/>Move down</button>
        <button type="button" className="button compact" disabled={total>=MAX_TRACKS} onClick={duplicate}><Copy size={15}/>Duplicate</button>
      </div>
    </div>}
  </li>
  /* eslint-enable react-hooks/refs */
}

export function Tracks({tracks,onChange,sides}: {tracks:Track[];onChange:(value:Track[])=>void;sides:boolean}) {
  const [input,setInput] = useState('')
  const [message,setMessage] = useState('')
  const [duplicates,setDuplicates] = useState<string[]>([])
  const [status,setStatus] = useState<Record<string,Status>>({})
  const current = useRef(tracks)
  const mounted = useRef<HTMLDivElement>(null)
  useEffect(()=>{current.current = tracks},[tracks])
  const apply = (next:Track[]) => { current.current = next; onChange(next) }
  const sensors = useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}))
  async function lookup(track:Track, replaceTitle = false) {
    setStatus(old=>({...old,[track.key]:'checking'}))
    const meta = await cachedMetadata(track.video)
    if (!mounted.current || !current.current.some(item=>item.key===track.key && item.video===track.video)) return
    setStatus(old=>({...old,[track.key]:meta.status}))
    if (meta.title && replaceTitle) {
      apply(current.current.map(item=>item.key===track.key && item.title===track.title ? {...item,title:meta.title ?? item.title} : item))
    }
  }
  function add(ids:string[]) {
    const room = MAX_TRACKS-current.current.length
    const added = ids.slice(0,room).map((video,i):Track=>({key:crypto.randomUUID(),video,title:'Track '+(current.current.length+i+1),note:'',side:'A'}))
    apply([...current.current,...added])
    added.forEach(track=>void lookup(track,true))
    return added.length
  }
  function submit(event:FormEvent) {
    event.preventDefault()
    const entries = input.trim().split(/[\s,]+/).filter(Boolean)
    if (!entries.length) {setMessage('Paste a YouTube link or video ID first.');return}
    const seen = new Set(tracks.map(track=>track.video))
    const fresh:string[] = [], repeated:string[] = [], invalid:string[] = []
    for(const entry of entries){
      const id = parseVideo(entry)
      if(!id)invalid.push(entry)
      else if(seen.has(id))repeated.push(id)
      else{seen.add(id);fresh.push(id)}
    }
    const added = fresh.length ? add(fresh) : 0
    setInput(invalid.join('\n'))
    setDuplicates(repeated)
    setMessage([added ? added+' '+(added===1?'song':'songs')+' added.':'',invalid.length?invalid.length+' invalid '+(invalid.length===1?'entry remains.':'entries remain.'):'',fresh.length>added?'Your mixtape can hold up to 20 songs.':'',repeated.length?repeated.length+' duplicate '+(repeated.length===1?'detected.':'entries detected.'):''].filter(Boolean).join(' '))
  }
  const titleOf = (key: string | number) => tracks.find(track => track.key === key)?.title ?? 'track'
  const positionOf = (key: string | number) => tracks.findIndex(track => track.key === key) + 1
  return <div ref={mounted}>
    <form className="track-add" onSubmit={submit}>
      <label htmlFor="youtube-input">YouTube links or video IDs</label>
      <div className="add-row"><textarea id="youtube-input" rows={1} maxLength={15000} placeholder="Paste YouTube links here" value={input} onChange={e=>setInput(e.target.value)} disabled={tracks.length>=MAX_TRACKS}/>
      <button className="button primary" disabled={tracks.length>=MAX_TRACKS}><Plus size={18}/>Add tracks</button></div>
      <p className="field-hint">Paste one link or several at once.</p>
    </form>
    <p className="track-feedback" role="status">{message}</p>
    {!!duplicates.length && tracks.length<MAX_TRACKS && <button className="button compact" type="button" onClick={()=>{const added=add(duplicates);setDuplicates([]);setMessage(added+' duplicate '+(added===1?'added.':'tracks added.')+(added<duplicates.length?' Track limit reached.':''))}}>Add duplicates anyway</button>}
    <div className="tracklist-label"><h3>Your tracklist</h3><span>{tracks.length} / {MAX_TRACKS} tracks</span></div>
    {!tracks.length ? <div className="empty"><Music2 size={22}/><div><strong>No tracks yet</strong><p>Start with a song that makes you think of them.</p></div></div> :
      <DndContext id="mixtape-track-reordering" sensors={sensors} collisionDetection={closestCenter} accessibility={{
        announcements:{
          onDragStart:({active})=>`Picked up ${titleOf(active.id)}.`,
          onDragOver:({active,over})=>over ? `${titleOf(active.id)} is over position ${positionOf(over.id)}.` : undefined,
          onDragEnd:({active,over})=>over ? `Dropped ${titleOf(active.id)} at position ${positionOf(over.id)}.` : 'Reordering cancelled.',
          onDragCancel:()=> 'Reordering cancelled.',
        },
      }} onDragEnd={({active,over})=>{
        if(over)apply(moveTrack(tracks,tracks.findIndex(t=>t.key===active.id),tracks.findIndex(t=>t.key===over.id)))
      }}>
        <SortableContext items={tracks.map(t=>t.key)} strategy={verticalListSortingStrategy}>
          <ol className="track-list">{tracks.map((track,index)=><Row key={track.key} track={track} index={index} total={tracks.length} sides={sides} status={status[track.key]}
            update={next=>apply(current.current.map(t=>t.key===track.key?next:t))}
            move={to=>apply(moveTrack(tracks,index,to))}
            remove={()=>apply(current.current.filter(t=>t.key!==track.key))}
            duplicate={()=>apply([...tracks.slice(0,index+1),{...track,key:crypto.randomUUID()},...tracks.slice(index+1)])}
            lookup={next=>void lookup(next)}/>)}</ol>
        </SortableContext>
      </DndContext>}
  </div>
}
