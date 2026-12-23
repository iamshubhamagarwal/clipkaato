// File naming and fade settings. Pure functions, tested in output.test.js.

/** Removes characters that Windows, macOS or Android reject in file names. */
export function safeName(text) {
  return String(text || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^\.+|\.+$/g, '').slice(0, 100).trim()
}

const stamp = (sec) => {
  const tenths = Math.round(sec * 10)
  const whole = Math.floor(tenths / 10)
  const pad = (n) => String(n).padStart(2, '0')
  const h = Math.floor(whole / 3600)
  const frac = tenths % 10
  return `${h ? `${h}h` : ''}${pad(Math.floor((whole % 3600) / 60))}m${pad(whole % 60)}${frac ? `.${frac}` : ''}s`
}

export const fileLabel = (clip) => safeName(clip.name) || `${stamp(clip.start)}-${stamp(clip.end)}`

/** Adds " (2)", " (3)"... so two clips never overwrite each other in the ZIP. */
export function uniqueNames(names) {
  const used = new Set()
  return names.map((name) => {
    let out = name
    for (let n = 2; used.has(out.toLowerCase()); n++) out = `${name} (${n})`
    used.add(out.toLowerCase())
    return out
  })
}

export function fadeFilters(length, seconds) {
  const d = Math.min(seconds, length / 2)
  const out = Math.round((length - d) * 1000) / 1000
  return {
    video: `fade=t=in:st=0:d=${d},fade=t=out:st=${out}:d=${d}`,
    audio: `afade=t=in:st=0:d=${d},afade=t=out:st=${out}:d=${d}`,
  }
}
