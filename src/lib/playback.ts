export const clock = (seconds: number) => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
export function nextIndex(index: number, length: number) {
  return index + 1 < length ? index + 1 : null
}
export function playbackError(code: number) {
  if (code === 100) return 'This video was removed or made private.'
  if (code === 101 || code === 150) return 'This video can only be played on YouTube.'
  if (code === 153) return 'YouTube could not verify this player. Try opening the video on YouTube.'
  return 'This video is unavailable here. It may be restricted or the connection may be offline.'
}
let loading: Promise<typeof YT> | undefined
export function youtubeApi(): Promise<typeof YT> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  loading ??= new Promise((resolve,reject) => {
    const script = document.createElement('script')
    const timeout = setTimeout(fail,9000)
    function fail() {
      clearTimeout(timeout)
      script.remove()
      delete window.onYouTubeIframeAPIReady
      loading = undefined
      reject(new Error('YouTube did not load. Check your connection and retry.'))
    }
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      if (window.YT?.Player) resolve(window.YT)
      else fail()
    }
    script.onerror = fail
    script.src = 'https://www.youtube.com/iframe_api'
    document.head.append(script)
  })
  return loading
}
