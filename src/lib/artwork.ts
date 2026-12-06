import { imageData, type Mix } from './model'

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export const downloadJson = (value: unknown, name: string) => download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),name)
export const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,64) || 'mixtape'

async function resizeCover(source: Blob, sizes: number[], limit: number, quality: number) {
  const bitmap = await createImageBitmap(source)
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image processing is unavailable.')
    const crop = Math.min(bitmap.width,bitmap.height)
    for (const size of sizes) {
      canvas.width = canvas.height = size
      context.drawImage(bitmap,(bitmap.width-crop)/2,(bitmap.height-crop)/2,crop,crop,0,0,size,size)
      const data = canvas.toDataURL('image/webp',quality)
      if (data.length <= limit) return data
    }
    throw new Error('This image could not be compressed enough for a share link.')
  } finally { bitmap.close() }
}
export async function prepareCover(file: File) {
  if (!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type) || file.size > 15*1024*1024) {
    throw new Error('Choose a JPEG, PNG, WebP or AVIF image up to 15 MB.')
  }
  return resizeCover(file,[320,256,192,128,96],7500,0.65)
}
export async function compactCover(data: string) {
  if(data.length > 60000 || !imageData.test(data))throw new Error('Choose an uploaded image for compact artwork.')
  if(data.length <= 1500)return data
  const separator=data.indexOf(',')
  const bytes=Uint8Array.from(atob(data.slice(separator+1)),character=>character.charCodeAt(0))
  const source=new Blob([bytes],{type:data.slice(5,data.indexOf(';'))})
  return resizeCover(source,[128,96,72,56,40,28,20],1500,0.45)
}

export async function coverDownload(mix: Mix) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1000
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Artwork export is unavailable.')
  ctx.fillStyle = mix.color
  ctx.fillRect(0,0,1000,1000)
  ctx.fillStyle = '#22231f'
  if (mix.cover) {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = mix.cover
    try { await image.decode() } catch { throw new Error('This image host blocks downloads. Choose uploaded or generated artwork to export a cover.') }
    const crop = Math.min(image.width,image.height)
    ctx.drawImage(image,(image.width-crop)/2,(image.height-crop)/2,crop,crop,0,0,1000,1000)
  } else {
    if (mix.pattern === 'checker') {
      for (let row=0;row<10;row++) for (let col=0;col<10;col++) if ((row+col)%2) ctx.fillRect(col*100,row*100,100,100)
    } else if (mix.pattern === 'stars') {
      ctx.font = '96px serif'
      for (let row=0;row<6;row++) for (let col=0;col<6;col++) ctx.fillText('✦',col*170,row*170+80)
    } else {
      ctx.strokeStyle='#232320'
      ctx.lineWidth = mix.pattern === 'waves' ? 9 : 14
      for (let i=1;i<19;i++) {
        ctx.beginPath()
        ctx.ellipse(mix.pattern === 'waves' ? 900 : 760, mix.pattern === 'waves' ? 940 : 806,i*46,i*46,0,0,Math.PI*2)
        ctx.stroke()
      }
    }
    ctx.fillStyle = '#fbf3de'
    ctx.fillRect(48,48,904,236)
    ctx.fillStyle = '#24241f'
    ctx.font = 'bold 68px Georgia'
    ctx.fillText(mix.title || 'A mixtape for you',81,157,835)
    ctx.font = '32px monospace'
    ctx.fillText(mix.sender ? 'FROM '+mix.sender : 'MIXTAPE.FM',84,229,827)
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
  if (!blob) throw new Error('Artwork could not be exported.')
  download(blob,slug(mix.title)+'-cover.png')
}
