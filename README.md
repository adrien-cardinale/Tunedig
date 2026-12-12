# Tunedig

Web UI to search YouTube Music (tracks or albums), download them as audio
files via **yt-dlp** and tag them automatically (ID3v2.3: title, artist, album,
album artist, track number, year, cover art) so they are correctly recognized
by **Navidrome**.

Files are stored as `Artist/Album/NN - Title.mp3` in the music folder
(defaults to `~/music`, configurable through the `MUSIC_DIR` environment
variable).

## Docker (recommended)

A multi-architecture image (`linux/amd64`, `linux/arm64`) is published on
GitHub Container Registry: `ghcr.io/adrien-cardinale/tunedig`.

```bash
docker compose pull
docker compose up -d
```

Open <http://localhost:8000>. Music is written to the volume mounted on
`/music` — edit `docker-compose.yml` to point it at the library scanned by
Navidrome (and uncomment `user:` so the files are owned by your user rather
than root).

To update to the latest release:

```bash
docker compose pull && docker compose up -d
```

To build the image from the repository instead, run
`docker compose up -d --build`. The local build gets the same image name, so
a later `docker compose pull` replaces it with the published image.

## Podman (Quadlet)

Systemd units for rootless Podman are in `quadlet/`.

```bash
mkdir -p ~/.config/containers/systemd
cp quadlet/tunedig.container ~/.config/containers/systemd/
cp .env.example ~/.config/containers/systemd/tunedig.env
systemctl --user daemon-reload
systemctl --user start tunedig
loginctl enable-linger "$USER"
```

Open <http://localhost:8000>. Music is written to `~/music`: edit `Volume=` in
`tunedig.container` to point it at the library scanned by Navidrome. In
rootless mode the files are owned by your user. In `tunedig.env`, write `$`
as is (the `$$` escape is for Docker Compose only).

The unit runs the published image `ghcr.io/adrien-cardinale/tunedig:latest`
with `AutoUpdate=registry`. To update to the latest release:

```bash
podman auto-update
```

Or enable the timer to check for updates daily:

```bash
systemctl --user enable --now podman-auto-update.timer
```

To build the image from the repository instead, run
`podman build -t localhost/tunedig:latest .`, set
`Image=localhost/tunedig:latest` in `tunedig.container` and remove
`AutoUpdate=registry`. With Podman ≥ 5.2, copy `quadlet/tunedig.build` too
and set `Image=tunedig.build` instead: systemd then builds the image from the
repository (path set in `File=`) before starting the container.

## Manual installation

Requirements: Python ≥ 3.10, Node ≥ 18, `ffmpeg` in the PATH. yt-dlp needs a
JavaScript runtime to solve YouTube's challenges: the `deno` pip package pulled
by `requirements.txt` provides one, as long as the virtualenv's `bin` is in the
PATH (activate it, or run through `.venv/bin/uvicorn` with `PATH=.venv/bin:$PATH`).
Optional: [`rsgain`](https://github.com/complexlogic/rsgain) in the PATH for
ReplayGain tags (Debian/Ubuntu: `apt install rsgain`).

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

cd ../frontend
npm install
```

### Development

```bash
# Terminal 1 — API (port 8000)
cd backend
MUSIC_DIR=~/music .venv/bin/uvicorn main:app --reload

# Terminal 2 — Frontend (port 5173, proxies /api to :8000)
cd frontend
npm run dev
```

Open <http://localhost:5173>.

### Production (without Docker)

```bash
cd frontend && npm run build
cd ../backend && MUSIC_DIR=/path/to/music .venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000
```

The backend then serves the built frontend (`frontend/dist`) directly on
<http://localhost:8000>.

## How it works

- **Search**: `ytmusicapi` queries YouTube Music (cleaner results than
  YouTube: real titles, artists, albums, years, cover art).
- **Quality**: clicking a thumbnail opens its detail view (track or album);
  that is where the quality dropdown lives — **Original** (Opus/M4A extracted
  without re-encoding, recommended) or MP3 320 / V0 / 192 / 128 kbps — along
  with the download button. The choice is shared and remembered. (The API also
  exposes `GET /api/formats/{videoId}` to list the streams available at the
  source.)
- **Download**: `yt-dlp` fetches the selected audio stream and converts it
  with ffmpeg if needed. An album is a single job that downloads each track
  sequentially; a failed track does not stop the others.
- **Tagging**: `mutagen` writes tags according to the container — ID3v2.3 for
  MP3, Vorbis comments for Opus/Ogg, MP4 atoms for M4A — with embedded 600×600
  cover art. For a single, the original album is looked up to retrieve the
  year and track number. Navidrome reads all three formats.
- **Progress**: the side panel shows real-time progress (polled every
  second).

## Navidrome scan

If the `NAVIDROME_URL`, `NAVIDROME_USER` and `NAVIDROME_PASS` environment
variables are set (see `.env.example`), a library scan is triggered
automatically through the Subsonic API (`/rest/startScan`) after each
successful download, and a ⟳ button in the Downloads panel lets you start one
manually. Otherwise, run a scan from Navidrome or wait for its automatic scan.

When Navidrome is configured, a playlist selector next to the download button
lets you pick a Navidrome playlist, or create a new one. Downloaded tracks are
added to it once the scan completes (album tracks in track order). The choice
is remembered between downloads, like the quality.

The target playlist must be editable by `NAVIDROME_USER`. Navidrome refuses
additions to a playlist owned by another user (unless `NAVIDROME_USER` is an
admin), to a smart playlist (`.nsp` file), and to a playlist imported from an
`.m3u` file with **Auto-import** enabled: that playlist is rewritten from the
file at each scan, so Navidrome blocks manual changes, even for admins. In all
these cases the Subsonic API answers "User is not authorized for the given
operation". To use such a playlist, open it in Navidrome, click *Edit* and
disable *Auto-import*; the playlist then stops following the file.

## ReplayGain

When [`rsgain`](https://github.com/complexlogic/rsgain) is in the PATH (it is
included in the Docker image), ReplayGain tags are computed at the end of each
download job. Only tags are written: the audio stays untouched. An album job
gets album gain and track gain; a single or a playlist gets track gain only.
Tracks already in the library are rescanned with the rest of the album job.

Navidrome applies these tags during playback: pick the ReplayGain mode (track
or album) in the player preferences.

The waveform button in the Downloads panel computes ReplayGain for the whole
library, one album per folder. It skips files that already have ReplayGain
tags. To recompute everything, call the API directly:

```bash
curl -X POST http://localhost:8000/api/replaygain/scan \
  -H 'Content-Type: application/json' -d '{"force": true}'
```

`GET /api/replaygain/scan` returns the state of the current pass. A Navidrome
scan is triggered when a pass succeeds.

Set `REPLAYGAIN=0` to disable the feature. Without `rsgain` in the PATH, it is
inactive.

## ListenBrainz Weekly Exploration

Every week, ListenBrainz generates a "Weekly Exploration" playlist of tracks
you have never listened to. Tunedig can download it automatically so you can
try the tracks in Navidrome, then decide track by track what to keep.

Set these environment variables (with Docker: copy `.env.example` to `.env`):

| Variable | Default | Description |
| --- | --- | --- |
| `LISTENBRAINZ_USER` | | Your ListenBrainz user name |
| `LISTENBRAINZ_TOKEN` | | Your user token: ListenBrainz profile page → *User token* |
| `LISTENBRAINZ_RETENTION_DAYS` | `0` | Delete undecided tracks after this many days (`0` = never) |
| `LISTENBRAINZ_CHECK_HOURS` | `6` | Interval between two checks for a new playlist |
| `LISTENBRAINZ_PLAYLIST_NAME` | `Weekly Exploration` | Name of the Navidrome playlist that receives the tracks |

When both the user and the token are set:

- A background task checks ListenBrainz 10 seconds after startup, then every
  `LISTENBRAINZ_CHECK_HOURS` hours. When a new Weekly Exploration playlist
  is available, each track is matched on YouTube Music and downloaded in the
  best quality, as a single job visible in the Downloads panel. A track that
  already appeared in a previous week is skipped.
- Tracks are stored in the regular `Artist/Album/NN - Title.ext` tree. A file
  that already existed in the library is left untouched and marked as
  "already present".
- The **Découverte** tab lists the playlists with their tracks. Click the
  heart to keep a track, or the bin to delete it: the file is removed
  immediately (no confirmation), along with its album and artist folders
  when they become empty, and a Navidrome scan is triggered. Tracks that
  were already present are never deleted; the bin only marks them as not
  kept. The **Synchroniser** button forces a check.
- Tracks in error or not found on YouTube Music show a retry button, and
  **Relancer les échecs** retries all of them at once.
- Undecided tracks stay until you decide, unless
  `LISTENBRAINZ_RETENTION_DAYS` is greater than 0: undecided tracks older
  than that are then deleted automatically.
- With Navidrome configured, the tracks are added through the Subsonic API
  to a single cumulative Navidrome playlist, week after week, once the scan
  completes. Its name comes from `LISTENBRAINZ_PLAYLIST_NAME` (default
  "Weekly Exploration"); it is created if missing. Deleted tracks, and
  already present tracks marked as not kept, are removed from it.
- With Navidrome configured, each downloaded track also shows a move button:
  it moves the track from the weekly playlist to another Navidrome playlist
  (existing or created on the spot) and marks it as kept.
- Without Navidrome, an `.m3u` playlist is written to
  `Playlists/<title> <YYYY-MM-DD>.m3u` in the music folder, one per week.
  Deleted tracks are removed from it.
- The state (processed playlists, decisions) is stored in
  `.tunedig/listenbrainz.json` inside the music folder.

## Releasing

Push a version tag:

```bash
git tag vX.Y.Z && git push origin vX.Y.Z
```

The `Release` GitHub Actions workflow then builds the image for `linux/amd64`
and `linux/arm64`, pushes it to `ghcr.io/adrien-cardinale/tunedig` with the
`X.Y.Z`, `X.Y` and `latest` tags, and creates a GitHub release with
generated notes.

## Disclaimer

This tool is intended for **personal, private use** (building your own
self-hosted music library). It is neither affiliated with nor endorsed by
YouTube, Google or Navidrome.

Downloading content may violate YouTube's Terms of Service and the copyright
law applicable in your country. You are solely responsible for how you use
this software and the files obtained with it; do not host a publicly
accessible instance and do not redistribute downloaded content. The software
is provided "as is", without warranty of any kind.

## License

[MIT](LICENSE)
