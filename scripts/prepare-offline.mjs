import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const staticFiles = (await readdir('out/_next/static', {recursive:true,withFileTypes:true}))
  .filter(file=>file.isFile() && !file.name.endsWith('.map'))
  .map(file=>'/'+file.parentPath.replace(/^out\//,'')+'/'+file.name)
  .sort()
const hash = createHash('sha256')
for (const file of ['public/sw.js','out/index.html','out/listen/index.html','out/manifest.webmanifest','out/icon.svg','out/icon-192.png','out/icon-512.png','out/grain.svg']) {
  hash.update(await readFile(file))
}
hash.update(JSON.stringify(staticFiles))
const version=hash.digest('hex').slice(0,14)
const source=await readFile('public/sw.js','utf8')
await writeFile('out/sw.js',source.replace("'mixtape-shell-v1'",JSON.stringify('mixtape-shell-'+version)))
