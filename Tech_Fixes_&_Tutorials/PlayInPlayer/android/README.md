# Play in mpv — Android Edition

A mobile-friendly companion to the Windows setup: **sniffs `.m3u8` / `.mp4` / `.mpd` streams** in **Lemur Browser** or **Mises Browser**, launches **mpvKt**, **mpv-android**, or **MX Player** via Android `intent://` links, and offers **1-tap subtitle downloads** (English & Bangla).

---

## Step 1: Install the Apps on Android
1. **Browser (with Chrome extension support):**
   - **Lemur Browser** (Play Store) — best for local extension sideloading.
   - Or **Mises Browser** (Play Store).
2. **External Player:**
   - **mpvKt** (`live.mehiz.mpvkt`, recommended — modern Material UI on `libmpv`)
   - Or **mpv-android** (`is.xyz.mpv`)
   - Or **MX Player** (`com.mxtech.videoplayer.ad`)

---

## Step 2: Install the Extension on Your Phone
1. Copy **`play-in-mpv-android.zip`** from this folder to your phone's `Download/` folder.
2. Open **Lemur Browser** → menu → **Extensions** → enable **Developer mode**.
3. Load the unpacked folder (extract `play-in-mpv-android.zip` so `manifest.json` is inside it) **or**, if your browser asks for a `.crx` file:
   - On your PC, open `chrome://extensions` → **Pack extension** → select `android\extension` → copy the generated `.crx` to your phone and install it via **Install from local file (.crx)**.

---

## Step 3: Paste the Phone `mpv.conf` (for Bangla & Resume)
1. Open **mpvKt** or **mpv-android** → **Settings → Advanced → Edit `mpv.conf`**.
2. Paste the contents of [`mpv.conf`](./mpv.conf).
3. *(Optional, for sharp Bangla shaping with Kalpurush)* Copy `C:\Windows\Fonts\kalpurush.ttf` from your PC to your phone's `mpv` fonts folder (or select `Nirmala`/system Bengali font in mpv settings).

---

## Honest Limits on Android vs Windows
Android browsers cannot run a local PowerShell/`yt-dlp` companion script in the background, so a few differences apply:
- **Works 1-tap:** Stream sniffing (`.m3u8`/`.mp4`/`.mpd`), `MASTER` / resolution probe, `ENCRYPTED` detection, auto-pausing the tab, `intent://` handoff to `mpvKt` / `mpv-android` / `MX Player`, Watch History (last 10), and 1-tap subtitle downloads (prioritizes plain `.srt` from **OS-v3** & **Addic7ed** so you don't need to unzip!).
- **Subtitles:** Android `intent://` links from a browser can't reliably attach `Uri[]` subtitle arrays, so tap **`Subs`** → tap a subtitle to download it to `Download/`, then pick it inside **mpv → Subtitles → Open file**.
- **Strict `Referer`-locked CDNs:** Stock `mpv-android` ignores some custom `intent://` headers. Tap **`Hdr`** on a stream to copy `referrer=...` + `http-header-fields=Origin: ...` lines into `mpv.conf` if a host returns `403`.
- **Even simpler Android alternatives** (if you don't want a browser extension at all):
  - **CloudStream** (for movies/shows/anime — built-in player, automatic headers, auto-subtitles).
  - **1DM+ Browser** (built-in sniffer that passes headers directly to MX Player / mpv).
