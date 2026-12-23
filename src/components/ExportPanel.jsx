import { useEffect, useState } from 'react'
import { fileLabel } from '../lib/output'
import { formatBytes } from '../lib/time'
import { Card, ErrorBox, PrimaryButton } from './ui'

function save(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const secondary = 'rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800'

/** Runs one export job and lists the finished files. */
export default function ExportPanel({ file, job, onBack }) {
  const [clips, setClips] = useState(() => job.clips.map(() => ({ status: 'waiting', percent: 0 })))
  const [files, setFiles] = useState([])
  const [state, setState] = useState('running')
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)

  useEffect(() => {
    let live = true
    let engine = null
    ;(async () => {
      try {
        const { Engine } = await import('../lib/engine')
        if (!live) return
        engine = new Engine(file)
        await engine.export(job, {
          clip: (i, s) => live && setClips((all) => all.map((c, j) => (j === i ? { ...c, ...s } : c))),
          file: (f) => live && setFiles((all) => [...all, f]),
        })
        if (live) setState('done')
      } catch (e) {
        if (live) { setError(e.message); setState('error') }
      } finally {
        engine?.dispose()
      }
    })()
    return () => { live = false; engine?.cancel() }
  }, [file, job])

  useEffect(() => {
    if (state !== 'running') return undefined
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [state])

  const percent = Math.round(clips.reduce((s, c) => s + (c.status === 'error' ? 100 : c.percent), 0) / clips.length)
  const base = file.name.replace(/\.[^.]+$/, '')
  const saveAll = async () => {
    if (files.length === 1) { save(files[0].blob, files[0].name); return }
    setZipping(true)
    try {
      const { zipFiles } = await import('../lib/engine')
      save(await zipFiles(files), `${base} - ${files.length} clips.zip`)
    } catch {
      setError("Couldn't make the ZIP. Save the files one by one below.")
    } finally {
      setZipping(false)
    }
  }

  return (
    <Card className="space-y-4">
      <div aria-live="polite">
        <h3 className="text-lg font-bold">
          {state === 'running' ? `Cutting… ${percent}%` : state === 'done' ? 'Your clips are ready' : "That didn't work"}
        </h3>
        {state === 'running' && <p className="text-sm text-zinc-500 dark:text-zinc-400">Keep this tab open. Everything runs on your device.</p>}
      </div>
      {state === 'running' && (
        <div role="progressbar" aria-label="Progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
          className="h-2.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <div className="h-full rounded-full bg-gradient-to-r from-rose-600 to-pink-600 transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
      <ErrorBox message={error} />

      {state === 'done' && (
        <PrimaryButton onClick={saveAll} disabled={zipping}>
          {zipping ? 'Making ZIP…' : files.length > 1 ? `Download all ${files.length} as ZIP` : 'Download'}
        </PrimaryButton>
      )}

      <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
        {job.output === 'merged' ? files.map((f) => <FileRow key={f.name} file={f} />) : job.clips.map((c, i) => {
          const done = files.find((f) => f.index === i)
          if (done) return <FileRow key={i} file={done} />
          return (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1 truncate">{fileLabel(c)}</span>
              <span className={'text-xs ' + (clips[i].error ? 'text-red-600 dark:text-red-400' : 'text-zinc-500')}>
                {clips[i].error || (clips[i].status === 'running' ? `${clips[i].percent}%` : 'Waiting')}
              </span>
            </li>
          )
        })}
      </ul>

      <button type="button" onClick={onBack} className={secondary}>{state === 'running' ? 'Cancel' : 'Back to editing'}</button>
    </Card>
  )
}

function FileRow({ file }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
      <span className="text-xs text-zinc-500 tabular-nums">{formatBytes(file.blob.size)}</span>
      <button type="button" onClick={() => save(file.blob, file.name)} aria-label={`Save ${file.name}`}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">Save</button>
    </li>
  )
}
