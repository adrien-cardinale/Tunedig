import { DownloadIcon, SearchIcon, SearchXIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import CoverArt from './CoverArt.jsx'

const ROW_GRID =
  'grid grid-cols-[2.75rem_minmax(0,1fr)_2.5rem_2.75rem] items-center gap-3 px-1 py-2 sm:grid-cols-[1.75rem_3rem_minmax(0,1.4fr)_minmax(0,1fr)_3.5rem_2.75rem] sm:gap-4 sm:px-3'

function EmptyResults({ icon, children }) {
  return (
    <Empty className="py-20 md:py-20">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function ResultsSkeleton() {
  return (
    <div className="flex flex-col gap-0.5">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className={ROW_GRID}>
          <span className="hidden sm:block" />
          <Skeleton className="size-11 rounded-md sm:size-12" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="hidden h-3 w-2/3 sm:block" />
        </div>
      ))}
    </div>
  )
}

function toRow(result, type) {
  if (type === 'songs') {
    return { key: result.videoId, detail: result.album, meta: result.duration }
  }
  return { key: result.browseId, detail: result.type, meta: result.year }
}

export default function Results({ results, type, loading, onOpenSong, onOpenAlbum }) {
  if (loading) return <ResultsSkeleton />
  if (results === null) {
    return (
      <EmptyResults icon={<SearchIcon />}>
        Lancez une recherche pour trouver des titres ou des albums.
      </EmptyResults>
    )
  }
  if (results.length === 0) {
    return <EmptyResults icon={<SearchXIcon />}>Aucun résultat.</EmptyResults>
  }

  const open = (r) => (type === 'songs' ? onOpenSong(r) : onOpenAlbum(r.browseId))

  return (
    <ol className="flex flex-col gap-0.5">
      {results.map((r, i) => {
        const { key, detail, meta } = toRow(r, type)
        return (
          <ResultRow
            key={key}
            position={i + 1}
            title={r.title}
            artist={r.artist}
            detail={detail}
            meta={meta}
            thumbnail={r.thumbnail}
            onOpen={() => open(r)}
          />
        )
      })}
    </ol>
  )
}

function ResultRow({ position, title, artist, detail, meta, thumbnail, onOpen }) {
  return (
    <li className={`${ROW_GRID} hover:bg-card relative rounded-[10px] transition-colors`}>
      <span className="text-faint hidden text-right font-mono text-xs sm:block">
        {String(position).padStart(2, '0')}
      </span>
      <CoverArt className="size-11 sm:size-12" src={thumbnail} alt="" />
      <div className="min-w-0">
        <button
          type="button"
          onClick={onOpen}
          title={title}
          className="focus-visible:after:ring-ring/50 block w-full cursor-pointer truncate text-left text-[15px] font-semibold outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:ring-[3px]"
        >
          {title}
        </button>
        <p className="text-muted-foreground mt-0.5 truncate text-[13px]">
          {artist}
          {detail && <span className="sm:hidden"> · {detail}</span>}
        </p>
      </div>
      <span className="text-muted-foreground hidden truncate text-[13px] sm:block" title={detail}>
        {detail}
      </span>
      <span className="text-muted-foreground text-right font-mono text-xs whitespace-nowrap">
        {meta}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Options de téléchargement : ${title}`}
        className="relative z-10 size-11 rounded-[10px] bg-transparent shadow-none dark:border-border dark:bg-transparent hover:bg-accent dark:hover:bg-accent"
        onClick={onOpen}
      >
        <DownloadIcon />
      </Button>
    </li>
  )
}
