import { useCallback, useEffect, useRef, useState } from 'react'
import { MoonIcon, SearchIcon, SunIcon } from 'lucide-react'
import * as api from './api.js'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Toaster } from '@/components/ui/sonner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AlbumView from './components/AlbumView.jsx'
import Downloads from './components/Downloads.jsx'
import ErrorAlert from './components/ErrorAlert.jsx'
import Results from './components/Results.jsx'
import SongView from './components/SongView.jsx'
import TooltipButton from './components/TooltipButton.jsx'
import Weekly from './components/Weekly.jsx'

function useDarkMode() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('tunedig-theme', next ? 'dark' : 'light')
  }
  return [dark, toggle]
}

function ThemeToggle({ dark, onToggle }) {
  return (
    <TooltipButton
      label="Basculer le thème"
      variant="ghost"
      size="icon"
      className="text-muted-foreground size-11 rounded-[10px]"
      onClick={onToggle}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </TooltipButton>
  )
}

function Logo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className="size-9 shrink-0 sm:size-10">
      <rect width="40" height="40" rx="10" className="fill-primary" />
      <circle cx="20" cy="20" r="12" className="fill-primary-foreground" />
      <circle cx="20" cy="20" r="8" fill="none" stroke="#3A3E44" strokeWidth="1" />
      <circle cx="20" cy="20" r="3.5" className="fill-primary" />
    </svg>
  )
}

function MusicDirBadge({ path }) {
  return (
    <span
      className="text-muted-foreground hidden max-w-64 truncate rounded-full border px-3 py-1.5 font-mono text-xs sm:inline-block"
      title={path}
    >
      {path}
    </span>
  )
}

function Header({ musicDir, dark, onToggleDark }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 sm:gap-3">
        <Logo />
        <h1 className="font-heading text-2xl font-bold tracking-[-0.02em] sm:text-[28px]">tunedig</h1>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {musicDir && <MusicDirBadge path={musicDir} />}
        <ThemeToggle dark={dark} onToggle={onToggleDark} />
      </div>
    </header>
  )
}

function SearchForm({ query, onQueryChange, onSubmit, disabled }) {
  return (
    <form onSubmit={onSubmit}>
      <InputGroup className="bg-card dark:bg-card h-14 rounded-[14px] shadow-none">
        <InputGroupAddon className="text-muted-foreground hidden pl-[18px] sm:flex">
          <SearchIcon className="size-5" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Recherche"
          className="h-11 pl-4! text-[17px] sm:pl-3! sm:text-lg md:text-lg"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Artiste, titre, album…"
          autoFocus={window.matchMedia('(hover: hover)').matches}
        />
        <InputGroupAddon align="inline-end" className="mr-0! pr-[5px] sm:pr-1.5">
          <Button
            type="submit"
            size="icon"
            className="size-11 rounded-[10px] font-semibold shadow-none sm:w-auto sm:px-[22px]"
            aria-label="Rechercher"
            disabled={disabled}
          >
            <SearchIcon className="size-5 sm:hidden" />
            <span className="hidden sm:inline">Rechercher</span>
          </Button>
        </InputGroupAddon>
      </InputGroup>
    </form>
  )
}

const TAB_TRIGGER_CLASS =
  'text-muted-foreground dark:text-muted-foreground h-10 rounded-[9px] border-0 px-[18px] data-[state=active]:bg-foreground data-[state=active]:text-background data-[state=active]:font-semibold data-[state=active]:shadow-none dark:data-[state=active]:bg-foreground dark:data-[state=active]:text-background data-[state=inactive]:hover:bg-accent data-[state=inactive]:hover:text-foreground'

function TypeTabs({ value, onChange, showWeekly }) {
  return (
    <Tabs value={value} onValueChange={onChange} className="w-full sm:w-auto">
      <TabsList className="bg-card h-auto w-full gap-1 rounded-xl p-1 sm:w-fit">
        <TabsTrigger value="songs" className={TAB_TRIGGER_CLASS}>
          Titres
        </TabsTrigger>
        <TabsTrigger value="albums" className={TAB_TRIGGER_CLASS}>
          Albums
        </TabsTrigger>
        {showWeekly && (
          <TabsTrigger value="weekly" className={TAB_TRIGGER_CLASS}>
            Découverte
          </TabsTrigger>
        )}
      </TabsList>
    </Tabs>
  )
}

function ResultCount({ count }) {
  return (
    <span className="text-muted-foreground hidden font-mono text-xs sm:inline">
      {count} résultat{count > 1 ? 's' : ''}
    </span>
  )
}

export default function App() {
  const [dark, toggleDark] = useDarkMode()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('songs')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [openAlbum, setOpenAlbum] = useState(null)
  const [openSong, setOpenSong] = useState(null)
  const [jobs, setJobs] = useState([])
  const [musicDir, setMusicDir] = useState('')
  const [navidrome, setNavidrome] = useState(false)
  const [replaygain, setReplaygain] = useState(false)
  const [listenbrainz, setListenbrainz] = useState(false)
  const [listenbrainzPlaylist, setListenbrainzPlaylist] = useState(null)
  const lastSearch = useRef('')
  const lastSearchType = useRef(null)

  useEffect(() => {
    api
      .getConfig()
      .then((c) => {
        setMusicDir(c.musicDir)
        setNavidrome(c.navidrome)
        setReplaygain(c.replaygain)
        setListenbrainz(c.listenbrainz)
        setListenbrainzPlaylist(c.listenbrainzPlaylist)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const poll = () => api.getJobs().then(setJobs).catch(() => {})
    poll()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') poll()
    }, 1000)
    return () => clearInterval(id)
  }, [])

  const runSearch = useCallback(async (q, t) => {
    if (!q.trim()) return
    lastSearch.current = q
    lastSearchType.current = t
    setLoading(true)
    setError(null)
    try {
      setResults(await api.search(q, t))
    } catch (e) {
      setError(`Recherche impossible : ${e.message}`)
      setResults(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const onSubmit = (e) => {
    e.preventDefault()
    const searchType = type === 'weekly' ? 'songs' : type
    setType(searchType)
    runSearch(query, searchType)
  }

  const switchType = (t) => {
    setType(t)
    if (t !== 'weekly' && lastSearch.current && t !== lastSearchType.current) {
      runSearch(lastSearch.current, t)
    }
  }

  const startSong = async (song, quality, playlistId) => {
    try {
      await api.downloadSong({ ...song, quality, playlistId })
    } catch (e) {
      setError(`Téléchargement impossible : ${e.message}`)
    }
  }

  const startAlbum = async (album, quality, playlistId) => {
    try {
      await api.downloadAlbum(album.browseId, quality, playlistId)
    } catch (e) {
      setError(`Téléchargement impossible : ${e.message}`)
    }
  }

  const showCount = type !== 'weekly' && !loading && results?.length > 0

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row lg:items-start lg:gap-6 lg:p-6">
      <main className="min-w-0 flex-1 px-4 pt-4 pb-32 sm:px-6 sm:pt-6 lg:px-2 lg:py-4">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:gap-6">
          <Header musicDir={musicDir} dark={dark} onToggleDark={toggleDark} />

          <SearchForm
            query={query}
            onQueryChange={setQuery}
            onSubmit={onSubmit}
            disabled={loading || !query.trim()}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <TypeTabs value={type} onChange={switchType} showWeekly={listenbrainz} />
            {showCount && <ResultCount count={results.length} />}
          </div>

          {error && <ErrorAlert onDismiss={() => setError(null)}>{error}</ErrorAlert>}

          <div>
            {type === 'weekly' ? (
              <Weekly jobs={jobs} navidromePlaylist={listenbrainzPlaylist} />
            ) : (
              <Results
                results={results}
                type={type}
                loading={loading}
                onOpenSong={setOpenSong}
                onOpenAlbum={setOpenAlbum}
              />
            )}
          </div>
        </div>
      </main>

      <Downloads jobs={jobs} navidrome={navidrome} replaygain={replaygain} />

      {openSong && (
        <SongView
          song={openSong}
          navidrome={navidrome}
          onClose={() => setOpenSong(null)}
          onDownloadSong={startSong}
        />
      )}

      {openAlbum && (
        <AlbumView
          browseId={openAlbum}
          navidrome={navidrome}
          onClose={() => setOpenAlbum(null)}
          onDownloadAlbum={startAlbum}
          onDownloadSong={startSong}
        />
      )}

      <Toaster position="top-center" theme={dark ? 'dark' : 'light'} />
    </div>
  )
}
