/* Cache only same-origin application files. Never process third-party media. */
const CACHE = 'mixtape-shell-v1'
const SHELL = ['/', '/listen/']
const PUBLIC_ASSETS = ['/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png','/grain.svg']
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    await cache.addAll([...SHELL,...PUBLIC_ASSETS])
    const core = new Set()
    for (const path of SHELL) {
      const html=await (await cache.match(path)).text()
      for(const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g))core.add(match[1])
    }
    await cache.addAll([...core])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('mixtape-shell-') && key!==CACHE)await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if(event.request.method!=='GET' || url.origin!==self.location.origin) return
  if (event.request.mode==='navigate' && SHELL.includes(url.pathname)) {
    event.respondWith(fetch(event.request).catch(async()=>{
      const cache=await caches.open(CACHE)
      return (await cache.match(url.pathname)) || Response.error()
    }))
  } else if (url.pathname.startsWith('/_next/static/') || PUBLIC_ASSETS.includes(url.pathname)) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE)
      const cached=await cache.match(event.request)
      if(cached)return cached
      const response=await fetch(event.request)
      if(response.ok)await cache.put(event.request,response.clone())
      return response
    })())
  }
})
