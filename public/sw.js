/* Cache only same-origin application files. Never process third-party media. */
const CACHE = 'mixtape-shell-v1'
const STATIC = []
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    await cache.addAll(['/','/listen/','/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png','/grain.svg',...STATIC])
    for (const path of ['/','/listen/']) {
      const html=await (await cache.match(path)).text()
      const assets=[...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map(match=>match[1])
      await cache.addAll([...new Set(assets)])
    }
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
  if (event.request.mode==='navigate') {
    event.respondWith(fetch(event.request).catch(async()=>{
      const cache=await caches.open(CACHE)
      return (await cache.match(url.pathname==='/listen/'?'/listen/':'/')) || Response.error()
    }))
  } else if (url.pathname.startsWith('/_next/static/') || ['/grain.svg','/icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest'].includes(url.pathname)) {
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
