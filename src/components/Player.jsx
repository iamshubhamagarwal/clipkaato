import { forwardRef, useImperativeHandle, useRef, useState } from 'react'

/** Preview of the local file: ref.current.getCurrentTime(), .seekTo(sec), .play(), .pause() */
const Player = forwardRef(function Player({ info }, ref) {
  const video = useRef(null)
  const [broken, setBroken] = useState(false)
  useImperativeHandle(ref, () => ({
    getCurrentTime: () => video.current?.currentTime ?? null,
    seekTo: (sec) => { if (video.current) video.current.currentTime = sec },
    play: () => video.current?.play().catch(() => {}),
    pause: () => video.current?.pause(),
  }), [])

  if (broken) {
    return (
      <div className="grid aspect-video w-full place-items-center rounded-xl bg-black p-4 text-center text-sm text-zinc-300">
        Your browser can't play this format, but you can still type the times below and cut it.
      </div>
    )
  }
  return (
    <video ref={video} src={info.url} controls playsInline preload="auto"
      onError={() => setBroken(true)}
      // Sound but no picture means the video codec isn't supported here.
      onLoadedMetadata={(e) => { if (!e.currentTarget.videoWidth) setBroken(true) }}
      className="max-h-[60vh] w-full rounded-xl bg-black" />
  )
})

export default Player
