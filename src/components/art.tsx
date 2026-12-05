import type { CSSProperties } from 'react'
import type { Mix } from '@/lib/model'

export function Cover({mix, className = ''}: {mix: Mix; className?: string}) {
  const style = {'--cover-color':mix.color} as CSSProperties
  return <div className={'cover art-'+mix.pattern+' '+className} style={style}>
    {mix.cover && (
      // eslint-disable-next-line @next/next/no-img-element -- Static export accepts user-controlled HTTPS or bounded inline artwork.
      <img src={mix.cover} alt="" referrerPolicy="no-referrer" loading="lazy" onError={event => {event.currentTarget.hidden = true}} key={mix.cover}/>
    )}
    <span className="cover-caption"><b>{mix.title || 'Your mixtape'}</b><small>{mix.sender ? 'From '+mix.sender : 'mixtape.fm'}</small></span>
  </div>
}

export function HeroArt() {
  return <div className="hero-art" aria-hidden="true">
    <span className="hero-star">✳</span>
    <div className="hero-record"><span>33⅓<br/>RPM</span></div>
    <div className="hero-sleeve">
      <div className="sleeve-top"><span>MX–001</span><span>STEREO</span></div>
      <div className="sleeve-title">Songs<br/><em>for you.</em></div>
      <div className="sleeve-lines"/>
      <div className="sleeve-bottom"><span>WITH LOVE, ALWAYS</span><span>↗</span></div>
    </div>
    <span className="hero-sticker">HAND<br/>MADE<br/>WITH ♡</span>
    <span className="hero-spark">✧</span>
  </div>
}
