'use client'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Disc3, Moon, Sun } from 'lucide-react'
import { preference, remember } from '@/lib/storage'

export function Shell({children,navigation,tagline}: {children:ReactNode;navigation?:ReactNode;tagline?:string}) {
  const [theme,setTheme] = useState<'system'|'light'|'dark'>('system')
  useEffect(() => {
    const saved = preference('theme')
    if (saved === 'dark' || saved === 'light') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore the browser-only preference after hydration.
      setTheme(saved)
      document.documentElement.dataset.theme = saved
    }
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker.register('/sw.js').catch(()=>{})
    }
  },[])
  function changeTheme() {
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    const next = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    remember('theme',next)
    setTheme(next)
  }
  return <>
    <a className="skip-link" href="#main" onClick={event=>{
      const main=document.getElementById('main')
      if(!main)return
      event.preventDefault()
      main.focus()
    }}>Skip to content</a>
    <header className="site-head"><div className="site-head-inner">
      <Link className="wordmark" href="/" aria-label="mixtape.fm home"><Disc3 size={25} strokeWidth={2.25}/><span>mixtape<span>.</span>fm</span></Link>
      {tagline && <small className="tagline">{tagline}</small>}
      <div className="site-nav">{navigation}<button className="icon theme" type="button" aria-label="Toggle colour theme" title="Toggle colour theme" onClick={changeTheme}>{theme === 'dark' ? <Sun size={19}/> : <Moon size={19}/>}</button></div>
    </div></header>
    {children}
    <footer className="site-footer"><div><Link className="wordmark" href="/"><Disc3 size={20}/><span>mixtape<span>.</span>fm</span></Link><span>Made for sharing songs.</span></div></footer>
  </>
}
