'use client'
import { useRef, useState } from 'react'
import { Copy, Download, FolderOpen, Pencil, Trash2, Upload, Plus } from 'lucide-react'
import { deleteDraft, DraftConflict, draftRevision, libraryExport, loadLibrary, newDraft, parseImport, restoreLibrary, saveDraft, type Draft } from '@/lib/storage'
import { downloadJson, slug } from '@/lib/artwork'
import { Cover } from './art'

export function Library({drafts,onOpen,onChange,onNew}: {drafts:Draft[];onOpen:(draft:Draft)=>void;onChange:(drafts:Draft[])=>void;onNew:()=>void}) {
  const [notice,setNotice] = useState('')
  const [confirm,setConfirm] = useState('')
  const [rename,setRename] = useState('')
  const file = useRef<HTMLInputElement>(null)
  async function refresh(message:string) {
    onChange((await loadLibrary()).drafts)
    setNotice(message)
  }
  async function action(callback:()=>Promise<unknown>,message:string) {
    try { await callback(); await refresh(message) }
    catch(cause) {
      if(cause instanceof DraftConflict)await refresh('This draft changed in another tab. Review the latest version.')
      else setNotice('Local storage could not save this change. Export a backup before clearing space.')
    }
  }
  async function importFile(selected:File) {
    try {
      if(selected.size > 16_000_000) throw new Error('Choose an export smaller than 16 MB.')
      const parsed = parseImport(JSON.parse(await selected.text()))
      if(parsed.mix)await saveDraft(newDraft(parsed.mix))
      if(parsed.drafts)await restoreLibrary(parsed.drafts)
      await refresh(parsed.mix?'Mixtape imported.':'Library restored. Newer copies were kept.')
    } catch(cause) {setNotice(cause instanceof SyntaxError?'This file is not valid JSON.':cause instanceof Error?cause.message:'Import failed.')}
  }
  return <section className="library content-width" id="library">
    <div className="library-head"><div><h1>My mixtapes</h1><p>Drafts are saved in this browser. Export a backup to move them to another device.</p></div><button className="button primary" onClick={onNew}><Plus size={18}/>New mixtape</button></div>
    <div className="button-row">
      <input hidden ref={file} type="file" accept="application/json,.json" aria-label="Import mixtape JSON" onChange={e=>{const selected=e.target.files?.[0];e.target.value='';if(selected)void importFile(selected)}}/>
      <button className="button" onClick={()=>file.current?.click()}><Upload size={17}/>Import JSON</button>
      <button className="button" disabled={!drafts.length} onClick={()=>downloadJson(libraryExport(drafts),'mixtape-library.json')}><Download size={17}/>Export library</button>
    </div>
    <p role="status">{notice}</p>
    {!drafts.length ? <div className="empty library-empty"><FolderOpen size={24}/><div><strong>No mixtapes yet</strong><p>Start a mix in the studio, or import one you saved earlier.</p></div></div> :
      <ul className="library-grid">{[...drafts].sort((a,b)=>b.updated-a.updated).map(draft=><li key={draft.id} className="library-item">
        <button type="button" className="library-cover" aria-label={'Open '+(draft.mix.title || 'untitled mixtape')} onClick={()=>onOpen(draft)}><Cover mix={draft.mix}/></button>
        {rename === draft.id ? <form onSubmit={event=>{
          event.preventDefault()
          const title=String(new FormData(event.currentTarget).get('title')).trim()
          if(title)void action(()=>saveDraft({...draft,updated:Date.now(),mix:{...draft.mix,title}},draftRevision(draft)),'Mixtape renamed.').then(()=>setRename(''))
        }}><label>Mixtape title<input name="title" required maxLength={100} defaultValue={draft.mix.title}/></label><button className="button compact">Save name</button></form> :
          <><h2>{draft.mix.title || 'Untitled mixtape'}</h2><p className="field-hint">{draft.mix.tracks.length} tracks · {new Date(draft.updated).toLocaleDateString()}</p></>}
        <div className="button-row">
          <button type="button" className="icon" aria-label="Rename mixtape" onClick={()=>setRename(draft.id)}><Pencil size={17}/></button>
          <button type="button" className="icon" aria-label="Duplicate mixtape" onClick={()=>void action(()=>saveDraft(newDraft({...draft.mix,title:(draft.mix.title||'Untitled').slice(0,92)+' (copy)'})),'Mixtape duplicated.')}><Copy size={17}/></button>
          <button type="button" className="icon" aria-label="Export mixtape" onClick={()=>downloadJson(draft.mix,slug(draft.mix.title)+'.json')}><Download size={17}/></button>
          <button type="button" className="icon danger" aria-label="Delete mixtape" onClick={()=>setConfirm(draft.id)}><Trash2 size={17}/></button>
        </div>
        {confirm===draft.id && <div className="notice"><p>Delete this draft from this browser?</p><div className="button-row"><button className="button compact danger" onClick={()=>void action(()=>deleteDraft(draft.id,draftRevision(draft)),'Mixtape deleted.').then(()=>setConfirm(''))}>Delete draft</button><button className="button compact" onClick={()=>setConfirm('')}>Cancel</button></div></div>}
      </li>)}</ul>}
  </section>
}
