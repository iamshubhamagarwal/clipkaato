const FORMATS = [
  ['exact', 'Exact cut', 'MP4, starts on the exact frame'],
  ['quick', 'Quick cut', 'Fastest, original quality. May start a few seconds early'],
  ['mp3', 'MP3', 'Sound only'],
]

const tile = (active) => 'rounded-xl border text-left transition disabled:cursor-not-allowed disabled:opacity-40 ' + (active
  ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500'
  : 'border-zinc-300 hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:border-zinc-500 dark:hover:bg-zinc-800/50')

export default function FormatPicker({ info, config, update }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {FORMATS.map(([value, label, hint]) => {
          const silent = value === 'mp3' && info.has_audio === false
          return (
            <button key={value} type="button" aria-pressed={config.format === value} disabled={silent}
              onClick={() => update({ format: value })} className={tile(config.format === value) + ' p-3 text-sm'}>
              <span className="block font-semibold">{label}</span>
              <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">{silent ? 'This video has no sound' : hint}</span>
            </button>
          )
        })}
      </div>
      {(config.format === 'mp3' || config.clips.some((c) => c.override === 'mp3')) && (
        <label className="flex items-center gap-2 text-sm">
          MP3 quality
          <select value={config.bitrate} onChange={(e) => update({ bitrate: Number(e.target.value) })}
            className="h-9 rounded-lg border border-zinc-300 bg-white px-2 dark:border-zinc-700 dark:bg-zinc-900">
            {[128, 192, 320].map((k) => <option key={k} value={k}>{k} kbps</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
