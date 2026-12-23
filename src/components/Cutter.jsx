import { useEffect, useRef, useState } from 'react'
import { configProblem, defaultConfig, toJob } from '../lib/clips'
import { formatBytes, formatTime } from '../lib/time'
import ClipsEditor from './ClipsEditor'
import ExportPanel from './ExportPanel'
import FormatPicker from './FormatPicker'
import Hero from './Hero'
import { Card, ErrorBox, PrimaryButton, SectionTitle, StickyBar } from './ui'

const BIG = 2 * 1024 ** 3

// Choose a file -> mark clips -> export, all on this device.
export default function Cutter() {
  const [file, setFile] = useState(null)
  const [info, setInfo] = useState(null)
  const [config, setConfig] = useState(null)
  const [job, setJob] = useState(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  const close = () => {
    if (info) URL.revokeObjectURL(info.url)
    setFile(null); setInfo(null); setConfig(null); setJob(null); setError('')
  }

  const open = async (f) => {
    if (opening) return
    close()
    setOpening(true)
    try {
      const { probe } = await import('../lib/engine')
      const data = await probe(f)
      setFile(f)
      setInfo({ ...data, url: URL.createObjectURL(f) })
      setConfig(defaultConfig(data))
    } catch (e) {
      setError(e.message)
    } finally {
      setOpening(false)
    }
  }

  // Drop a video anywhere on the page (ignored while cutting).
  const drop = useRef(null)
  drop.current = job ? null : open
  useEffect(() => {
    const hasFile = (e) => e.dataTransfer?.types.includes('Files')
    const over = (e) => { if (hasFile(e)) { e.preventDefault(); setDragging(Boolean(drop.current)) } }
    const leave = (e) => { if (!e.relatedTarget) setDragging(false) }
    const dropped = (e) => {
      if (!hasFile(e)) return
      e.preventDefault()
      setDragging(false)
      const f = e.dataTransfer.files[0]
      if (f) drop.current?.(f)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', dropped)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', dropped)
    }
  }, [])

  const update = (patch) => setConfig((c) => ({ ...c, ...patch }))
  const problem = info && configProblem(info, config)

  return (
    <div className="space-y-5">
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-rose-500 bg-rose-500/10 text-lg font-semibold text-rose-600 backdrop-blur-sm dark:text-rose-300">
          Drop your video
        </div>
      )}
      <ErrorBox message={error} onDismiss={() => setError('')} />

      {!info && <Hero onFile={open} opening={opening} />}

      {info && (
        <>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold" title={file.name}>{file.name}</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {formatTime(info.duration, { tenths: false })} · {formatBytes(file.size)}{info.has_audio ? '' : ' · no sound'}
              </p>
            </div>
            {!job && (
              <button type="button" onClick={close} className="shrink-0 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
                Change video
              </button>
            )}
          </div>
          {file.size > BIG && !job && (
            <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              This is a very large file. If cutting fails, try shorter clips or use a computer instead of a phone.
            </p>
          )}

          {job && <ExportPanel file={file} job={job} onBack={() => setJob(null)} />}

          {/* Stays mounted while exporting, so going back keeps everything. */}
          <div hidden={Boolean(job)} className="space-y-5">
            <Card>
              <SectionTitle step="1" title="Mark your clips" hint="Play the video and set a start and end, or type the times." />
              <ClipsEditor info={info} config={config} update={update} />
            </Card>
            <Card>
              <SectionTitle step="2" title="Choose a format" />
              <FormatPicker info={info} config={config} update={update} />
            </Card>
            <StickyBar>
              <PrimaryButton disabled={Boolean(problem)} onClick={() => {
                document.querySelectorAll('video').forEach((v) => v.pause())
                setJob(toJob(info, config))
                window.scrollTo({ top: 0 })
              }}>
                Cut {config.clips.length} clip{config.clips.length === 1 ? '' : 's'}
              </PrimaryButton>
              {problem && <p className="mt-2 text-center text-sm text-red-600 dark:text-red-400">{problem}</p>}
            </StickyBar>
          </div>
        </>
      )}
    </div>
  )
}
