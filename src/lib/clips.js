// Clip-list logic: bulk-paste parsing, validation and overlaps.
// Pure functions, tested in clips.test.js.

import { TIME_PATTERN, formatTime, parseTime } from './time.js'

// "34:33 - 36:43", "1:02:10 to 1:03:00 Intro part", "2:10–3:45: Chorus"
const CLIP_LINE_RE = new RegExp(
  String.raw`^\s*(?:[-*•]\s+|\d+[.)]\s+)?` +
  `(${TIME_PATTERN})\\s*(?:-|–|—|to|TO|To)\\s*(${TIME_PATTERN})` +
  String.raw`(?:\s*[-–—:|]?\s*(.*?))?\s*$`,
)

/** One line -> {start, end, name}; null for blank lines; throws for bad lines. */
export function parseClipLine(line) {
  if (!line || !line.trim()) return null
  const m = CLIP_LINE_RE.exec(line)
  if (!m) throw new Error(`Couldn't read "${line.trim()}". Use e.g. 34:33 - 36:43 Name`)
  const start = parseTime(m[1])
  const end = parseTime(m[2])
  if (Number.isNaN(start) || Number.isNaN(end)) throw new Error(`Invalid time in "${line.trim()}"`)
  return { start, end, name: (m[3] || '').trim() }
}

/** Multi-line paste -> {clips, errors} (errors mention 1-based line numbers). */
export function parseClipLines(text) {
  const clips = []
  const errors = []
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    try {
      const clip = parseClipLine(line)
      if (clip) clips.push(clip)
    } catch (e) {
      errors.push(`Line ${i + 1}: ${e.message}`)
    }
  })
  return { clips, errors }
}

/** Friendly error for one clip, or null when valid. duration 0/undefined = unknown. */
export function validateClip(start, end, duration) {
  if (start === null || end === null || start === undefined || end === undefined) {
    return 'Enter both a start and an end time.'
  }
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Times must look like 34:33 or 1:02:03.'
  if (start < 0) return "Start can't be negative."
  if (end <= start) return 'End must be after start.'
  if (duration) {
    if (start >= duration) return `Start is past the end of the video (${formatTime(duration)}).`
    if (end > duration + 1) return `End is past the end of the video (${formatTime(duration)}).`
  }
  if (end - start < 0.5) return 'A clip must be at least 0.5 seconds long.'
  return null
}

/** Index pairs [i, j] (i < j) of clips whose ranges overlap (touching is fine). */
export function findOverlaps(clips) {
  const pairs = []
  for (let i = 0; i < clips.length; i++) {
    for (let j = i + 1; j < clips.length; j++) {
      const a = clips[i]
      const b = clips[j]
      if ([a.start, a.end, b.start, b.end].some((v) => !Number.isFinite(v))) continue
      if (a.start < b.end && b.start < a.end) pairs.push([i, j])
    }
  }
  return pairs
}

/** Total seconds of all valid clips. */
export function totalLength(clips) {
  return clips.reduce((sum, c) => (Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start
    ? sum + (c.end - c.start) : sum), 0)
}

let nextId = 1
/** A new clip row for the editor. */
export function newClip(start = 0, end = 10, name = '') {
  return { id: nextId++, start, end, name, override: '' }
}

/** Settings when a video is opened. */
export function defaultConfig(info) {
  return {
    format: 'exact', // 'exact' | 'quick' | 'mp3'
    bitrate: 192,
    clips: [newClip(0, Math.min(info.duration || 10, 10))],
    output: 'separate',
    fade: false,
  }
}

/** Returns a reason the clips can't be exported yet, or null. */
export function configProblem(info, config) {
  if (!config.clips.length) return 'Add at least one clip.'
  for (const [i, c] of config.clips.entries()) {
    const problem = validateClip(c.start, c.end, info.duration)
    if (problem) return `Clip ${i + 1}: ${problem}`
  }
  return null
}

/** What the engine gets: end times clamped, overrides dropped when merging. */
export function toJob(info, config) {
  const merged = config.output === 'merged' && config.clips.length > 1
  return {
    format: config.format === 'quick' && merged ? 'exact' : config.format,
    bitrate: config.bitrate,
    output: merged ? 'merged' : 'separate',
    fade: merged && config.fade,
    clips: config.clips.map((c) => ({
      start: c.start,
      end: info.duration ? Math.min(c.end, info.duration) : c.end,
      name: c.name,
      override: merged ? '' : c.override,
    })),
  }
}

export const CLIP_COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d']
