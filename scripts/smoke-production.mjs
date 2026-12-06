import { readFile } from 'node:fs/promises'
import { chromium, devices, expect, webkit } from '@playwright/test'

const engine = process.env.MIXTAPE_SMOKE_ENGINE ?? 'chromium'
const origin = new URL(process.env.MIXTAPE_SMOKE_ORIGIN ?? 'https://mixtape-fm.vercel.app')
const readme = await readFile(new URL('../README.md',import.meta.url),'utf8')
const sample = readme.match(/^\[sample-gift\]: (https:\/\/\S+)$/m)?.[1]
if (!sample) throw new Error('The README sample gift link is missing.')
const gift = new URL(sample)
if (gift.origin !== 'https://mixtape-fm.vercel.app' || !gift.hash.startsWith('#mix=')) {
  throw new Error('The sample gift must use the public recipient URL.')
}

const isWebKit = engine === 'webkit'
const browser = await (isWebKit ? webkit : chromium).launch({
  executablePath:!isWebKit ? process.env.MIXTAPE_CHROMIUM : undefined,
})
try {
  const context = await browser.newContext(isWebKit ? devices['iPhone 13'] : devices['Pixel 7'])
  const page = await context.newPage()
  await page.goto(new URL('/',origin).href,{waitUntil:'domcontentloaded'})
  await expect(page.getByRole('heading',{name:'Choose your songs'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Share',exact:true})).toBeDisabled()

  const recipient = await context.newPage()
  const recipientUrl = new URL(gift.pathname+gift.hash,origin).href
  await recipient.goto(recipientUrl,{waitUntil:'domcontentloaded'})
  const open = recipient.getByRole('button',{name:'Open your gift',exact:true})
  await expect(open).toBeVisible()
  await recipient.getByRole('link',{name:'Skip to content'}).focus()
  await recipient.keyboard.press('Enter')
  await expect(recipient.locator('main')).toBeFocused()
  await expect(recipient).toHaveURL(recipientUrl)
  await open.click()
  await expect(recipient.getByRole('heading',{name:'Tracklist'})).toBeVisible()
  await expect(recipient.getByRole('link',{name:'Open on YouTube'})).toHaveAttribute('href',/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/)
  console.log(`${engine}: studio and public sample gift passed at a mobile viewport.`)

  if (process.env.MIXTAPE_REAL_YOUTUBE === '1') {
    const play = recipient.getByRole('button',{name:'Play',exact:true})
    await play.click()
    const pause = recipient.getByRole('button',{name:'Pause',exact:true})
    await expect(pause.or(recipient.locator('main [role="alert"]'))).toBeVisible({timeout:25000})
    if (!(await pause.isVisible())) {
      throw new Error('YouTube did not start: '+await recipient.locator('main [role="alert"]').innerText())
    }
    console.log(`${engine}: the real YouTube player entered playing state.`)
  }
} finally {
  await browser.close()
}
