import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { deflateSync } from 'node:zlib'

const videos=['dQw4w9WgXcQ','djV11Xbc914','jNQXAC9IVRw']
async function start(page:Page) {
  await page.route('https://www.youtube.com/oembed?**',route=>route.fulfill({status:429,body:'Quota reached',headers:{'access-control-allow-origin':'*'}}))
  await page.route('https://i.ytimg.com/**',route=>route.abort())
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Choose your songs'})).toBeVisible()
}
async function tracks(page:Page, ids=videos.slice(0,2)) {
  await page.getByLabel('YouTube links or video IDs').fill(ids.join('\n'))
  await page.getByRole('button',{name:'Add tracks',exact:true}).click()
  await expect(page.getByText('Track 1',{exact:true})).toBeVisible()
}
async function details(page:Page,title='For your rainy days') {
  await page.getByRole('button',{name:'Details',exact:true}).click()
  await page.getByLabel('Mixtape title',{exact:true}).fill(title)
  await page.getByLabel('From',{exact:true}).fill('Hari')
  await page.getByLabel('For',{exact:true}).fill('Sam')
  await page.getByLabel('Dedication',{exact:true}).fill('For the quiet afternoons 🌧️')
  await expect(page.getByText('Saved on this device',{exact:true})).toBeVisible()
}
async function link(page:Page,password?:string) {
  await page.getByRole('button',{name:'Share',exact:true}).click()
  if(password){
    await page.getByLabel('Password protect this gift').check()
    await page.getByLabel('Password',{exact:true}).fill(password)
  }
  await page.getByRole('button',{name:'Burn mixtape',exact:true}).click()
  await expect(page.getByLabel('Gift link')).toBeVisible()
  const generated = new URL(await page.getByLabel('Gift link').inputValue())
  expect(generated.origin).toBe('https://mixtape-fm.vercel.app')
  // Serve the same recipient route from the build under test.
  return new URL(generated.pathname+generated.hash,page.url()).href
}

test('requires a song before advancing and locks steps again when the last song is removed',async({page})=>{
  await start(page)
  const next=page.getByRole('button',{name:'Add details',exact:true})
  const locked=['Details','Player','Share','Preview'].map(name=>page.getByRole('button',{name,exact:true}))
  await expect(page.getByText('Add at least one song to continue.')).toBeVisible()
  await page.getByLabel('YouTube links or video IDs').fill('https://example.com/invalid')
  await page.getByRole('button',{name:'Add tracks',exact:true}).click()
  await expect(next).toBeDisabled()
  for(const button of locked)await expect(button).toBeDisabled()
  await tracks(page,[videos[0]])
  await expect(next).toBeEnabled()
  for(const button of locked)await expect(button).toBeEnabled()
  await page.getByRole('button',{name:'Remove Track 1'}).click()
  await expect(next).toBeDisabled()
  for(const button of locked)await expect(button).toBeDisabled()
})

test('creates, edits, reorders, removes and previews songs with metadata quota fallback',async({page})=>{
  await start(page)
  await tracks(page,videos)
  await expect(page.getByText('Title can be edited').first()).toBeVisible()
  await page.getByRole('button',{name:'Edit Track 1'}).click()
  await page.getByLabel('Track title').fill('Opening song')
  await page.getByLabel('Song note').fill('Remember this one?')
  await page.getByRole('button',{name:'Move down'}).click()
  await expect(page.locator('.track-title b')).toHaveText(['Track 2','Opening song','Track 3'])
  await page.getByRole('button',{name:'Remove Track 3'}).click()
  const grip=page.getByRole('button',{name:'Reorder Opening song'})
  await grip.focus()
  await page.keyboard.press('Space')
  await expect(page.getByText(/picked up Opening song|Opening song is over position 2/i)).toBeAttached()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Opening song is over position 1.')).toBeAttached()
  await page.keyboard.press('Space')
  await expect(page.locator('.track-title b')).toHaveText(['Opening song','Track 2'])
  await details(page)
  await page.getByRole('button',{name:'Preview',exact:true}).click()
  await page.getByRole('button',{name:'Mobile',exact:true}).click()
  await expect(page.getByRole('dialog').getByRole('heading',{name:'For your rainy days'})).toBeVisible()
  await expect(page.getByText('Remember this one?')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})

test('reopens a wrapped gift in a fresh context and starts a reply',async({page,browser})=>{
  await start(page);await tracks(page);await details(page)
  await page.getByLabel('Wrap it as a gift').check()
  const url=await link(page)
  expect(new URL(url).search).toBe('')
  expect(new URL(url).hash).toMatch(/^#mix=z1\./)
  const context=await browser.newContext()
  const recipient=await context.newPage()
  await recipient.goto(url)
  await expect(recipient.getByText('From Hari · For Sam')).toBeVisible()
  await recipient.getByRole('link',{name:'Skip to content'}).focus()
  await recipient.keyboard.press('Enter')
  await expect(recipient.locator('main')).toBeFocused()
  await expect(recipient).toHaveURL(url)
  await expect(recipient.getByText('For the quiet afternoons 🌧️')).not.toBeVisible()
  await recipient.getByRole('button',{name:'Open your gift'}).click()
  await expect(recipient.getByText('For the quiet afternoons 🌧️')).toBeVisible()
  await expect(recipient.locator('iframe')).toHaveCount(0)
  await recipient.evaluate(()=>{location.hash='mix=z1.broken'})
  await expect(recipient.locator('main [role=alert]')).toContainText('damaged')
  await recipient.goto(url)
  await expect(recipient.getByRole('heading',{name:'For your rainy days'})).toBeVisible()
  await recipient.getByRole('button',{name:'Make a reply mixtape'}).click()
  await expect(recipient.getByRole('heading',{name:'Choose your songs'})).toBeVisible()
  await recipient.route('https://www.youtube.com/oembed?**',route=>route.abort())
  await tracks(recipient,[videos[2]])
  await recipient.getByRole('button',{name:'Details',exact:true}).click()
  await expect(recipient.getByLabel('For',{exact:true})).toHaveValue('Hari')
  await expect(recipient.getByLabel('From',{exact:true})).toHaveValue('Sam')
  await context.close()
})

test('encrypts links, rejects the wrong password and unlocks with the right one',async({page,browser})=>{
  await start(page);await tracks(page);await details(page,'Private gift')
  const url=await link(page,'correct horse battery')
  expect(url).toContain('#mix=e1.')
  expect(url).not.toContain('correct')
  const context=await browser.newContext()
  const recipient=await context.newPage()
  await recipient.goto(url)
  await recipient.getByLabel('Gift password').fill('wrong passphrase')
  await recipient.getByRole('button',{name:'Unlock mixtape'}).click()
  await expect(recipient.locator('main [role=alert]')).toContainText('That password did not open')
  await recipient.getByLabel('Gift password').fill('correct horse battery')
  await recipient.getByRole('button',{name:'Unlock mixtape'}).click()
  await expect(recipient.getByRole('heading',{name:'Private gift'})).toBeVisible()
  await recipient.getByRole('link',{name:'Skip to content'}).focus()
  await recipient.keyboard.press('Enter')
  await expect(recipient.locator('main')).toBeFocused()
  await expect(recipient).toHaveURL(url)
  await context.close()
})

test('legacy Python payload and corrupt gift behavior',async({page})=>{
  const old=deflateSync(JSON.stringify({title:'Old school 🎶',skin:'Webcore',tracks:[{title:'Birthday song',url:videos[0]}]})).toString('base64url')
  await page.goto('/?mix='+old)
  await expect(page.getByRole('heading',{name:'Old school 🎶'})).toBeVisible()
  await expect(page.getByText('mixtape.exe')).toBeVisible()
  await page.goto('/listen/#mix=z1.broken')
  await expect(page.locator('main [role=alert], dialog [role=alert]')).toContainText(/damaged|malformed/)
})

test('draft persistence, rename, export, restore and delete',async({page})=>{
  await start(page);await tracks(page);await details(page,'Save me')
  await page.reload()
  await expect(page.getByRole('heading',{name:'Choose your songs'})).toBeVisible()
  await page.getByRole('button',{name:'My mixtapes'}).click()
  await expect(page.getByRole('heading',{name:'Save me'})).toBeVisible()
  await page.getByRole('button',{name:'Rename mixtape'}).click()
  await page.getByLabel('Mixtape title',{exact:true}).fill('Renamed mix')
  await page.getByRole('button',{name:'Save name'}).click()
  await expect(page.getByRole('heading',{name:'Renamed mix'})).toBeVisible()
  const downloadPromise=page.waitForEvent('download')
  await page.getByRole('button',{name:'Export library'}).click()
  const downloaded=await downloadPromise
  const path=await downloaded.path()
  expect(path).toBeTruthy()
  await page.getByRole('button',{name:'Delete mixtape'}).click()
  await page.getByRole('button',{name:'Delete draft'}).click()
  await expect(page.getByText('No mixtapes yet')).toBeVisible()
  await page.getByLabel('Import mixtape JSON').setInputFiles([{name:'library.json',mimeType:'application/json',buffer:await (await import('node:fs/promises')).readFile(path!)}])
  await expect(page.getByRole('heading',{name:'Renamed mix'})).toBeVisible()
  await page.getByRole('button',{name:'Open Renamed mix'}).click()
  await expect(page.getByText('Track 1',{exact:true})).toBeVisible()
})

for (const [skin,selector] of [['CD player','.jewel'],['Cassette tape','.tape'],['iPod Classic','.wheel'],['Scrapbook','.memory'],['Webcore','.crt']]) {
  test('renders and operates the '+skin+' preview',async({page})=>{
    await start(page);await tracks(page);await details(page)
    if(skin==='Cassette tape') {
      await page.getByLabel('Group songs into Side A and Side B').check()
      await page.getByRole('button',{name:'Tracks',exact:true}).click()
      await page.getByRole('button',{name:'Edit Track 2'}).click()
      await page.getByLabel('Side',{exact:true}).selectOption('B')
    }
    await page.getByRole('button',{name:'Player',exact:true}).click()
    await page.getByRole('button',{name:new RegExp('^'+skin)}).click()
    await page.getByRole('button',{name:'Preview',exact:true}).click()
    await expect(page.getByRole('dialog').locator(selector)).toBeVisible()
    expect((await new AxeBuilder({page}).include('dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([])
    if(skin==='CD player') {await page.getByRole('button',{name:'Open jewel case'}).click();await expect(page.getByText('Liner notes',{exact:true})).toBeVisible()}
    if(skin==='Cassette tape') {await page.getByRole('button',{name:'Flip cassette'}).click();await expect(page.locator('.tape-label span')).toHaveText('SIDE B')}
    if(skin==='iPod Classic') {await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Next menu item'}).click();await expect(page.locator('.pocket-screen')).toContainText('2. Track 2')}
  })
}

test('keyboard navigation, mobile layout, both themes and no axe violations',async({page})=>{
  await page.setViewportSize({width:360,height:800})
  await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'})
  await start(page)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused()
  for(const colorScheme of ['light','dark'] as const) {
    await page.emulateMedia({colorScheme})
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([])
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360)
  }
  await page.getByRole('button',{name:'My mixtapes'}).click()
  await expect(page.getByRole('heading',{name:'My mixtapes'})).toBeVisible()
})

test('handles a failed video and advances when a playable track ends using a YouTube double',async({page})=>{
  await page.route('https://www.youtube.com/iframe_api',route=>route.fulfill({contentType:'text/javascript',body:`
    window.YT = {PlayerState:{PLAYING:1,BUFFERING:3,ENDED:0},Player:class {
      constructor(host, options){this.events=options.events; window.mockYouTube=this; setTimeout(()=>this.events.onReady({target:this}),20)}
      loadVideoById(options){this.id=options.videoId; if(this.id==='${videos[0]}')this.events.onError({data:150}); else this.events.onStateChange({data:1})}
      cueVideoById(){}
      getDuration(){return 180}
      getCurrentTime(){return 10}
      getPlayerState(){return 1}
      destroy(){}
    }}; window.onYouTubeIframeAPIReady();
  `}))
  await start(page);await tracks(page,videos);await details(page)
  await page.getByRole('button',{name:'Preview',exact:true}).click()
  await page.getByRole('button',{name:'Play',exact:true}).click()
  await expect(page.locator('main [role=alert], dialog [role=alert]')).toContainText('only be played on YouTube')
  await page.getByRole('button',{name:'Skip track'}).click()
  await expect(page.locator('.player-readout')).toContainText('Track 2')
  await page.evaluate(()=>Reflect.get(window,'mockYouTube').events.onStateChange({data:0}))
  await expect(page.locator('.player-readout')).toContainText('Track 3')
  await page.evaluate(()=>Reflect.get(window,'mockYouTube').events.onStateChange({data:0}))
  await expect(page.getByRole('heading',{name:'That’s the last song.'})).toBeVisible()
})

test('opens a cached application shell and saved draft offline',async({page,context})=>{
  await start(page);await tracks(page);await details(page,'Offline gift')
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading',{name:'Choose your songs'})).toBeVisible()
  await expect(page.locator('.preview-meta strong')).toHaveText('Offline gift')
})

test('honors reduced motion, shares uploaded artwork and exports a QR code',async({page,browser})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await start(page);await tracks(page,[videos[0],videos[0],'invalid.example/track'])
  await expect(page.getByText(/1 invalid entry remains.*1 duplicate detected/)).toBeVisible()
  await page.getByRole('button',{name:'Add duplicates anyway'}).click()
  await expect(page.locator('.track-list > li')).toHaveCount(2)
  await details(page,'Photo gift')
  await page.getByLabel('Upload cover image').setInputFiles('public/icon-192.png')
  await expect(page.locator('.preview-stage img')).toHaveAttribute('src',/^data:image\//)
  await page.getByRole('button',{name:'Share',exact:true}).click()
  await expect(page.getByText('This gift link is too long for a QR code. Try compact artwork or send the link directly.')).toBeVisible()
  const imageLink=await link(page)
  await expect(page.getByRole('button',{name:'Skip animation'})).toHaveCount(0)
  const context=await browser.newContext()
  const recipient=await context.newPage()
  await recipient.goto(imageLink)
  await expect(recipient.locator('.jewel-lid img')).toHaveAttribute('src',/^data:image\//)
  await context.close()
  await expect(page.getByRole('button',{name:'QR code',exact:true})).toBeDisabled()
  await page.reload()
  await page.getByRole('button',{name:'Share',exact:true}).click()
  await page.getByText('Last generated gift link',{exact:true}).click()
  await expect(page.getByLabel('Previous gift link')).toHaveValue(new URL(new URL(imageLink).pathname+new URL(imageLink).hash,'https://mixtape-fm.vercel.app').href)
  await page.getByLabel('Use compact artwork for this gift link').check()
  const compactLink=await link(page)
  expect(compactLink.length).toBeLessThan(imageLink.length)
  await page.getByRole('button',{name:'QR code',exact:true}).click()
  await expect(page.getByRole('img',{name:'QR code for this mixtape'})).toBeVisible()
  await expect(page.getByRole('link',{name:'Download QR code'})).toHaveAttribute('download','mixtape-qr.png')
})

test('asks for a title before Share and focuses the title in Details',async({page})=>{
  await start(page);await tracks(page,[videos[0]])
  await page.getByRole('button',{name:'Share',exact:true}).click()
  await expect(page.getByText('Give your mixtape a title before sharing.')).toBeVisible()
  await expect(page.getByLabel('Mixtape title',{exact:true})).toBeFocused()
  await page.getByLabel('Mixtape title',{exact:true}).fill('Ready to share')
  await expect(page.getByText('Give your mixtape a title before sharing.')).toBeHidden()
  await expect(await link(page)).toContain('#mix=z1.')
})

test('applies an in-flight song title after switching creator steps',async({page})=>{
  let resolveLookup:()=>void = ()=>{}
  const holdLookup=new Promise<void>(resolve=>{resolveLookup=resolve})
  await page.route('https://www.youtube.com/oembed?**',async route=>{
    await holdLookup
    await route.fulfill({json:{title:'Title from YouTube'},headers:{'access-control-allow-origin':'*'}})
  })
  await page.goto('/')
  try {
    await tracks(page,[videos[0]])
    await details(page)
  } finally {resolveLookup()}
  await page.getByRole('button',{name:'Tracks',exact:true}).click()
  await expect(page.locator('.track-title b')).toHaveText('Title from YouTube')
  await expect(page.getByText('Saved on this device',{exact:true})).toBeVisible()
  await page.reload()
  await expect(page.locator('.track-title b')).toHaveText('Title from YouTube')
})

test('preserves the latest saved draft and offers a copy after a conflicting edit',async({page,context})=>{
  await context.route('https://www.youtube.com/oembed?**',route=>route.abort())
  await start(page);await tracks(page,[videos[0]]);await details(page,'Original mixtape')
  const firstNote=page.getByRole('textbox',{name:'Dedication',exact:true})
  const other=await context.newPage()
  await other.goto('/')
  await other.getByRole('button',{name:'Details',exact:true}).click()
  const secondNote=other.getByRole('textbox',{name:'Dedication',exact:true})
  await expect(secondNote).toHaveValue('For the quiet afternoons 🌧️')
  await firstNote.fill('The newer dedication')
  await expect(page.getByText('Saved on this device',{exact:true})).toBeVisible()
  await other.getByRole('textbox',{name:'Mixtape title',exact:true}).fill('Edited in the second tab')
  await expect(other.getByText('This draft changed in another tab or was deleted. Your edits are still here.')).toBeVisible()
  await other.getByRole('button',{name:'Save a copy',exact:true}).click()
  await expect(other.getByText('Saved on this device',{exact:true})).toBeVisible()
  await other.getByRole('button',{name:'My mixtapes',exact:true}).click()
  await expect(other.getByRole('heading',{name:'Edited in the second tab (copy)',exact:true})).toBeVisible()
  await other.getByRole('button',{name:'Open Original mixtape',exact:true}).click()
  await other.getByRole('button',{name:'Details',exact:true}).click()
  await expect(secondNote).toHaveValue('The newer dedication')
})
