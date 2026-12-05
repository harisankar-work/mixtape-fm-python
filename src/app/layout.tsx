import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import './style.css'

export const metadata:Metadata = {
  title:'mixtape.fm — A love letter, told through music',
  description:'Pick the songs, write a note, and send someone a digital mixtape.',
  manifest:'/manifest.webmanifest', icons:{icon:'/icon.svg',apple:'/icon-192.png'},
}
export const viewport:Viewport = {themeColor:[{media:'(prefers-color-scheme: light)',color:'#f9f6ee'},{media:'(prefers-color-scheme: dark)',color:'#222420'}]}
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en" suppressHydrationWarning><body>{children}</body></html>
}
