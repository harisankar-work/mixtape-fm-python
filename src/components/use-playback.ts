'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Track } from '@/lib/model'
import { nextIndex, playbackError, youtubeApi } from '@/lib/playback'
import { preference, remember } from '@/lib/storage'

export function usePlayback(tracks: Track[], container: RefObject<HTMLDivElement | null>, progressKey?: string, haptics = true) {
  const [index,setIndex] = useState(0)
  const [requested,setRequested] = useState(false)
  const [playing,setPlaying] = useState(false)
  const [loading,setLoading] = useState(false)
  const [position,setPosition] = useState(0)
  const [duration,setDuration] = useState(0)
  const [error,setError] = useState('')
  const [ended,setEnded] = useState(false)
  const player = useRef<YT.Player | null>(null)
  const active = useRef({index:0, tracks})
  const pending = useRef<{index:number; time:number; play:boolean}>({index:0,time:0,play:false})
  const ready = useRef(false)
  const [attempt,setAttempt] = useState(0)
  useEffect(() => { active.current.tracks = tracks },[tracks])
  useEffect(() => {
    if (!progressKey) return
    try {
      const saved = JSON.parse(preference('progress.'+progressKey) ?? 'null')
      if (saved && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < active.current.tracks.length &&
        Number.isFinite(saved.time) && saved.time >= 0 && saved.time <= 86400) {
        active.current.index = saved.index
        pending.current = {index:saved.index,time:saved.time,play:false}
        // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore browser-only listening progress.
        setIndex(saved.index)
        setPosition(saved.time)
      }
    } catch {}
  },[progressKey])

  const select = useCallback((target: number, play: boolean, time = 0) => {
    const track = active.current.tracks[target]
    if (!track) return
    active.current.index = target
    pending.current = {index:target,time,play}
    setIndex(target); setPosition(time); setDuration(track.duration ?? 0); setPlaying(false); setError(''); setEnded(false)
    if (progressKey) remember('progress.'+progressKey,JSON.stringify({index:target,time}))
    const instance = player.current
    if (ready.current && instance) {
      setLoading(play)
      const options = {videoId:track.video,startSeconds:time}
      try { if (play) instance.loadVideoById(options); else instance.cueVideoById(options) }
      catch { setLoading(false); setError('The player lost its connection. Try again.') }
    } else if (play) {
      setRequested(true); setLoading(true)
    }
  },[progressKey])

  useEffect(() => {
    if (!requested || !container.current) return
    let mounted = true
    const host = document.createElement('div')
    const surface = container.current
    surface.replaceChildren(host)
    let timeout: ReturnType<typeof setTimeout> | undefined
    const current = () => mounted
    const fail = (message: string) => {
      if (!current()) return
      if (timeout) clearTimeout(timeout)
      setLoading(false); setPlaying(false); setError(message)
    }
    youtubeApi().then(api => {
      if (!current()) return
      const initial = active.current.tracks[pending.current.index]
      if (!initial) return
      timeout = setTimeout(() => fail('The video player did not respond. Retry or open YouTube.'),12000)
      player.current = new api.Player(host,{
        width:'100%', height:'100%', videoId:initial.video,
        playerVars:{origin:location.origin, playsinline:1, rel:0},
        events:{
          onReady: event => {
            if (!current()) return
            if (timeout) clearTimeout(timeout)
            ready.current = true
            const intent = pending.current
            const track = active.current.tracks[intent.index]
            if (!track) return
            const options = {videoId:track.video,startSeconds:intent.time}
            if (intent.play) event.target.loadVideoById(options)
            else event.target.cueVideoById(options)
            setLoading(false)
          },
          onAutoplayBlocked: () => { if (current()) {setLoading(false);setPlaying(false)} },
          onStateChange: event => {
            if (!current() || !ready.current) return
            const state = event.data
            setPlaying(state === api.PlayerState.PLAYING)
            setLoading(state === api.PlayerState.BUFFERING)
            if (state === api.PlayerState.PLAYING) setError('')
            if (state !== api.PlayerState.ENDED) return
            const next = nextIndex(active.current.index,active.current.tracks.length)
            if (next !== null) select(next,true)
            else {
              setEnded(true)
              if (progressKey) remember('progress.'+progressKey,JSON.stringify({index:0,time:0}))
            }
          },
          onError: event => fail(playbackError(event.data)),
        },
      })
    }).catch((cause: unknown) => fail(cause instanceof Error ? cause.message : 'YouTube could not be loaded.'))
    const interval = setInterval(() => {
      if (!ready.current || !player.current?.getCurrentTime) return
      const state = player.current.getPlayerState()
      const total = player.current.getDuration()
      const time = player.current.getCurrentTime()
      if (Number.isFinite(total) && total > 0) setDuration(Math.round(total))
      if (Number.isFinite(time)) {
        setPosition(Math.floor(time))
        if (progressKey && state === 1) remember('progress.'+progressKey,JSON.stringify({index:active.current.index,time:Math.floor(time)}))
      }
    },850)
    return () => {
      mounted = false
      if (timeout) clearTimeout(timeout)
      clearInterval(interval)
      ready.current = false
      player.current?.destroy()
      player.current = null
      surface.replaceChildren()
    }
  },[attempt,container,progressKey,requested,select])

  const pulse = () => { if (haptics) navigator.vibrate?.(12) }
  const toggle = () => {
    pulse()
    if (ended) {select(0,true);return}
    if (error) {retry();return}
    if (!ready.current || !player.current) {select(index,true,position);return}
    if (playing) player.current.pauseVideo()
    else player.current.playVideo()
  }
  function retry() {
    setError(''); setLoading(true)
    pending.current = {index,time:position,play:true}
    setRequested(true)
    setAttempt(value => value+1)
  }
  function seek(time: number) {
    if (!Number.isFinite(time)) return
    setPosition(time)
    pending.current.time = time
    if (ready.current) player.current?.seekTo(time,true)
  }
  function stop() {
    pulse()
    pending.current.play = false
    player.current?.stopVideo()
    seek(0)
    setPlaying(false); setLoading(false)
    if (progressKey) remember('progress.'+progressKey,JSON.stringify({index,time:0}))
  }
  return {index,requested,playing,loading,position,duration,error,ended,toggle,retry,seek,stop,
    select:(i: number, play = false) => {pulse(); select(i,play || playing || loading)},
    previous:() => {pulse();select(Math.max(0,index-1),playing || loading)},
    next:() => {pulse(); const next = nextIndex(index,tracks.length); if (next !== null) select(next,playing || loading || Boolean(error))},
  }
}
export type Playback = ReturnType<typeof usePlayback>
