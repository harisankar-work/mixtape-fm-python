import { get, update } from 'idb-keyval'
import { z } from 'zod'
import { mixSchema, type Mix } from './model'

export const draftSchema = z.strictObject({
  id:z.string().min(1).max(64), mix:mixSchema, updated:z.number().int().nonnegative(),
  revision:z.string().uuid().optional(),
})
const librarySchema = z.strictObject({ v:z.literal(1), drafts:z.array(draftSchema).max(150) })
export type Draft = z.infer<typeof draftSchema>
const storeKey = 'mixtape.library.v1'
const fallbackKey = storeKey + '.fallback'
export const draftRevision = (draft: Draft) => draft.revision ?? String(draft.updated)
export class DraftConflict extends Error {
  constructor() { super('This draft changed in another tab or was deleted.') }
}

export function recoverLibrary(raw: unknown) {
  if (raw === undefined || raw === null) return {drafts:[] as Draft[], recovered:false}
  const parsed = librarySchema.safeParse(raw)
  if (parsed.success) return {drafts:uniqueDrafts(parsed.data.drafts), recovered:false}
  const items = (raw as {drafts?: unknown}).drafts
  const drafts = Array.isArray(items) ? items.slice(0,150).flatMap(entry => {
    const draft = draftSchema.safeParse(entry)
    return draft.success ? [draft.data] : []
  }) : []
  return {drafts:uniqueDrafts(drafts), recovered:true}
}
function uniqueDrafts(drafts: Draft[]) {
  return [...new Map(drafts.map(draft => [draft.id,draft])).values()]
}
function fallbackLibrary() {
  try { return recoverLibrary(JSON.parse(localStorage.getItem(fallbackKey) ?? 'null')) }
  catch { return {drafts:[] as Draft[], recovered:true} }
}
function mergeDrafts(primary: Draft[], fallback: Draft[]) {
  const drafts = new Map(primary.map(draft => [draft.id,draft]))
  for (const draft of fallback) if (draft.updated >= (drafts.get(draft.id)?.updated ?? 0)) drafts.set(draft.id,draft)
  return [...drafts.values()]
}
export async function loadLibrary() {
  const fallback = fallbackLibrary()
  try {
    const primary = recoverLibrary(await get(storeKey))
    return {drafts:mergeDrafts(primary.drafts,fallback.drafts), recovered:primary.recovered || fallback.recovered}
  } catch { return fallback }
}
async function changeLibrary(change: (drafts: Draft[]) => Draft[]) {
  const fallback = fallbackLibrary()
  try {
    await update(storeKey, raw => librarySchema.parse({v:1,drafts:change(mergeDrafts(recoverLibrary(raw).drafts,fallback.drafts))}))
    try { localStorage.removeItem(fallbackKey) } catch {}
  } catch(cause) {
    if(cause instanceof DraftConflict)throw cause
    const current = await loadLibrary()
    localStorage.setItem(fallbackKey, JSON.stringify(librarySchema.parse({v:1,drafts:change(current.drafts)})))
  }
}
function checkRevision(current: Draft | undefined, expected: string | undefined) {
  if ((current && draftRevision(current)) !== expected) throw new DraftConflict()
}
export async function saveDraft(draft: Draft, expected?: string) {
  const next = {...draft,revision:crypto.randomUUID()}
  await changeLibrary(drafts => {
    checkRevision(drafts.find(item=>item.id===draft.id),expected)
    return [next, ...drafts.filter(item => item.id !== draft.id)]
  })
  return next
}
export async function deleteDraft(id: string, expected: string) {
  const remove = (drafts:Draft[]) => {
    checkRevision(drafts.find(item=>item.id===id),expected)
    return drafts.filter(item=>item.id!==id)
  }
  const fallback = fallbackLibrary()
  try {
    await update(storeKey, raw => ({v:1,drafts:remove(mergeDrafts(recoverLibrary(raw).drafts,fallback.drafts))}))
    try { localStorage.removeItem(fallbackKey) } catch {}
  } catch(cause) {
    if(cause instanceof DraftConflict)throw cause
    let primary: unknown
    try { primary = await get(storeKey) } catch {}
    if (recoverLibrary(primary).drafts.some(item => item.id === id)) throw new Error('Could not delete this mixtape.')
    localStorage.setItem(fallbackKey,JSON.stringify({v:1,drafts:remove(fallbackLibrary().drafts)}))
  }
  try { localStorage.removeItem('mixtape.last-gift.'+id) } catch {}
}
export async function restoreLibrary(drafts: Draft[]) {
  await changeLibrary(current => mergeDrafts(current,drafts))
}
export const libraryExport = (drafts: Draft[]) => ({v:1,drafts:drafts.map(({id,mix,updated})=>({id,mix,updated}))})
export function parseImport(raw: unknown): {mix?: Mix; drafts?: Draft[]} {
  const individual = mixSchema.safeParse(raw)
  if (individual.success) return {mix:individual.data}
  const library = librarySchema.safeParse(raw)
  if (library.success) return {drafts:uniqueDrafts(library.data.drafts)}
  throw new Error('Choose a valid mixtape or library export.')
}
export const newDraft = (mix: Mix): Draft => ({id:crypto.randomUUID(),mix,updated:Date.now()})
export function preference(name: string) {
  try { return localStorage.getItem('mixtape.'+name) } catch { return null }
}
export function remember(name: string,value: string) {
  try { localStorage.setItem('mixtape.'+name,value) } catch {}
}
