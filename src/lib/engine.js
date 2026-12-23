// All video work happens here, in the browser. Nothing is uploaded.
//
// ffmpeg (WebAssembly) reads the user's file in place (WORKERFS), so large
// files are not copied into memory. For exact cuts the slow part, re-encoding
// the picture, goes to the browser's own encoder (WebCodecs, through
// Mediabunny) when it can handle the file, and to ffmpeg's when it can't.
import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'
import { fadeFilters, fileLabel, safeName, uniqueNames } from './output.js'

const FADE = 0.5

export class Cancelled extends Error {
  constructor() { super('Cancelled'); this.name = 'Cancelled' }
}

const extOf = (name) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] || 'mp4').toLowerCase()

/** Reads duration and tracks. Throws a friendly error for non-videos. */
export async function probe(file) {
  const viaBunny = await probeWithMediabunny(file).catch(() => null)
  if (viaBunny) return viaBunny
  const engine = new Engine(file)
  try {
    return await engine.probe()
  } finally {
    engine.dispose()
  }
}

async function probeWithMediabunny(file) {
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny')
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) })
  try {
    const video = await input.getPrimaryVideoTrack()
    if (!video) return null
    const audio = await input.getPrimaryAudioTrack()
    const duration = await input.computeDuration()
    if (!(duration > 0)) return null
    return { duration, has_audio: Boolean(audio) }
  } finally {
    input.dispose?.()
  }
}

export class Engine {
  constructor(file) {
    this.file = file
    this.input = `/in/input.${extOf(file.name)}`
    this.ff = null
    this.pending = null
    this.cancelled = false
    this.conversion = null
    this.logs = []
    this.onTime = null
  }

  async load() {
    if (this.cancelled) throw new Cancelled()
    if (this.ff) return this.ff
    const ff = new FFmpeg()
    this.pending = ff
    ff.on('log', ({ message }) => {
      this.logs.push(message)
      if (this.logs.length > 200) this.logs.shift()
      const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message)
      if (m) this.onTime?.(m[1] * 3600 + m[2] * 60 + Number(m[3]))
    })
    try {
      await ff.load({ coreURL: new URL(coreURL, location.href).href, wasmURL: new URL(wasmURL, location.href).href })
      await ff.createDir('/in')
      await ff.mount('WORKERFS', { blobs: [{ name: this.input.slice(4), data: this.file }] }, '/in')
    } catch (e) {
      if (this.cancelled) throw new Cancelled()
      ff.terminate()
      throw new Error("The video tools couldn't load. Check your connection and try again.", { cause: e })
    }
    this.ff = ff
    return ff
  }

  /** Runs ffmpeg and returns whether it succeeded. A crashed core is replaced. */
  async run(args, seconds, onProgress) {
    const ff = await this.load()
    this.logs = []
    this.onTime = seconds && onProgress ? (t) => onProgress(Math.min(Math.max(t / seconds, 0), 1)) : null
    try {
      return (await ff.exec(['-hide_banner', '-y', ...args])) === 0
    } catch (e) {
      if (this.cancelled) throw new Cancelled()
      this.logs.push(String(e))
      this.dispose()
      return false
    } finally {
      this.onTime = null
    }
  }

  async take(path, type) {
    const data = await this.ff.readFile(path)
    await this.remove(path)
    if (!data.length) throw new Error('The result was empty. Try different times.')
    return new Blob([data], { type })
  }

  async remove(path) {
    await this.ff?.deleteFile(path).catch(() => {})
  }

  dispose() {
    this.pending?.terminate()
    this.ff = null
    this.pending = null
  }

  cancel() {
    this.cancelled = true
    this.conversion?.cancel().catch(() => {})
    this.dispose()
  }

  async probe() {
    await this.run(['-i', this.input])
    const text = this.logs.join('\n')
    const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text)
    if (!d || !/Stream #.*Video:/.test(text)) throw new Error("This file doesn't look like a video we can read.")
    return { duration: d[1] * 3600 + d[2] * 60 + Number(d[3]), has_audio: /Stream #.*Audio:/.test(text) }
  }

  fail(what) {
    if (this.cancelled) throw new Cancelled()
    const oom = this.logs.some((l) => /out of memory|out of bounds|Cannot allocate/i.test(l))
    throw new Error(oom
      ? `Not enough memory to make ${what}. Try a shorter clip, or Quick cut.`
      : `Couldn't make ${what}. Try the other cut mode, or a different file.`)
  }

  /** Picture only, encoded by the browser. Returns bytes, or null when it can't. */
  async encodePicture(clip, onProgress) {
    if (typeof VideoEncoder === 'undefined') return null
    try {
      const mb = await import('mediabunny')
      const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(this.file) })
      try {
        const target = new mb.BufferTarget()
        const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target })
        const conversion = await mb.Conversion.init({
          input,
          output,
          trim: { start: clip.start, end: clip.end },
          video: { codec: 'avc', bitrate: mb.QUALITY_HIGH, forceTranscode: true, allowRotationMetadata: false },
          audio: { discard: true },
          showWarnings: false,
        })
        if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.type === 'video')) return null
        conversion.onProgress = onProgress
        this.conversion = conversion
        if (this.cancelled) throw new Cancelled()
        await conversion.execute()
        return new Uint8Array(target.buffer)
      } finally {
        this.conversion = null
        input.dispose?.()
      }
    } catch (e) {
      if (this.cancelled) throw new Cancelled()
      console.info('Browser encoder unavailable for this file, using ffmpeg.', e)
      return null
    }
  }

  /** Writes one exact MP4 clip to `out`. Returns which encoder made it. */
  async exactClip(clip, out, { fade, useBrowser }, onProgress) {
    const len = clip.end - clip.start
    const source = ['-ss', String(clip.start), '-t', String(len), '-i', this.input]
    const aac = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']
    const tail = ['-video_track_timescale', '90000', '-movflags', '+faststart', out]

    if (useBrowser && !fade) {
      const picture = await this.encodePicture(clip, (p) => onProgress(p * 0.9))
      if (picture) {
        const ff = await this.load()
        await ff.writeFile('picture.mp4', picture)
        const ok = await this.run(['-i', 'picture.mp4', ...source, '-map', '0:v:0', '-map', '1:a:0?', '-c:v', 'copy', ...aac, ...tail])
        await this.remove('picture.mp4')
        if (ok) return 'browser'
      }
    }
    const f = fade ? fadeFilters(len, FADE) : null
    const ok = await this.run([...source, '-map', '0:v:0', '-map', '0:a:0?',
      '-vf', ['scale=trunc(iw/2)*2:trunc(ih/2)*2', f?.video].filter(Boolean).join(','),
      ...(f ? ['-af', f.audio] : []),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', ...aac, ...tail], len, onProgress)
    if (!ok) this.fail('this clip')
    return 'ffmpeg'
  }

  async mp3(clips, out, { bitrate, fade }, onProgress) {
    const total = clips.reduce((s, c) => s + c.end - c.start, 0)
    const inputs = clips.flatMap((c) => ['-ss', String(c.start), '-t', String(c.end - c.start), '-i', this.input])
    const chains = clips.map((c, i) => `[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo${fade ? ',' + fadeFilters(c.end - c.start, FADE).audio : ''}[a${i}]`)
    const filter = `${chains.join(';')};${clips.map((_, i) => `[a${i}]`).join('')}concat=n=${clips.length}:v=0:a=1[a]`
    const ok = await this.run([...inputs, '-filter_complex', filter, '-map', '[a]', '-c:a', 'libmp3lame', '-b:a', `${bitrate}k`, out], total, onProgress)
    if (!ok) this.fail('this MP3')
  }

  /**
   * Copies the original streams, starting at the keyframe at or before the
   * start time. Returns null when the container can't hold them.
   */
  async quickFile(clip) {
    const src = extOf(this.file.name)
    const ext = src === 'webm' || src === 'mkv' ? src : 'mp4'
    const out = `out.${ext}`
    const ok = await this.run(['-ss', String(clip.start), '-i', this.input, '-t', String(clip.end - clip.start),
      '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-avoid_negative_ts', 'make_zero', out])
    if (ok) return { ext, blob: await this.take(out, { webm: 'video/webm', mkv: 'video/x-matroska' }[ext] || 'video/mp4') }
    await this.remove(out)
    return null
  }

  /**
   * job: { clips, format: 'exact'|'quick'|'mp3', bitrate, output, fade } (see toJob)
   * on.clip(i, {status, percent, error}), on.file({name, blob, index})
   */
  async export(job, on) {
    const base = safeName(this.file.name.replace(/\.[^.]+$/, '')) || 'video'
    if (job.output === 'merged') return this.exportMerged(job, base, on)
    const labels = uniqueNames(job.clips.map(fileLabel))
    let useBrowser = true
    const failures = []
    for (const [index, clip] of job.clips.entries()) {
      const progress = (p) => on.clip(index, { status: 'running', percent: Math.round(p * 100) })
      progress(0)
      try {
        const format = clip.override || job.format
        let ext = 'mp4'
        let blob
        if (format === 'mp3') {
          ext = 'mp3'
          await this.mp3([clip], 'out.mp3', { bitrate: job.bitrate }, progress)
          blob = await this.take('out.mp3', 'audio/mpeg')
        } else {
          const quick = format === 'quick' ? await this.quickFile(clip) : null
          if (quick) ({ ext, blob } = quick)
          else {
            useBrowser = (await this.exactClip(clip, 'out.mp4', { useBrowser }, progress)) === 'browser'
            blob = await this.take('out.mp4', 'video/mp4')
          }
        }
        on.file({ index, name: `${base} - ${labels[index]}.${ext}`, blob })
        on.clip(index, { status: 'done', percent: 100 })
      } catch (e) {
        if (this.cancelled) throw new Cancelled()
        failures.push(e)
        on.clip(index, { status: 'error', percent: 0, error: e.message })
      }
    }
    if (failures.length === job.clips.length) throw failures[0]
    return undefined
  }

  async exportMerged(job, base, on) {
    const { clips, fade } = job
    const all = (state) => clips.forEach((_, i) => on.clip(i, state))
    const name = `${base} - merged ${clips.length} clips`
    if (job.format === 'mp3') {
      await this.mp3(clips, 'out.mp3', { bitrate: job.bitrate, fade }, (p) => all({ status: 'running', percent: Math.round(p * 100) }))
      on.file({ index: 0, name: `${name}.mp3`, blob: await this.take('out.mp3', 'audio/mpeg') })
      return all({ status: 'done', percent: 100 })
    }
    // Parts must all come from the same encoder to be joined without re-encoding.
    const attempt = async (wantBrowser) => {
      let useBrowser = wantBrowser && !fade
      for (const [i, clip] of clips.entries()) {
        const progress = (p) => on.clip(i, { status: 'running', percent: Math.round(p * 100) })
        progress(0)
        const used = await this.exactClip(clip, `part${i}.mp4`, { fade, useBrowser }, progress)
        if (useBrowser && used !== 'browser') {
          if (i > 0) return false
          useBrowser = false
        }
        on.clip(i, { status: 'done', percent: 100 })
      }
      return true
    }
    if (!(await attempt(true))) await attempt(false)
    await this.ff.writeFile('list.txt', clips.map((_, i) => `file part${i}.mp4`).join('\n'))
    const ok = await this.run(['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-movflags', '+faststart', 'out.mp4'])
    if (!ok) this.fail('the merged video')
    for (const i of clips.keys()) await this.remove(`part${i}.mp4`)
    on.file({ index: 0, name: `${name}.mp4`, blob: await this.take('out.mp4', 'video/mp4') })
    return undefined
  }
}

export async function zipFiles(files) {
  const { downloadZip } = await import('client-zip')
  return downloadZip(files.map((f) => ({ name: f.name, input: f.blob, lastModified: new Date() }))).blob()
}
