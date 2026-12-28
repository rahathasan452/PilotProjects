const titleInput = document.getElementById("titleInput");
const seasonInput = document.getElementById("seasonInput");
const episodeInput = document.getElementById("episodeInput");
const subsBtn = document.getElementById("subsBtn");
const pickerPanel = document.getElementById("pickerPanel");
const pickerStatus = document.getElementById("pickerStatus");
const matchList = document.getElementById("matchList");
const keywordSubBtn = document.getElementById("keywordSubBtn");
const subSection = document.getElementById("subSection");
const subSectionLabel = document.getElementById("subSectionLabel");
const allLangChk = document.getElementById("allLangChk");
const siteSubsInPicker = document.getElementById("siteSubsInPicker");
const subPickList = document.getElementById("subPickList");

const historyBtn = document.getElementById("historyBtn");
const historyPanel = document.getElementById("historyPanel");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const subLangSel = document.getElementById("subLangSel");
const subdlKeyInput = document.getElementById("subdlKeyInput");
const autoPauseChk = document.getElementById("autoPauseChk");

const pMpvKt = document.getElementById("pMpvKt");
const pMpv = document.getElementById("pMpv");
const pMx = document.getElementById("pMx");
const pAny = document.getElementById("pAny");

const playTopBtn = document.getElementById("playTopBtn");
const playPageBtn = document.getElementById("playPageBtn");
const streamCountLbl = document.getElementById("streamCountLbl");
const sortBestBtn = document.getElementById("sortBestBtn");
const sortNewBtn = document.getElementById("sortNewBtn");
const clearStreamsBtn = document.getElementById("clearStreamsBtn");
const streamList = document.getElementById("streamList");
const statusDot = document.getElementById("statusDot");
const siteSubBadge = document.getElementById("siteSubBadge");
const statusLbl = document.getElementById("statusLbl");
const intentLink = document.getElementById("intentLink");

const PLAYER_PACKAGES = {
  mpvkt: "live.mehiz.mpvkt",
  mpv: "is.xyz.mpv",
  mx: "com.mxtech.videoplayer.ad",
  any: ""
};

const PLAYER_LABELS = {
  mpvkt: "mpvKt",
  mpv: "mpv",
  mx: "MX Player",
  any: "Player"
};

const LANG2_MAP = {
  eng: "en", ben: "bn", hin: "hi", spa: "es",
  ara: "ar", jpn: "ja", kor: "ko", fre: "fr"
};

let selectedPlayer = "mpvkt";
let sortMode = "best";
let showHiddenClips = false;
let activeTab = null;
let tabState = { streams: [], subs: [] };
let domStreams = [];
let activeMatch = null;
let isKeywordMode = false;
let cachedMatchSubs = [];
let searchSeq = 0;
let subSeq = 0;
const probedCache = new Map();

function buildAndroidIntentUri(streamUrl, opts = {}) {
  let scheme = "https";
  let noScheme = streamUrl || "";
  const m = noScheme.match(/^(https?):\/\/(.*)$/i);
  if (m) {
    scheme = m[1].toLowerCase();
    noScheme = m[2];
  }

  const pkg = opts.packageName || "";
  const title = (opts.title || "").trim();
  const referer = (opts.referer || "").trim();
  const origin = (opts.origin || "").trim();
  const playerKey = opts.playerKey || "mpvkt";

  const parts = [
    `scheme=${scheme}`,
    "action=android.intent.action.VIEW",
    "type=video/*"
  ];
  if (pkg) parts.push(`package=${pkg}`);
  if (title) parts.push(`S.title=${encodeURIComponent(title)}`);

  // Best-effort headers for players that inspect string extras (mpvKt / forks / MX)
  if (referer) {
    const hdrLine = origin ? `Referer: ${referer}\\nOrigin: ${origin}` : `Referer: ${referer}`;
    if (playerKey === "mx") {
      parts.push(`S.Referer=${encodeURIComponent(referer)}`);
    } else {
      parts.push(`S.http-header-fields=${encodeURIComponent(hdrLine)}`);
    }
  }

  return `intent://${noScheme}#Intent;${parts.join(";")};end`;
}

function getWantedLangs() {
  const val = subLangSel.value;
  return val === "dual" ? ["ben", "eng"] : [val];
}

function parseTabTitle(raw) {
  let t = (raw || "").trim();
  let season = "";
  let episode = "";

  t = t.replace(/^\(\d+\)\s*/, "");
  t = t.replace(/\s+[\|\-\u2013\u2014]\s+[^\|\-\u2013\u2014]{2,40}$/, "");

  const seMatch = t.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
  const fullSeMatch = t.match(/\bSeason\s+(\d{1,2})\s*(?:Episode|Ep\.?)\s*(\d{1,3})\b/i);
  const epOnlyMatch = t.match(/\b(?:Episode|Ep\.?)\s*(\d{1,3})\b/i);
  if (seMatch) {
    season = String(parseInt(seMatch[1], 10));
    episode = String(parseInt(seMatch[2], 10));
    t = t.replace(/\bS\d{1,2}\s*E\d{1,3}\b.*$/i, "");
  } else if (fullSeMatch) {
    season = String(parseInt(fullSeMatch[1], 10));
    episode = String(parseInt(fullSeMatch[2], 10));
    t = t.replace(/\bSeason\s+\d{1,2}\s*(?:Episode|Ep\.?)\s*\d{1,3}\b.*$/i, "");
  } else if (epOnlyMatch) {
    episode = String(parseInt(epOnlyMatch[1], 10));
    t = t.replace(/\b(?:Episode|Ep\.?)\s*\d{1,3}\b.*$/i, "");
  }

  t = t.replace(/^\s*watch\s+/i, "");
  t = t.replace(/\b(full\s+movie|online\s+free|watch\s+online|free\s+streaming|subtitles?|eng\s+sub|english|indonesian|multi\s*sub|subbed|dubbed|online|free|hd|fhd|uhd|4k|1080p|720p|480p)\b/gi, "");
  t = t.replace(/\s{2,}/g, " ").replace(/[\|\-\u2013\u2014:]+$/, "").trim();
  return { title: t, season, episode };
}

function setPlayerUI(key) {
  selectedPlayer = PLAYER_PACKAGES.hasOwnProperty(key) ? key : "mpvkt";
  pMpvKt.classList.toggle("active", selectedPlayer === "mpvkt");
  pMpv.classList.toggle("active", selectedPlayer === "mpv");
  pMx.classList.toggle("active", selectedPlayer === "mx");
  pAny.classList.toggle("active", selectedPlayer === "any");
  renderStreams();
}

function setSortUI(mode) {
  sortMode = mode === "newest" ? "newest" : "best";
  sortBestBtn.classList.toggle("active", sortMode === "best");
  sortNewBtn.classList.toggle("active", sortMode === "newest");
}

function formatSize(bytes) {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatAge(ts) {
  if (!ts) return "";
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 5) return "now";
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h`;
}

function shortHost(url) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 26 ? u.pathname.slice(0, 26) + "..." : u.pathname);
  } catch {
    return (url || "").slice(0, 40);
  }
}

async function pauseBrowserTabMedia() {
  if (!autoPauseChk.checked || !activeTab || !chrome.scripting) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id, allFrames: true },
      func: () => {
        document.querySelectorAll("video, audio").forEach((el) => {
          try { el.pause(); } catch {}
        });
      }
    });
  } catch {}
}

async function saveHistoryEntry(entry) {
  if (!entry || !entry.url) return;
  try {
    const data = await chrome.storage.local.get({ watchHistory: [] });
    const list = Array.isArray(data.watchHistory) ? data.watchHistory : [];
    const filtered = list.filter((i) => i && i.url !== entry.url);
    filtered.unshift({
      url: entry.url,
      referer: entry.referer || "",
      origin: entry.origin || "",
      title: entry.title || entry.url,
      ts: Date.now()
    });
    await chrome.storage.local.set({ watchHistory: filtered.slice(0, 10) });
  } catch {}
}

async function launchStream(stream, opts = {}) {
  await pauseBrowserTabMedia();

  const referer = opts.isPage ? "" : (stream.referer || (activeTab && activeTab.url ? activeTab.url : ""));
  let origin = opts.isPage ? "" : (stream.origin || "");
  if (!opts.isPage && !origin && referer) {
    try { origin = new URL(referer).origin; } catch {}
  }
  const titleVal = (opts.title !== undefined ? opts.title : titleInput.value).trim();

  const intentUri = buildAndroidIntentUri(stream.url, {
    packageName: PLAYER_PACKAGES[selectedPlayer] || "",
    playerKey: selectedPlayer,
    title: titleVal,
    referer,
    origin
  });

  await saveHistoryEntry({ url: stream.url, referer, origin, title: titleVal || stream.url });

  // Try clicking a hidden anchor in the active tab first (most reliable for Android intent:// handoff)
  let triggered = false;
  if (activeTab && activeTab.id && chrome.scripting) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTab.id, allFrames: false },
        func: (uri) => {
          const a = document.createElement("a");
          a.href = uri;
          a.style.display = "none";
          document.documentElement.appendChild(a);
          a.click();
          setTimeout(() => { try { a.remove(); } catch {} }, 600);
        },
        args: [intentUri]
      });
      triggered = true;
    } catch {}
  }

  if (!triggered) {
    try {
      intentLink.href = intentUri;
      intentLink.click();
      triggered = true;
    } catch {}
  }

  if (!triggered) {
    try {
      await chrome.tabs.create({ url: intentUri });
    } catch {}
  }

  statusLbl.textContent = `Opening in ${PLAYER_LABELS[selectedPlayer]}...`;
}

function getAllStreamsMerged() {
  const map = new Map();
  for (const s of (tabState.streams || [])) {
    if (s && s.url) map.set(s.url, s);
  }
  for (const ds of domStreams) {
    if (ds && ds.url && !map.has(ds.url)) map.set(ds.url, ds);
  }
  const list = Array.from(map.values());
  if (sortMode === "newest") {
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.score || 0) - (a.score || 0));
  } else {
    list.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.ts || 0) - (a.ts || 0));
  }
  return list;
}

function getTopStream() {
  const all = getAllStreamsMerged();
  const main = all.filter((s) => !s.isAudio && !s.isJunk);
  return main.length > 0 ? main[0] : (all[0] || null);
}

function renderStreams() {
  const all = getAllStreamsMerged();
  const mainStreams = all.filter((s) => !s.isAudio && !s.isJunk);
  const hiddenStreams = all.filter((s) => s.isAudio || s.isJunk);
  const visible = mainStreams.length > 0
    ? (showHiddenClips ? mainStreams.concat(hiddenStreams) : mainStreams)
    : all;

  streamCountLbl.textContent = mainStreams.length > 0
    ? `Detected streams (${mainStreams.length}${hiddenStreams.length > 0 ? ` +${hiddenStreams.length}` : ""})`
    : `Detected streams (${all.length})`;
  statusDot.classList.toggle("active", all.length > 0);
  siteSubBadge.style.display = tabState.subs && tabState.subs.length > 0 ? "inline-block" : "none";

  const label = PLAYER_LABELS[selectedPlayer];
  playPageBtn.disabled = !(activeTab && activeTab.url && /^https?:\/\//i.test(activeTab.url));

  if (all.length === 0) {
    playTopBtn.disabled = true;
    playTopBtn.textContent = "Waiting for video stream...";
    streamList.innerHTML = `<div class="empty">Tap <b>Play</b> on the video page to detect<br><code>.m3u8</code> / video streams automatically.</div>`;
    return;
  }

  playTopBtn.disabled = false;
  playTopBtn.textContent = `\u25B6 Play in ${label}`;
  streamList.innerHTML = "";

  visible.forEach((s, idx) => {
    const item = document.createElement("div");
    item.className = "stream-item" + (idx === 0 && !s.isAudio && !s.isJunk ? " top" : "");

    const badges = document.createElement("div");
    badges.className = "badges";
    const kind = s.kind || (/master\.m3u8/i.test(s.url) ? "MASTER" : (/\.m3u8/i.test(s.url) ? "HLS" : "VIDEO"));
    const probed = probedCache.get(s.url);

    const kBadge = document.createElement("span");
    const kCls = kind === "MASTER" ? "badge-master" : (kind === "HLS" || kind === "DASH" ? "badge-hls" : "badge-size");
    kBadge.className = `badge ${kCls}`;
    if (probed && probed.state === "done" && probed.heights.length > 0) {
      kBadge.textContent = `${kind} \u00B7 ${probed.heights.slice(0, 3).map((h) => `${h}p`).join("/")}`;
    } else {
      kBadge.textContent = s.quality && !kind.includes(s.quality) ? `${kind} ${s.quality}` : kind;
    }
    badges.appendChild(kBadge);

    if (probed && probed.state === "done" && probed.hasSubs) {
      const sb = document.createElement("span");
      sb.className = "badge badge-subs";
      sb.textContent = "+HLS Subs";
      badges.appendChild(sb);
    }
    if (probed && probed.state === "encrypted") {
      const eb = document.createElement("span");
      eb.className = "badge badge-warn";
      eb.textContent = "ENCRYPTED";
      badges.appendChild(eb);
    }
    if (s.sizeBytes > 0) {
      const sz = document.createElement("span");
      sz.className = "badge badge-size";
      sz.textContent = formatSize(s.sizeBytes);
      badges.appendChild(sz);
    }
    if (s.ts && (Date.now() - s.ts) < 45000) {
      const nw = document.createElement("span");
      nw.className = "badge badge-new";
      nw.textContent = "NEW";
      badges.appendChild(nw);
    }
    if (s.isAudio) {
      const wb = document.createElement("span");
      wb.className = "badge badge-warn";
      wb.textContent = "AUDIO";
      badges.appendChild(wb);
    } else if (s.isJunk) {
      const wb = document.createElement("span");
      wb.className = "badge badge-warn";
      wb.textContent = "CLIP";
      badges.appendChild(wb);
    }
    if (s.ts) {
      const age = document.createElement("span");
      age.className = "stream-age";
      age.textContent = formatAge(s.ts);
      badges.appendChild(age);
    }

    const urlDiv = document.createElement("div");
    urlDiv.className = "stream-url";
    urlDiv.textContent = shortHost(s.url);
    urlDiv.title = s.url;

    const meta = document.createElement("div");
    meta.className = "stream-meta";

    const refSpan = document.createElement("span");
    refSpan.className = "stream-ref";
    let refHost = "no referer";
    if (s.referer) {
      try { refHost = "ref: " + new URL(s.referer).hostname; } catch { refHost = s.referer; }
    }
    refSpan.textContent = refHost;

    const btns = document.createElement("div");
    btns.className = "mini-btns";

    const hdrBtn = document.createElement("button");
    hdrBtn.type = "button";
    hdrBtn.className = "mini-btn";
    hdrBtn.textContent = "Hdr";
    hdrBtn.title = "Copy mpv.conf Referer/Origin header lines";
    hdrBtn.addEventListener("click", async () => {
      const ref = s.referer || (activeTab && activeTab.url ? activeTab.url : "");
      let ori = s.origin || "";
      if (!ori && ref) {
        try { ori = new URL(ref).origin; } catch {}
      }
      const lines = [];
      if (ref) lines.push(`referrer=${ref}`);
      if (ori) lines.push(`http-header-fields=Origin: ${ori}`);
      const txt = lines.join("\n") || s.url;
      try {
        await navigator.clipboard.writeText(txt);
        hdrBtn.textContent = "OK!";
        statusLbl.textContent = "Copied mpv.conf header lines!";
        setTimeout(() => { hdrBtn.textContent = "Hdr"; }, 1200);
      } catch {
        statusLbl.textContent = "Copy failed.";
      }
    });

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "mini-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(s.url);
        copyBtn.textContent = "OK!";
        statusLbl.textContent = "Copied stream URL!";
        setTimeout(() => { copyBtn.textContent = "Copy"; }, 1200);
      } catch {
        statusLbl.textContent = "Copy failed.";
      }
    });

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "mini-btn play";
    playBtn.textContent = "\u25B6";
    playBtn.addEventListener("click", () => launchStream(s));

    btns.appendChild(hdrBtn);
    btns.appendChild(copyBtn);
    btns.appendChild(playBtn);
    meta.appendChild(refSpan);
    meta.appendChild(btns);

    item.appendChild(badges);
    item.appendChild(urlDiv);
    item.appendChild(meta);
    streamList.appendChild(item);
  });

  if (mainStreams.length > 0 && hiddenStreams.length > 0) {
    const tBtn = document.createElement("button");
    tBtn.type = "button";
    tBtn.className = "hidden-toggle";
    tBtn.textContent = showHiddenClips
      ? `Hide audio / clips (${hiddenStreams.length})`
      : `Show hidden audio / clips (${hiddenStreams.length})`;
    tBtn.addEventListener("click", () => {
      showHiddenClips = !showHiddenClips;
      renderStreams();
    });
    streamList.appendChild(tBtn);
  }

  visible
    .filter((s) => !s.isAudio && !s.isJunk && /\.m3u8/i.test(s.url))
    .slice(0, 3)
    .forEach((s) => probeMasterPlaylist(s));
}

async function probeMasterPlaylist(stream) {
  if (!stream || !stream.url || probedCache.has(stream.url)) return;
  probedCache.set(stream.url, { state: "pending", heights: [], hasSubs: false });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const resp = await fetch(stream.url, { signal: ctrl.signal });
    if (!resp.ok) {
      probedCache.set(stream.url, { state: "fail", heights: [], hasSubs: false });
      return;
    }
    const text = await resp.text();
    if (!text.trimStart().startsWith("#EXTM3U")) {
      probedCache.set(stream.url, { state: "encrypted", heights: [], hasSubs: false });
      renderStreams();
      return;
    }
    const set = new Set();
    for (const m of text.matchAll(/RESOLUTION=\d+x(\d+)/gi)) {
      const h = parseInt(m[1], 10);
      if (Number.isFinite(h) && h > 0) set.add(h);
    }
    const heights = Array.from(set).sort((a, b) => b - a);
    const hasSubs = /#EXT-X-MEDIA:[^\r\n]*TYPE=SUBTITLES/i.test(text);
    probedCache.set(stream.url, { state: "done", heights, hasSubs });
    if (heights.length > 0 || hasSubs) renderStreams();
  } catch {
    probedCache.set(stream.url, { state: "fail", heights: [], hasSubs: false });
  } finally {
    clearTimeout(timer);
  }
}

async function scanDomVideos() {
  if (!activeTab || !chrome.scripting) return;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id, allFrames: true },
      func: () => {
        const found = [];
        const add = (src) => {
          if (!src || !/^https?:\/\//i.test(src)) return;
          found.push({ url: src, referer: location.href, origin: location.origin });
        };
        document.querySelectorAll("video").forEach((v) => {
          add(v.currentSrc || v.src);
          v.querySelectorAll("source").forEach((s) => add(s.src));
        });
        return found;
      }
    });
    const collected = [];
    const seen = new Set();
    for (const r of (results || [])) {
      for (const item of (r && Array.isArray(r.result) ? r.result : [])) {
        if (!item.url || seen.has(item.url) || /googlevideo\.com\/videoplayback/i.test(item.url)) continue;
        seen.add(item.url);
        collected.push({
          url: item.url,
          referer: item.referer || "",
          origin: item.origin || "",
          kind: /\.m3u8/i.test(item.url) ? "HLS" : (/\.mpd/i.test(item.url) ? "DASH" : "MP4"),
          quality: "",
          sizeBytes: 0,
          isAudio: false,
          isJunk: /(\/intro|\/trailer|\/teaser|\/promo)/i.test(item.url),
          score: /\.m3u8/i.test(item.url) ? 70 : 25,
          ts: Date.now()
        });
      }
    }
    domStreams = collected;
    if (collected.length > 0) renderStreams();
  } catch {}
}

async function triggerSubtitleDownload(url, suggestedName) {
  const safeName = (suggestedName || "subtitle.srt").replace(/[\\/:*?"<>|]/g, "_");
  try {
    if (chrome.downloads && chrome.downloads.download) {
      await chrome.downloads.download({ url, filename: safeName, saveAs: false });
      statusLbl.textContent = `Downloaded ${safeName} (pick in mpv Subtitles).`;
      return;
    }
  } catch {}
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = safeName;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { a.remove(); } catch {} }, 400);
    statusLbl.textContent = `Opened subtitle download: ${safeName}`;
  } catch {
    statusLbl.textContent = "Subtitle download failed.";
  }
}

function renderSiteSubsInPicker() {
  siteSubsInPicker.innerHTML = "";
  const subs = tabState.subs || [];
  subs.slice(0, 4).forEach((s, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    btn.style.borderColor = "#166534";
    btn.style.color = "#86efac";
    const ext = /\.vtt(\?|$)/i.test(s.url) ? ".vtt" : ".srt";
    btn.textContent = `[Site Sub #${i + 1}] ${shortHost(s.url)}`;
    btn.addEventListener("click", () => {
      triggerSubtitleDownload(s.url, `site_sub_${i + 1}${ext}`);
    });
    siteSubsInPicker.appendChild(btn);
  });
}

function renderSubPickList() {
  renderSiteSubsInPicker();
  subPickList.innerHTML = "";
  if (!activeMatch && !isKeywordMode) return;

  const wanted = getWantedLangs();
  const wanted2 = wanted.map((l) => LANG2_MAP[l] || l);
  const filtered = allLangChk.checked
    ? cachedMatchSubs
    : cachedMatchSubs.filter((s) => wanted.includes(s.lang) || wanted2.includes(s.lang2));

  // Prioritize plain .srt (OS-v3, Addic7ed) on Android so no unzipping is needed!
  const shown = filtered.slice(0, 40);
  if (shown.length === 0) {
    subPickList.innerHTML = `<div class="picker-msg">No ${wanted.join("/")} subs found. Try "All langs" or "Search by name (rare)".</div>`;
    subSectionLabel.textContent = "2. Tap subtitle to download (0)";
    return;
  }
  subSectionLabel.textContent = `2. Tap subtitle to download (${shown.length})`;

  shown.forEach((sub, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    const extNote = sub.isZip ? " [ZIP]" : (sub.isGz ? " [GZ]" : " [.srt]");
    const txt = `[${sub.source}] [${sub.lang}]${extNote} ${sub.name}`;
    btn.textContent = txt;
    btn.title = txt;
    btn.addEventListener("click", () => {
      const base = (activeMatch ? activeMatch.name : (titleInput.value.trim() || "sub")).replace(/\s+/g, "_");
      const ext = sub.isZip ? ".zip" : (sub.isGz ? ".srt.gz" : ".srt");
      triggerSubtitleDownload(sub.url, `${base}_${sub.lang}_${idx + 1}${ext}`);
    });
    subPickList.appendChild(btn);
  });
}

async function fetchOsV3(match, sNum, eNum) {
  try {
    const url = match.type === "series"
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${match.id}:${sNum}:${eNum}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${match.id}.json`;
    const r = await fetch(url);
    if (!r.ok) return [];
    const data = await r.json();
    return (Array.isArray(data.subtitles) ? data.subtitles : [])
      .filter((s) => s && s.url)
      .map((s) => ({
        source: "OS-v3", lang: (s.lang || "und").toLowerCase(), lang2: "",
        name: `ID ${s.id}`, downloads: 0, url: s.url, isZip: false, isGz: false, priority: 0
      }));
  } catch { return []; }
}

async function fetchGestdown(showName, sNum, eNum, lang3) {
  try {
    const lang2 = LANG2_MAP[lang3] || "en";
    const sr = await fetch(`https://api.gestdown.info/shows/search/${encodeURIComponent(showName)}`);
    if (!sr.ok) return [];
    const sd = await sr.json();
    const show = sd && Array.isArray(sd.shows) && sd.shows[0];
    if (!show || !show.id) return [];
    const gr = await fetch(`https://api.gestdown.info/subtitles/get/${show.id}/${sNum}/${eNum}/${lang2}`);
    if (!gr.ok) return [];
    const gd = await gr.json();
    return (Array.isArray(gd.matchingSubtitles) ? gd.matchingSubtitles : [])
      .filter((s) => s && s.subtitleId)
      .map((s) => ({
        source: "Addic7ed", lang: lang3, lang2,
        name: s.version || s.release || show.name,
        downloads: parseInt(s.downloadCount, 10) || 0,
        url: `https://api.gestdown.info/subtitles/download/${s.subtitleId}`,
        isZip: false, isGz: false, priority: 0
      }));
  } catch { return []; }
}

async function fetchOsRest(url) {
  try {
    const r = await fetch(url, { headers: { "X-User-Agent": "TemporaryUserAgent" } });
    if (!r.ok) return [];
    const arr = await r.json();
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((s) => s && s.SubDownloadLink)
      .sort((a, b) => (parseInt(b.SubDownloadsCnt, 10) || 0) - (parseInt(a.SubDownloadsCnt, 10) || 0))
      .map((s) => ({
        source: "OS", lang: (s.SubLanguageID || "und").toLowerCase(),
        lang2: (s.ISO639 || "").toLowerCase(),
        name: s.SubFileName || `ID ${s.IDSubtitleFile}`,
        downloads: parseInt(s.SubDownloadsCnt, 10) || 0,
        url: s.SubDownloadLink, isZip: false, isGz: true, priority: 2
      }));
  } catch { return []; }
}

async function fetchYifyYts(imdbId, wantLangs, includeAll) {
  const tryPage = async (name, pageUrl, zipPrefix) => {
    try {
      const r = await fetch(pageUrl);
      if (!r.ok) return [];
      const html = await r.text();
      const rows = html.match(/<tr[^>]*data-id="\d+"[^>]*>[\s\S]*?<\/tr>/g) || [];
      const out = [];
      for (const row of rows) {
        const lm = row.match(/sub-lang">\s*([^<]+?)\s*</i);
        const hm = row.match(/href="\/subtitles\/([^"]+)"/i);
        if (!lm || !hm) continue;
        const rl = lm[1].trim().toLowerCase();
        let l3 = "";
        if (rl === "bengali" || rl === "bangla") l3 = "ben";
        else if (rl === "english") l3 = "eng";
        else if (rl === "hindi") l3 = "hin";
        else if (rl === "spanish") l3 = "spa";
        else if (rl === "arabic") l3 = "ara";
        else if (rl === "japanese") l3 = "jpn";
        else if (rl === "korean") l3 = "kor";
        else if (rl === "french") l3 = "fre";
        else if (!includeAll) continue;
        else l3 = rl.slice(0, 3);
        if (!includeAll && !wantLangs.includes(l3)) continue;
        const slug = hm[1];
        const rm = row.match(/rating-cell[^>]*>\s*<span[^>]*>\s*(-?\d+)\s*</i);
        out.push({
          source: name, lang: l3, lang2: LANG2_MAP[l3] || "",
          name: slug, downloads: rm ? parseInt(rm[1], 10) : 0,
          url: `${zipPrefix}${slug}.zip`, isZip: true, isGz: false, priority: 1
        });
      }
      out.sort((a, b) => b.downloads - a.downloads);
      return out.slice(0, 20);
    } catch { return []; }
  };
  const y = await tryPage("YIFY", `https://yifysubtitles.ch/movie-imdb/${imdbId}`, "https://yifysubtitles.ch/subtitle/");
  if (y.length > 0) return y;
  return await tryPage("YTS", `https://yts-subs.com/movie-imdb/${imdbId}`, "https://subtitles.yts-subs.com/subtitles/");
}

async function fetchSubdl(apiKey, match, sNum, eNum, wantLangs, includeAll) {
  if (!apiKey) return [];
  try {
    const type = match.type === "series" ? "tv" : "movie";
    let qs = `api_key=${encodeURIComponent(apiKey)}&imdb_id=${encodeURIComponent(match.id)}&type=${type}`;
    if (!includeAll && wantLangs.length > 0) {
      qs += `&languages=${encodeURIComponent(wantLangs.map((l) => (LANG2_MAP[l] || "en").toUpper()).join(","))}`;
    }
    if (type === "tv") qs += `&season_number=${sNum}&episode_number=${eNum}`;
    const r = await fetch(`https://api.subdl.com/api/v1/subtitles?${qs}`);
    if (!r.ok) return [];
    const data = await r.json();
    const rev = { en: "eng", bn: "ben", hi: "hin", es: "spa", ar: "ara", ja: "jpn", ko: "kor", fr: "fre" };
    return (Array.isArray(data.subtitles) ? data.subtitles : [])
      .filter((s) => s && s.url)
      .slice(0, 20)
      .map((s) => {
        const l2 = (s.language || "en").toLowerCase().slice(0, 2);
        return {
          source: "SubDL", lang: rev[l2] || l2, lang2: l2,
          name: s.release_name || s.name || "SubDL",
          downloads: 0,
          url: /^https?:\/\//i.test(s.url) ? s.url : `https://dl.subdl.com${s.url}`,
          isZip: true, isGz: false, priority: 1
        };
      });
  } catch { return []; }
}

async function fetchSubsForMatch(match) {
  const mySeq = ++subSeq;
  activeMatch = match;
  isKeywordMode = false;
  subSection.style.display = "block";
  subPickList.innerHTML = `<div class="picker-msg">Searching subtitle providers...</div>`;
  cachedMatchSubs = [];

  const s = parseInt(seasonInput.value, 10);
  const e = parseInt(episodeInput.value, 10);
  const sNum = Number.isFinite(s) && s > 0 ? s : 1;
  const eNum = Number.isFinite(e) && e > 0 ? e : 1;
  const numId = String(match.id || "").replace(/^tt/i, "");
  const wantLangs = getWantedLangs();
  const includeAll = allLangChk.checked;
  const subdlKey = subdlKeyInput.value.trim();

  const tasks = [fetchOsV3(match, sNum, eNum)];
  if (subdlKey) tasks.push(fetchSubdl(subdlKey, match, sNum, eNum, wantLangs, includeAll));
  if (match.type === "movie") tasks.push(fetchYifyYts(match.id, wantLangs, includeAll));

  if (includeAll) {
    tasks.push(fetchOsRest(match.type === "series"
      ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}`
      : `https://rest.opensubtitles.org/search/imdbid-${numId}`));
  } else {
    wantLangs.forEach((l) => {
      tasks.push(fetchOsRest(match.type === "series"
        ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}/sublanguageid-${l}`
        : `https://rest.opensubtitles.org/search/imdbid-${numId}/sublanguageid-${l}`));
      if (match.type === "series") tasks.push(fetchGestdown(match.name, sNum, eNum, l));
    });
  }

  const parts = await Promise.all(tasks);
  if (mySeq !== subSeq) return;
  const merged = [].concat(...parts);
  merged.sort((a, b) => a.priority - b.priority || b.downloads - a.downloads);
  const seen = new Set();
  cachedMatchSubs = merged.filter((x) => {
    if (seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  });
  renderSubPickList();
}

async function searchKeywordSubtitles() {
  const mySeq = ++subSeq;
  const q = titleInput.value.trim();
  if (!q) return;
  activeMatch = null;
  isKeywordMode = true;
  subSection.style.display = "block";
  subPickList.innerHTML = `<div class="picker-msg">Searching OpenSubtitles by keyword...</div>`;
  const wantLangs = getWantedLangs();
  const tasks = allLangChk.checked
    ? [fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}`)]
    : wantLangs.map((l) => fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}/sublanguageid-${l}`));
  const parts = await Promise.all(tasks);
  if (mySeq !== subSeq) return;
  cachedMatchSubs = [].concat(...parts);
  renderSubPickList();
}

async function searchMatches() {
  const mySeq = ++searchSeq;
  const q = titleInput.value.trim();
  if (!q) {
    matchList.innerHTML = `<div class="picker-msg">Enter a title above first.</div>`;
    subSection.style.display = "none";
    return;
  }
  const enc = encodeURIComponent(q);
  matchList.innerHTML = `<div class="picker-msg">Searching IMDb + Cinemeta + TVMaze...</div>`;
  subSection.style.display = "none";
  pickerStatus.textContent = "";

  const imdbP = fetch(`https://v3.sg.media-imdb.com/suggestion/x/${enc}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => ((d && d.d) || []).filter((x) => x && /^tt\d+$/i.test(x.id)).slice(0, 8)
      .map((x) => ({
        id: x.id,
        type: /^(tvseries|tvminiseries|tvepisode)$/i.test(x.qid || "") ? "series" : "movie",
        name: x.l || "", year: x.y ? String(x.y) : ""
      }))).catch(() => []);

  const cinP = Promise.all(["movie", "series"].map((type) =>
    fetch(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${enc}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => ((d && d.metas) || []).slice(0, 6).filter((m) => m && m.id)
        .map((m) => ({ id: m.id, type, name: m.name || "", year: m.releaseInfo || "" })))
      .catch(() => [])
  )).then((arrs) => [].concat(...arrs));

  const tvP = fetch(`https://api.tvmaze.com/search/shows?q=${enc}`)
    .then((r) => (r.ok ? r.json() : []))
    .then((arr) => (Array.isArray(arr) ? arr : [])
      .map((e) => e && e.show)
      .filter((sh) => sh && sh.externals && /^tt\d+$/i.test(sh.externals.imdb || ""))
      .slice(0, 6)
      .map((sh) => ({ id: sh.externals.imdb, type: "series", name: sh.name || "", year: (sh.premiered || "").slice(0, 4) })))
    .catch(() => []);

  const [a, b, c] = await Promise.all([imdbP, cinP, tvP]);
  if (mySeq !== searchSeq) return;
  const seen = new Set();
  const deduped = [];
  for (const item of [].concat(a, b, c)) {
    const k = item.id.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(item);
  }

  if (deduped.length === 0) {
    matchList.innerHTML = `<div class="picker-msg">No matches found. Try "Search by name (rare)".</div>`;
    return;
  }
  pickerStatus.textContent = `${deduped.length} found`;
  matchList.innerHTML = "";
  deduped.slice(0, 14).forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    btn.textContent = `[${m.type === "series" ? "Series" : "Movie"}] ${m.name}${m.year ? ` (${m.year})` : ""}`;
    btn.addEventListener("click", () => {
      matchList.querySelectorAll(".picker-item").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
      fetchSubsForMatch(m);
    });
    matchList.appendChild(btn);
  });
}

async function renderHistory() {
  const data = await chrome.storage.local.get({ watchHistory: [] });
  const list = Array.isArray(data.watchHistory) ? data.watchHistory : [];
  historyList.innerHTML = "";
  if (list.length === 0) {
    historyList.innerHTML = `<div class="picker-msg">No recent videos yet.</div>`;
    return;
  }
  list.forEach((h) => {
    const row = document.createElement("div");
    row.className = "history-item";
    const info = document.createElement("div");
    info.className = "history-info";
    const t = document.createElement("div");
    t.className = "history-title";
    t.textContent = h.title || shortHost(h.url);
    const m = document.createElement("div");
    m.className = "history-meta";
    m.textContent = `${shortHost(h.url)} \u00B7 ${formatAge(h.ts)}`;
    info.appendChild(t);
    info.appendChild(m);
    const pb = document.createElement("button");
    pb.type = "button";
    pb.className = "mini-btn play";
    pb.textContent = "\u25B6";
    pb.addEventListener("click", () => launchStream({ url: h.url, referer: h.referer || "", origin: h.origin || "" }, { title: h.title || "" }));
    row.appendChild(info);
    row.appendChild(pb);
    historyList.appendChild(row);
  });
}

function togglePanel(target, btn) {
  const panels = [
    [pickerPanel, subsBtn],
    [settingsPanel, settingsBtn],
    [historyPanel, historyBtn]
  ];
  const willOpen = !target.classList.contains("open");
  panels.forEach(([p, b]) => {
    p.classList.remove("open");
    b.classList.remove("active");
  });
  if (willOpen) {
    target.classList.add("open");
    btn.classList.add("active");
  }
  return willOpen;
}

async function init() {
  const prefs = await chrome.storage.local.get({
    player: "mpvkt",
    sortMode: "best",
    subLang: "dual",
    autoPause: true,
    subdlKey: ""
  });
  subLangSel.value = prefs.subLang;
  autoPauseChk.checked = prefs.autoPause;
  subdlKeyInput.value = prefs.subdlKey || "";
  setSortUI(prefs.sortMode);
  setPlayerUI(prefs.player);

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tabs && tabs[0] ? tabs[0] : null;
  if (!activeTab) return;

  const parsed = parseTabTitle(activeTab.title || "");
  titleInput.value = parsed.title;
  if (parsed.season) seasonInput.value = parsed.season;
  if (parsed.episode) episodeInput.value = parsed.episode;

  const key = `tab_${activeTab.id}`;
  const data = await chrome.storage.session.get(key);
  tabState = data[key] || { streams: [], subs: [] };
  renderStreams();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "session" && changes[key]) {
      tabState = changes[key].newValue || { streams: [], subs: [] };
      renderStreams();
    }
  });

  scanDomVideos();
}

subsBtn.addEventListener("click", () => {
  if (togglePanel(pickerPanel, subsBtn)) searchMatches();
});
settingsBtn.addEventListener("click", () => togglePanel(settingsPanel, settingsBtn));
historyBtn.addEventListener("click", () => {
  if (togglePanel(historyPanel, historyBtn)) renderHistory();
});
clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ watchHistory: [] });
  renderHistory();
});
keywordSubBtn.addEventListener("click", () => searchKeywordSubtitles());
allLangChk.addEventListener("change", () => {
  if (isKeywordMode) searchKeywordSubtitles();
  else if (activeMatch) fetchSubsForMatch(activeMatch);
});
subLangSel.addEventListener("change", () => {
  chrome.storage.local.set({ subLang: subLangSel.value });
  if (pickerPanel.classList.contains("open")) {
    if (isKeywordMode) searchKeywordSubtitles();
    else if (activeMatch) fetchSubsForMatch(activeMatch);
  }
});
subdlKeyInput.addEventListener("input", () => chrome.storage.local.set({ subdlKey: subdlKeyInput.value.trim() }));
autoPauseChk.addEventListener("change", () => chrome.storage.local.set({ autoPause: autoPauseChk.checked }));

pMpvKt.addEventListener("click", () => { setPlayerUI("mpvkt"); chrome.storage.local.set({ player: "mpvkt" }); });
pMpv.addEventListener("click", () => { setPlayerUI("mpv"); chrome.storage.local.set({ player: "mpv" }); });
pMx.addEventListener("click", () => { setPlayerUI("mx"); chrome.storage.local.set({ player: "mx" }); });
pAny.addEventListener("click", () => { setPlayerUI("any"); chrome.storage.local.set({ player: "any" }); });

sortBestBtn.addEventListener("click", () => { setSortUI("best"); chrome.storage.local.set({ sortMode: "best" }); renderStreams(); });
sortNewBtn.addEventListener("click", () => { setSortUI("newest"); chrome.storage.local.set({ sortMode: "newest" }); renderStreams(); });
clearStreamsBtn.addEventListener("click", () => {
  if (!activeTab) return;
  chrome.runtime.sendMessage({ action: "clearTab", tabId: activeTab.id }, () => {
    tabState = { streams: [], subs: [] };
    domStreams = [];
    renderStreams();
    statusLbl.textContent = "Cleared streams.";
  });
});

playTopBtn.addEventListener("click", () => {
  const top = getTopStream();
  if (top) launchStream(top);
});
playPageBtn.addEventListener("click", () => {
  if (activeTab && activeTab.url && /^https?:\/\//i.test(activeTab.url)) {
    launchStream({ url: activeTab.url, referer: "", origin: "" }, { isPage: true });
  }
});

init();
