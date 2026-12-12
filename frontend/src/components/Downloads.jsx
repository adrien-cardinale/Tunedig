import { useEffect, useRef, useState } from 'react'
import {
  AudioWaveformIcon,
  CheckCircle2Icon,
  ChevronUpIcon,
  DownloadIcon,
  RefreshCwIcon,
  XCircleIcon,
} from 'lucide-react'
import { getReplaygainStatus, startReplaygainScan, triggerScan } from '../api.js'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Empty, EmptyDescription } from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'
import CoverArt from './CoverArt.jsx'
import TooltipButton from './TooltipButton.jsx'

const QUALITY_LABEL = {
  best: 'Originale',
  'mp3-320': 'MP3 320',
  'mp3-v0': 'MP3 V0',
  'mp3-192': 'MP3 192',
  'mp3-128': 'MP3 128',
}

function qualityLabel(job) {
  return QUALITY_LABEL[job.quality] || job.quality
}

function percent(job) {
  return `${Math.round(job.progress * 100)} %`
}

function isActive(job) {
  return job.status !== 'done' && job.status !== 'error'
}

function JobState({ job }) {
  if (job.status === 'done') {
    return <CheckCircle2Icon role="img" aria-label="Terminé" className="text-success size-5 shrink-0" />
  }
  if (job.status === 'error') {
    return <XCircleIcon role="img" aria-label="Erreur" className="text-destructive size-5 shrink-0" />
  }
  if (job.status === 'downloading') {
    return (
      <span className="text-highlight shrink-0 font-mono text-[13px] tabular-nums">{percent(job)}</span>
    )
  }
  return (
    <span className="text-muted-foreground shrink-0 text-right font-mono text-[11px]">
      En attente
      <br />
      {qualityLabel(job)}
    </span>
  )
}

function jobDetail(job) {
  if (job.status === 'downloading') return qualityLabel(job)
  if (job.status !== 'done') return null
  return [
    qualityLabel(job),
    job.scan === 'ok' && 'scan lancé',
    job.playlistId && job.playlist === null && 'ajout à la playlist…',
    job.playlistId && job.playlist === 'ok' && 'playlist : ok',
  ]
    .filter(Boolean)
    .join(' · ')
}

function JobProgress({ job }) {
  return (
    <Progress
      value={job.progress * 100}
      aria-label={`Progression ${percent(job)}`}
      className="bg-border h-1"
    />
  )
}

const LIBRARY_BUTTON_CLASS = 'text-muted-foreground size-11 rounded-[10px]'

function ScanButton() {
  const [state, setState] = useState('idle')
  const timer = useRef(null)

  const scan = async () => {
    setState('busy')
    clearTimeout(timer.current)
    try {
      await triggerScan()
      setState('ok')
    } catch {
      setState('error')
    }
    timer.current = setTimeout(() => setState('idle'), 3000)
  }

  return (
    <TooltipButton
      label={
        state === 'error'
          ? 'Échec du scan Navidrome'
          : 'Lancer un scan de la bibliothèque Navidrome'
      }
      variant="ghost"
      size="icon"
      className={cn(
        LIBRARY_BUTTON_CLASS,
        state === 'ok' && 'text-success',
        state === 'error' && 'text-destructive',
      )}
      disabled={state === 'busy'}
      onClick={scan}
    >
      {state === 'ok' ? (
        <CheckCircle2Icon />
      ) : state === 'error' ? (
        <XCircleIcon />
      ) : (
        <RefreshCwIcon className={state === 'busy' ? 'animate-spin' : ''} />
      )}
    </TooltipButton>
  )
}

const REPLAYGAIN_POLL_MS = 2000

function ReplaygainButton() {
  const [status, setStatus] = useState('idle')
  const timer = useRef(null)

  useEffect(() => {
    getReplaygainStatus()
      .then((s) => setStatus(s.status))
      .catch(() => {})
    return () => clearTimeout(timer.current)
  }, [])

  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => {
      getReplaygainStatus()
        .then((s) => setStatus(s.status))
        .catch(() => setStatus('error'))
    }, REPLAYGAIN_POLL_MS)
    return () => clearInterval(id)
  }, [status])

  const start = async () => {
    clearTimeout(timer.current)
    setStatus('running')
    try {
      const s = await startReplaygainScan(false)
      setStatus(s.status)
    } catch {
      setStatus('error')
      timer.current = setTimeout(() => setStatus('idle'), 3000)
    }
  }

  const running = status === 'running'
  return (
    <TooltipButton
      label={
        running
          ? 'ReplayGain en cours…'
          : status === 'error'
            ? 'Échec du ReplayGain'
            : 'Calculer le ReplayGain de toute la bibliothèque'
      }
      variant="ghost"
      size="icon"
      className={cn(LIBRARY_BUTTON_CLASS, status === 'error' && 'text-destructive')}
      disabled={running}
      onClick={start}
    >
      {status === 'error' ? (
        <XCircleIcon />
      ) : (
        <AudioWaveformIcon className={running ? 'animate-pulse' : ''} />
      )}
    </TooltipButton>
  )
}

function LibraryActions({ navidrome, replaygain }) {
  return (
    <div className="flex items-center gap-1">
      {replaygain && <ReplaygainButton />}
      {navidrome && <ScanButton />}
    </div>
  )
}

function JobAlert({ children, muted = false }) {
  return (
    <p
      role="alert"
      className={cn(
        'font-mono text-[11px] break-words',
        muted ? 'text-muted-foreground' : 'text-destructive',
      )}
    >
      {children}
    </p>
  )
}

function JobAlerts({ job }) {
  return (
    <>
      {job.error && <JobAlert>{job.error}</JobAlert>}
      {job.scan && job.scan !== 'ok' && <JobAlert>Scan Navidrome : {job.scan}</JobAlert>}
      {job.replaygain && job.replaygain !== 'ok' && (
        <JobAlert>ReplayGain : {job.replaygain}</JobAlert>
      )}
      {job.playlistId && job.playlist && job.playlist !== 'ok' && (
        <JobAlert muted={job.playlist.startsWith('partiel')}>
          Playlist : {job.playlist.replace(/^partiel : /, 'partiel ')}
        </JobAlert>
      )}
    </>
  )
}

function JobCard({ job }) {
  const detail = jobDetail(job)
  return (
    <li
      className={cn(
        'bg-background flex flex-col gap-2.5 rounded-xl border border-transparent p-3',
        job.status === 'error' && 'border-destructive-border',
      )}
    >
      <div className="flex items-center gap-3">
        <CoverArt className="size-10" src={job.thumbnail} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold" title={job.title}>
            {job.title}
          </p>
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            {job.artist}
            {job.kind !== 'song' && ` · ${job.tracks.length} pistes`}
          </p>
        </div>
        <JobState job={job} />
      </div>
      {job.status === 'downloading' && <JobProgress job={job} />}
      {detail && <p className="text-muted-foreground font-mono text-[11px]">{detail}</p>}
      <JobAlerts job={job} />
    </li>
  )
}

function JobList({ jobs }) {
  if (jobs.length === 0) {
    return (
      <Empty className="p-4 md:p-4">
        <EmptyDescription>Aucun téléchargement.</EmptyDescription>
      </Empty>
    )
  }
  return (
    <ul className="flex flex-col gap-2.5">
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} />
      ))}
    </ul>
  )
}

function PanelHeader({ count, navidrome, replaygain }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-heading text-lg font-bold">
        Téléchargements{' '}
        <span className="text-muted-foreground font-mono text-xs font-normal">{count}</span>
      </h2>
      <LibraryActions navidrome={navidrome} replaygain={replaygain} />
    </div>
  )
}

function pluralize(count, word) {
  return `${count} ${word}${count > 1 ? 's' : ''}`
}

function currentJob(jobs) {
  return (
    jobs.find((j) => j.status === 'downloading') ||
    jobs.find((j) => j.status === 'queued') ||
    jobs[0] ||
    null
  )
}

function DrawerSummary({ jobs }) {
  const job = currentJob(jobs)
  const activeCount = jobs.filter(isActive).length
  const downloading = job?.status === 'downloading'
  return (
    <span className="flex w-full flex-col gap-2.5">
      <span className="flex w-full items-center gap-3">
        {job ? (
          <CoverArt className="size-9" src={job.thumbnail} />
        ) : (
          <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
            <DownloadIcon className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{job ? job.title : 'Téléchargements'}</span>
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {jobs.length === 0
              ? 'Aucun téléchargement'
              : `${pluralize(jobs.length, 'téléchargement')} · ${activeCount} en cours`}
          </span>
        </span>
        {downloading && (
          <span className="text-highlight font-mono text-[13px] tabular-nums">{percent(job)}</span>
        )}
        <ChevronUpIcon className="text-muted-foreground size-[18px] shrink-0 transition-transform group-data-[state=open]:rotate-180" />
      </span>
      {downloading && <JobProgress job={job} />}
    </span>
  )
}

function MobileDrawer({ jobs, navidrome, replaygain }) {
  const [open, setOpen] = useState(false)
  const previousCount = useRef(jobs.length)

  useEffect(() => {
    if (jobs.length > previousCount.current) setOpen(true)
    previousCount.current = jobs.length
  }, [jobs.length])

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="bg-card fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-2xl border shadow-lg lg:hidden"
    >
      <CollapsibleContent>
        <div className="px-3.5 pt-3">
          <PanelHeader count={jobs.length} navidrome={navidrome} replaygain={replaygain} />
        </div>
        <ScrollArea className="[&_[data-slot=scroll-area-viewport]]:max-h-[55dvh]">
          <div className="px-3.5 py-3">
            <JobList jobs={jobs} />
          </div>
        </ScrollArea>
        <Separator />
      </CollapsibleContent>
      <CollapsibleTrigger
        className="group focus-visible:ring-ring/50 flex min-h-11 w-full cursor-pointer px-3.5 py-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
      >
        <DrawerSummary jobs={jobs} />
      </CollapsibleTrigger>
    </Collapsible>
  )
}

export default function Downloads({ jobs, navidrome, replaygain }) {
  return (
    <>
      <aside className="bg-card sticky top-6 hidden w-[340px] shrink-0 flex-col gap-4 rounded-2xl border p-5 lg:flex">
        <PanelHeader count={jobs.length} navidrome={navidrome} replaygain={replaygain} />
        <ScrollArea className="[&_[data-slot=scroll-area-viewport]]:max-h-[calc(100dvh-9.5rem)]">
          <JobList jobs={jobs} />
        </ScrollArea>
      </aside>
      <MobileDrawer jobs={jobs} navidrome={navidrome} replaygain={replaygain} />
    </>
  )
}
