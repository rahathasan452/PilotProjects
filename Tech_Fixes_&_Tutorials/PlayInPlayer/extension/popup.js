const titleInput = document.getElementById("titleInput");
const seasonInput = document.getElementById("seasonInput");
const episodeInput = document.getElementById("episodeInput");
const autoSubChk = document.getElementById("autoSubChk");
const subLangSel = document.getElementById("subLangSel");
const btnMpv = document.getElementById("btnMpv");
const btnPot = document.getElementById("btnPot");
const playTopBtn = document.getElementById("playTopBtn");
const streamList = document.getElementById("streamList");
const streamCountLbl = document.getElementById("streamCountLbl");
const clearStreamsBtn = document.getElementById("clearStreamsBtn");
const statusDot = document.getElementById("statusDot");
const siteSubBadge = document.getElementById("siteSubBadge");
const siteSubRow = document.getElementById("siteSubRow");
const siteSubSel = document.getElementById("siteSubSel");
const statusLbl = document.getElementById("statusLbl");
const protocolLink = document.getElementById("protocolLink");

const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const subdlKeyInput = document.getElementById("subdlKeyInput");
const autoPauseChk = document.getElementById("autoPauseChk");

const pickBtn = document.getElementById("pickBtn");
const pickerPanel = document.getElementById("pickerPanel");
const pickerStatus = document.getElementById("pickerStatus");
const matchList = document.getElementById("matchList");
const subSection = document.getElementById("subSection");
const subSectionLabel = document.getElementById("subSectionLabel");
const subPickList = document.getElementById("subPickList");
const keywordSubBtn = document.getElementById("keywordSubBtn");
const allLangChk = document.getElementById("allLangChk");
const lockedPill = document.getElementById("lockedPill");
const lockedText = document.getElementById("lockedText");
const lockedClear = document.getElementById("lockedClear");

let selectedPlayer = "mpv";
let activeTab = null;
let tabState = { streams: [], subs: [] };
let locked = null; // { imdbId, imdbType, chosenSubUrl, label }
let activeMatch = null; // { id, type, name, year }
let isKeywordMode = false;
let cachedMatchSubs = [];

const LANG2_MAP = {
  eng: "en",
  ben: "bn",
  hin: "hi",
  spa: "es",
  ara: "ar",
  jpn: "ja",
  kor: "ko",
  fre: "fr"
};

function getWantedLangs() {
  const val = subLangSel.value;
  if (val === "dual") return ["ben", "eng"];
  return [val];
}

function parseTabTitle(raw) {
  let t = (raw || "").trim();
  let season = "";
  let episode = "";

  t = t.replace(/\s+[\|\-\u2013\u2014]\s+[^\|\-\u2013\u2014]{2,40}$/, "");

  const seMatch = t.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
  const fullSeMatch = t.match(/\bSeason\s+(\d{1,2})\s*(?:Episode|Ep\.?)\s*(\d{1,3})\b/i);
  if (seMatch) {
    season = String(parseInt(seMatch[1], 10));
    episode = String(parseInt(seMatch[2], 10));
    t = t.replace(/\bS\d{1,2}\s*E\d{1,3}\b.*$/i, "");
  } else if (fullSeMatch) {
    season = String(parseInt(fullSeMatch[1], 10));
    episode = String(parseInt(fullSeMatch[2], 10));
    t = t.replace(/\bSeason\s+\d{1,2}\s*(?:Episode|Ep\.?)\s*\d{1,3}\b.*$/i, "");
  }

  t = t.replace(/^\s*watch\s+/i, "");
  t = t.replace(/\b(full\s+movie|online\s+free|watch\s+online|free\s+streaming|online|free|hd|fhd|uhd|4k|1080p|720p|480p)\b/gi, "");
  t = t.replace(/\s{2,}/g, " ").replace(/[\|\-\u2013\u2014:]+$/, "").trim();

  return { title: t, season, episode };
}

function encodePayload(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function setPlayerUI(player) {
  selectedPlayer = player === "potplayer" ? "potplayer" : "mpv";
  btnMpv.classList.toggle("active", selectedPlayer === "mpv");
  btnPot.classList.toggle("active", selectedPlayer === "potplayer");
  if (tabState.streams.length > 0) {
    const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
    playTopBtn.textContent = `\u25B6 Play in ${label}`;
  }
}

function scoreSiteSubUrl(url) {
  const lower = (url || "").toLowerCase();
  const want = subLangSel.value;
  if ((want === "ben" || want === "dual") && /(bangla|bengali|[._\/-]bn[._\/-]|[._\/-]ben[._\/-])/.test(lower)) return 30;
  if ((want === "eng" || want === "dual") && /(english|[._\/-]en[._\/-]|[._\/-]eng[._\/-])/.test(lower)) return 20;
  if (lower.endsWith(".srt")) return 5;
  return 1;
}

function shortSubLabel(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] || u.hostname;
    const prev = parts.length > 1 ? parts[parts.length - 2] + "/" : "";
    const label = prev + decodeURIComponent(last);
    return label.length > 52 ? "..." + label.slice(-49) : label;
  } catch {
    return url.slice(0, 52);
  }
}

function renderSiteSubs() {
  const subs = tabState.subs || [];
  siteSubBadge.style.display = subs.length > 0 ? "inline-block" : "none";
  if (subs.length === 0) {
    siteSubRow.style.display = "none";
    siteSubSel.innerHTML = "";
    return;
  }

  const ranked = [...subs].sort((a, b) => scoreSiteSubUrl(b.url) - scoreSiteSubUrl(a.url));
  siteSubSel.innerHTML = "";

  ranked.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.url;
    opt.textContent = shortSubLabel(s.url);
    opt.title = s.url;
    siteSubSel.appendChild(opt);
  });

  const noneOpt = document.createElement("option");
  noneOpt.value = "";
  noneOpt.textContent = "None (ignore site subtitle)";
  siteSubSel.appendChild(noneOpt);

  siteSubRow.style.display = "block";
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
  } catch {
    // Restricted page (chrome:// etc.) — ignore safely
  }
}

async function launchStream(stream) {
  await pauseBrowserTabMedia();

  const siteSub = siteSubRow.style.display !== "none" ? (siteSubSel.value || "") : "";
  const referer = stream.referer || (activeTab && activeTab.url ? activeTab.url : "");
  let origin = stream.origin || "";
  if (!origin && referer) {
    try { origin = new URL(referer).origin; } catch {}
  }

  const sVal = parseInt(seasonInput.value, 10);
  const eVal = parseInt(episodeInput.value, 10);
  const subdlKey = subdlKeyInput.value.trim();

  const payload = {
    url: stream.url,
    referer,
    origin,
    title: titleInput.value.trim(),
    season: Number.isFinite(sVal) && sVal > 0 ? sVal : 0,
    episode: Number.isFinite(eVal) && eVal > 0 ? eVal : 0,
    subUrl: siteSub,
    subLang: subLangSel.value,
    autoSub: locked && locked.chosenSubUrl ? false : autoSubChk.checked,
    player: selectedPlayer
  };

  if (subdlKey && !(locked && locked.chosenSubUrl)) {
    payload.subdlKey = subdlKey;
  }

  if (locked) {
    if (locked.imdbId) {
      payload.imdbId = locked.imdbId;
      payload.imdbType = locked.imdbType || "movie";
    }
    if (locked.chosenSubUrl) {
      payload.chosenSubUrl = locked.chosenSubUrl;
    }
  }

  const b64 = encodePayload(payload);
  const uri = `mpvplay://open?d=${b64}`;

  protocolLink.href = uri;
  protocolLink.click();

  const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
  statusLbl.textContent = `Launching ${label}${payload.autoSub || payload.chosenSubUrl ? " + subtitles" : ""}...`;
}

function shortHost(url) {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 28 ? u.pathname.slice(0, 28) + "..." : u.pathname);
  } catch {
    return url.slice(0, 42);
  }
}

function renderStreams() {
  const streams = tabState.streams || [];
  streamCountLbl.textContent = `Detected streams (${streams.length})`;
  statusDot.classList.toggle("active", streams.length > 0);
  renderSiteSubs();

  if (streams.length === 0) {
    playTopBtn.disabled = true;
    playTopBtn.textContent = "Waiting for video stream...";
    streamList.innerHTML = `<div class="empty">Hit <b>Play</b> on the video page to capture<br>the <code>.m3u8</code> / video URL automatically.</div>`;
    return;
  }

  playTopBtn.disabled = false;
  const label = selectedPlayer === "potplayer" ? "PotPlayer" : "mpv";
  playTopBtn.textContent = `\u25B6 Play in ${label}`;

  streamList.innerHTML = "";
  streams.forEach((s, idx) => {
    const item = document.createElement("div");
    item.className = "stream-item" + (idx === 0 ? " top" : "");

    const urlDiv = document.createElement("div");
    urlDiv.className = "stream-url";
    urlDiv.title = s.url;
    const isMaster = /master\.m3u8/i.test(s.url);
    urlDiv.textContent = (isMaster ? "[MASTER] " : "") + shortHost(s.url);

    const meta = document.createElement("div");
    meta.className = "stream-meta";

    const refSpan = document.createElement("span");
    refSpan.className = "stream-ref";
    let refHost = "no referer";
    if (s.referer) {
      try { refHost = "ref: " + new URL(s.referer).hostname; } catch { refHost = s.referer; }
    }
    refSpan.textContent = refHost;
    refSpan.title = s.referer || "";

    const btns = document.createElement("div");
    btns.className = "mini-btns";

    const copyBtn = document.createElement("button");
    copyBtn.className = "mini-btn";
    copyBtn.type = "button";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(s.url);
        statusLbl.textContent = "Copied stream URL!";
      } catch {
        statusLbl.textContent = "Copy failed.";
      }
    });

    const playBtn = document.createElement("button");
    playBtn.className = "mini-btn play";
    playBtn.type = "button";
    playBtn.textContent = "\u25B6";
    playBtn.title = `Play in ${label}`;
    playBtn.addEventListener("click", () => launchStream(s));

    btns.appendChild(copyBtn);
    btns.appendChild(playBtn);
    meta.appendChild(refSpan);
    meta.appendChild(btns);

    item.appendChild(urlDiv);
    item.appendChild(meta);
    streamList.appendChild(item);
  });
}

function setLocked(info) {
  locked = info;
  if (locked && locked.label) {
    lockedText.textContent = `Locked: ${locked.label}`;
    lockedPill.classList.add("show");
  } else {
    lockedText.textContent = "";
    lockedPill.classList.remove("show");
  }
}

function clearLocked() {
  setLocked(null);
}

function renderSubPickList() {
  subPickList.innerHTML = "";
  if (!activeMatch && !isKeywordMode) return;

  if (activeMatch && !isKeywordMode) {
    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.className = "picker-item auto-top";
    const modeNote = subLangSel.value === "dual" ? "BN + EN" : subLangSel.value.toUpperCase();
    autoBtn.textContent = `\u2605 Auto best (${modeNote}) for this match (switch with J)`;
    autoBtn.addEventListener("click", () => {
      const yr = activeMatch.year ? ` (${activeMatch.year})` : "";
      setLocked({
        imdbId: activeMatch.id,
        imdbType: activeMatch.type,
        chosenSubUrl: "",
        label: `${activeMatch.name}${yr} \u00B7 Auto ${modeNote}`
      });
      pickerPanel.classList.remove("open");
      pickBtn.classList.remove("active");
      statusLbl.textContent = `Locked match: ${activeMatch.name}${yr} (${modeNote}).`;
    });
    subPickList.appendChild(autoBtn);
  }

  const wanted = getWantedLangs();
  const wanted2 = wanted.map((l) => LANG2_MAP[l] || l);
  const filtered = allLangChk.checked
    ? cachedMatchSubs
    : cachedMatchSubs.filter((s) => wanted.includes(s.lang) || wanted2.includes(s.lang2));

  const shown = filtered.slice(0, 50);
  if (shown.length === 0) {
    const msg = document.createElement("div");
    msg.className = "picker-msg";
    msg.textContent = cachedMatchSubs.length > 0
      ? `No ${wanted.join("/")} subs (${cachedMatchSubs.length} in other langs). Check "All langs".`
      : "No subtitles found across providers.";
    subPickList.appendChild(msg);
    if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle (0)";
    return;
  }

  if (subSectionLabel) {
    subSectionLabel.textContent = `2. Choose subtitle (${shown.length})`;
  }

  shown.forEach((sub, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    const num = idx + 1;
    const scoreTag = sub.downloads > 0 ? ` (${sub.downloads.toLocaleString()})` : "";
    const text = `[${sub.source}] [${sub.lang}] ${sub.name}${scoreTag}`;
    btn.textContent = text;
    btn.title = text;
    btn.addEventListener("click", () => {
      const baseName = activeMatch
        ? `${activeMatch.name}${activeMatch.year ? ` (${activeMatch.year})` : ""}`
        : (titleInput.value.trim() || "Keyword");
      setLocked({
        imdbId: activeMatch ? activeMatch.id : "",
        imdbType: activeMatch ? activeMatch.type : "movie",
        chosenSubUrl: sub.url,
        label: `${baseName} \u00B7 [${sub.source}] #${num} [${sub.lang}]`
      });
      pickerPanel.classList.remove("open");
      pickBtn.classList.remove("active");
      statusLbl.textContent = `Locked [${sub.source}] sub #${num} [${sub.lang}].`;
    });
    subPickList.appendChild(btn);
  });
}

async function fetchOsRest(url) {
  try {
    const resp = await fetch(url, { headers: { "X-User-Agent": "TemporaryUserAgent" } });
    if (!resp.ok) return [];
    const arr = await resp.json();
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((s) => s && s.SubDownloadLink)
      .sort((a, b) => (parseInt(b.SubDownloadsCnt, 10) || 0) - (parseInt(a.SubDownloadsCnt, 10) || 0))
      .map((s) => ({
        source: "OS",
        lang: (s.SubLanguageID || "und").toLowerCase(),
        lang2: (s.ISO639 || "").toLowerCase(),
        name: s.SubFileName || s.MovieReleaseName || `ID ${s.IDSubtitleFile}`,
        downloads: parseInt(s.SubDownloadsCnt, 10) || 0,
        url: s.SubDownloadLink,
        priority: 2
      }));
  } catch {
    return [];
  }
}

async function fetchYifyYtsPage(sourceName, pageUrl, zipPrefix, wantLangs, includeAll) {
  try {
    const resp = await fetch(pageUrl);
    if (!resp.ok) return [];
    const html = await resp.text();
    const rowMatches = html.match(/<tr[^>]*data-id="\d+"[^>]*>[\s\S]*?<\/tr>/g) || [];
    const results = [];

    for (const row of rowMatches) {
      const langMatch = row.match(/sub-lang">\s*([^<]+?)\s*</i);
      const hrefMatch = row.match(/href="\/subtitles\/([^"]+)"/i);
      if (!langMatch || !hrefMatch) continue;

      const rawLang = langMatch[1].trim().toLowerCase();
      let lang3 = "";
      if (rawLang === "bengali" || rawLang === "bangla") lang3 = "ben";
      else if (rawLang === "english") lang3 = "eng";
      else if (rawLang === "hindi") lang3 = "hin";
      else if (rawLang === "spanish") lang3 = "spa";
      else if (rawLang === "arabic") lang3 = "ara";
      else if (rawLang === "japanese") lang3 = "jpn";
      else if (rawLang === "korean") lang3 = "kor";
      else if (rawLang === "french") lang3 = "fre";
      else if (!includeAll) continue;
      else lang3 = rawLang.slice(0, 3);

      if (!includeAll && !wantLangs.includes(lang3)) continue;

      const slug = hrefMatch[1];
      const ratingMatch = row.match(/rating-cell[^>]*>\s*<span[^>]*>\s*(-?\d+)\s*</i);
      const rating = ratingMatch ? parseInt(ratingMatch[1], 10) : 0;
      const relMatch = row.match(/<a[^>]*href="\/subtitles\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
      const rawName = relMatch ? relMatch[1].replace(/<[^>]+>/g, " ").replace(/^\s*subtitle\s*/i, "").replace(/\s+/g, " ").trim() : slug;

      results.push({
        source: sourceName,
        lang: lang3,
        lang2: LANG2_MAP[lang3] || "",
        name: rawName || slug,
        downloads: rating,
        url: `${zipPrefix}${slug}.zip`,
        priority: 1
      });
    }

    results.sort((a, b) => b.downloads - a.downloads);
    return results.slice(0, 25);
  } catch {
    return [];
  }
}

async function fetchYifyAndYts(imdbId, wantLangs, includeAll) {
  const yify = await fetchYifyYtsPage(
    "YIFY",
    `https://yifysubtitles.ch/movie-imdb/${imdbId}`,
    "https://yifysubtitles.ch/subtitle/",
    wantLangs,
    includeAll
  );
  if (yify.length > 0) return yify;
  return await fetchYifyYtsPage(
    "YTS",
    `https://yts-subs.com/movie-imdb/${imdbId}`,
    "https://subtitles.yts-subs.com/subtitles/",
    wantLangs,
    includeAll
  );
}

async function fetchSubdl(apiKey, match, sNum, eNum, wantLangs, includeAll) {
  if (!apiKey) return [];
  try {
    const subdlType = match.type === "series" ? "tv" : "movie";
    let qs = `api_key=${encodeURIComponent(apiKey)}&imdb_id=${encodeURIComponent(match.id)}&type=${subdlType}`;
    if (!includeAll && wantLangs.length > 0) {
      const langs2 = wantLangs.map((l) => (LANG2_MAP[l] || "en").toUpper()).join(",");
      qs += `&languages=${encodeURIComponent(langs2)}`;
    }
    if (subdlType === "tv") {
      qs += `&season_number=${sNum}&episode_number=${eNum}`;
    }
    const resp = await fetch(`https://api.subdl.com/api/v1/subtitles?${qs}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
    const reverse2 = { en: "eng", bn: "ben", hi: "hin", es: "spa", ar: "ara", ja: "jpn", ko: "kor", fr: "fre" };
    return list
      .filter((s) => s && s.url)
      .slice(0, 25)
      .map((s) => {
        const l2 = (s.language || "en").toLowerCase().slice(0, 2);
        const dlUrl = /^https?:\/\//i.test(s.url) ? s.url : `https://dl.subdl.com${s.url}`;
        return {
          source: "SubDL",
          lang: reverse2[l2] || l2,
          lang2: l2,
          name: s.release_name || s.name || "SubDL subtitle",
          downloads: 0,
          url: dlUrl,
          priority: 0
        };
      });
  } catch {
    return [];
  }
}

async function fetchGestdown(showName, sNum, eNum, lang3) {
  try {
    const lang2 = LANG2_MAP[lang3] || "en";
    const sResp = await fetch(`https://api.gestdown.info/shows/search/${encodeURIComponent(showName)}`);
    if (!sResp.ok) return [];
    const sData = await sResp.json();
    const show = sData && Array.isArray(sData.shows) && sData.shows.length > 0 ? sData.shows[0] : null;
    if (!show || !show.id) return [];

    const gResp = await fetch(`https://api.gestdown.info/subtitles/get/${show.id}/${sNum}/${eNum}/${lang2}`);
    if (!gResp.ok) return [];
    const gData = await gResp.json();
    const list = gData && Array.isArray(gData.matchingSubtitles) ? gData.matchingSubtitles : [];
    return list
      .filter((s) => s && s.subtitleId)
      .map((s) => ({
        source: "Addic7ed",
        lang: lang3,
        lang2,
        name: s.version || s.release || show.name,
        downloads: parseInt(s.downloadCount, 10) || 0,
        url: `https://api.gestdown.info/subtitles/download/${s.subtitleId}`,
        priority: 1
      }));
  } catch {
    return [];
  }
}

async function fetchOsV3(match, sNum, eNum) {
  try {
    const url = match.type === "series"
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${match.id}:${sNum}:${eNum}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${match.id}.json`;
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = Array.isArray(data.subtitles) ? data.subtitles : [];
    return list
      .filter((s) => s && s.url)
      .map((s) => ({
        source: "OS-v3",
        lang: (s.lang || "und").toLowerCase(),
        lang2: "",
        name: `ID ${s.id}`,
        downloads: 0,
        url: s.url,
        priority: 3
      }));
  } catch {
    return [];
  }
}

async function fetchSubsForMatch(match) {
  activeMatch = match;
  isKeywordMode = false;
  subSection.style.display = "block";
  if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle";
  subPickList.innerHTML = `<div class="picker-msg">Searching YIFY + OS + Addic7ed + OS-v3${subdlKeyInput.value.trim() ? " + SubDL" : ""}...</div>`;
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

  if (subdlKey) {
    tasks.push(fetchSubdl(subdlKey, match, sNum, eNum, wantLangs, includeAll));
  }

  if (match.type === "movie") {
    tasks.push(fetchYifyAndYts(match.id, wantLangs, includeAll));
  }

  if (includeAll) {
    const osRestUrl = match.type === "series"
      ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}`
      : `https://rest.opensubtitles.org/search/imdbid-${numId}`;
    tasks.push(fetchOsRest(osRestUrl));
  } else {
    wantLangs.forEach((l) => {
      const osRestUrl = match.type === "series"
        ? `https://rest.opensubtitles.org/search/episode-${eNum}/imdbid-${numId}/season-${sNum}/sublanguageid-${l}`
        : `https://rest.opensubtitles.org/search/imdbid-${numId}/sublanguageid-${l}`;
      tasks.push(fetchOsRest(osRestUrl));
      if (match.type === "series") {
        tasks.push(fetchGestdown(match.name, sNum, eNum, l));
      }
    });
  }

  const parts = await Promise.all(tasks);
  const merged = [].concat(...parts);
  merged.sort((a, b) => {
    // In dual mode, float Bangla slightly ahead within same priority so user sees both immediately
    if (subLangSel.value === "dual") {
      const aIsBn = a.lang === "ben" ? 0 : 1;
      const bIsBn = b.lang === "ben" ? 0 : 1;
      if (aIsBn !== bIsBn && a.priority === b.priority) return aIsBn - bIsBn;
    }
    return a.priority - b.priority || b.downloads - a.downloads;
  });

  const seenUrls = new Set();
  cachedMatchSubs = merged.filter((item) => {
    if (seenUrls.has(item.url)) return false;
    seenUrls.add(item.url);
    return true;
  });

  renderSubPickList();
}

async function searchKeywordSubtitles() {
  const q = titleInput.value.trim();
  if (!q) {
    subSection.style.display = "block";
    subPickList.innerHTML = `<div class="picker-msg">Enter a title above first.</div>`;
    return;
  }

  activeMatch = null;
  isKeywordMode = true;
  matchList.querySelectorAll(".picker-item").forEach((el) => el.classList.remove("selected"));
  subSection.style.display = "block";
  if (subSectionLabel) subSectionLabel.textContent = "2. Choose subtitle (keyword)";
  subPickList.innerHTML = `<div class="picker-msg">Searching OpenSubtitles by keyword...</div>`;
  cachedMatchSubs = [];

  const wantLangs = getWantedLangs();
  const includeAll = allLangChk.checked;
  const tasks = includeAll
    ? [fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}`)]
    : wantLangs.map((l) => fetchOsRest(`https://rest.opensubtitles.org/search/query-${encodeURIComponent(q)}/sublanguageid-${l}`));

  const parts = await Promise.all(tasks);
  cachedMatchSubs = [].concat(...parts);
  renderSubPickList();
}

async function searchMatches() {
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
  activeMatch = null;
  isKeywordMode = false;

  const sVal = parseInt(seasonInput.value, 10);
  const eVal = parseInt(episodeInput.value, 10);
  const looksSeries = (Number.isFinite(sVal) && sVal > 0) || (Number.isFinite(eVal) && eVal > 0);

  const imdbPromise = fetch(`https://v3.sg.media-imdb.com/suggestion/x/${enc}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const items = data && Array.isArray(data.d) ? data.d : [];
      return items
        .filter((x) => x && x.id && /^tt\d+$/i.test(x.id))
        .slice(0, 8)
        .map((x) => {
          const qid = (x.qid || "").toLowerCase();
          const type = qid === "tvseries" || qid === "tvminiseries" || qid === "tvepisode" ? "series" : "movie";
          return { id: x.id, type, name: x.l || "", year: x.y ? String(x.y) : "", srcRank: 0 };
        });
    })
    .catch(() => []);

  const cinemetaPromise = Promise.all(
    ["movie", "series"].map((type) =>
      fetch(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${enc}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const metas = data && Array.isArray(data.metas) ? data.metas.slice(0, 6) : [];
          return metas
            .filter((m) => m && m.id)
            .map((m) => ({ id: m.id, type, name: m.name || "", year: m.releaseInfo || "", srcRank: 1 }));
        })
        .catch(() => [])
    )
  ).then((arrs) => [].concat(...arrs));

  const tvmazePromise = fetch(`https://api.tvmaze.com/search/shows?q=${enc}`)
    .then((r) => (r.ok ? r.json() : []))
    .then((arr) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((entry) => entry && entry.show)
        .filter((sh) => sh && sh.externals && sh.externals.imdb && /^tt\d+$/i.test(sh.externals.imdb))
        .slice(0, 6)
        .map((sh) => ({
          id: sh.externals.imdb,
          type: "series",
          name: sh.name || "",
          year: sh.premiered ? String(sh.premiered).slice(0, 4) : "",
          srcRank: 2
        }));
    })
    .catch(() => []);

  const [imdbList, cinList, tvList] = await Promise.all([imdbPromise, cinemetaPromise, tvmazePromise]);
  const combined = [].concat(imdbList, cinList, tvList);

  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    const key = item.id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  if (looksSeries) {
    deduped.sort((a, b) => (a.type === "series" ? 0 : 1) - (b.type === "series" ? 0 : 1) || a.srcRank - b.srcRank);
  }

  if (deduped.length === 0) {
    matchList.innerHTML = `<div class="picker-msg">No matches for "${q}". Try "Search by name (rare)" below.</div>`;
    return;
  }

  pickerStatus.textContent = `${deduped.length} found`;
  matchList.innerHTML = "";
  deduped.slice(0, 16).forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "picker-item";
    const tag = m.type === "series" ? "Series" : "Movie";
    const yr = m.year ? ` (${m.year})` : "";
    btn.textContent = `[${tag}] ${m.name}${yr}`;
    btn.title = `${m.name}${yr} (${m.id})`;
    btn.addEventListener("click", () => {
      matchList.querySelectorAll(".picker-item").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
      fetchSubsForMatch(m);
    });
    matchList.appendChild(btn);
  });
}

async function init() {
  const prefs = await chrome.storage.local.get({
    player: "mpv",
    subLang: "dual",
    autoSub: true,
    autoPause: true,
    subdlKey: ""
  });
  subLangSel.value = prefs.subLang;
  autoSubChk.checked = prefs.autoSub;
  autoPauseChk.checked = prefs.autoPause;
  subdlKeyInput.value = prefs.subdlKey || "";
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
}

settingsBtn.addEventListener("click", () => {
  const open = !settingsPanel.classList.contains("open");
  settingsPanel.classList.toggle("open", open);
  settingsBtn.classList.toggle("active", open);
});

subdlKeyInput.addEventListener("input", () => {
  chrome.storage.local.set({ subdlKey: subdlKeyInput.value.trim() });
});

autoPauseChk.addEventListener("change", () => {
  chrome.storage.local.set({ autoPause: autoPauseChk.checked });
});

clearStreamsBtn.addEventListener("click", () => {
  if (!activeTab) return;
  chrome.runtime.sendMessage({ action: "clearTab", tabId: activeTab.id }, () => {
    tabState = { streams: [], subs: [] };
    renderStreams();
    statusLbl.textContent = "Cleared captured streams for this tab.";
  });
});

pickBtn.addEventListener("click", () => {
  const willOpen = !pickerPanel.classList.contains("open");
  pickerPanel.classList.toggle("open", willOpen);
  pickBtn.classList.toggle("active", willOpen);
  if (willOpen) {
    searchMatches();
  }
});

titleInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    pickerPanel.classList.add("open");
    pickBtn.classList.add("active");
    searchMatches();
  }
});

keywordSubBtn.addEventListener("click", () => {
  searchKeywordSubtitles();
});

allLangChk.addEventListener("change", () => {
  if (isKeywordMode) {
    searchKeywordSubtitles();
  } else if (activeMatch) {
    fetchSubsForMatch(activeMatch);
  } else {
    renderSubPickList();
  }
});

lockedClear.addEventListener("click", () => {
  clearLocked();
  statusLbl.textContent = "Cleared lock \u2014 back to automatic subtitle matching.";
});

titleInput.addEventListener("input", () => {
  if (locked) clearLocked();
});

seasonInput.addEventListener("change", () => {
  if (activeMatch && activeMatch.type === "series" && pickerPanel.classList.contains("open")) {
    fetchSubsForMatch(activeMatch);
  }
});

episodeInput.addEventListener("change", () => {
  if (activeMatch && activeMatch.type === "series" && pickerPanel.classList.contains("open")) {
    fetchSubsForMatch(activeMatch);
  }
});

playTopBtn.addEventListener("click", () => {
  if (tabState.streams.length > 0) {
    launchStream(tabState.streams[0]);
  }
});

btnMpv.addEventListener("click", () => {
  setPlayerUI("mpv");
  chrome.storage.local.set({ player: "mpv" });
});

btnPot.addEventListener("click", () => {
  setPlayerUI("potplayer");
  chrome.storage.local.set({ player: "potplayer" });
});

subLangSel.addEventListener("change", () => {
  chrome.storage.local.set({ subLang: subLangSel.value });
  renderSiteSubs();
  if (pickerPanel.classList.contains("open")) {
    if (isKeywordMode) {
      searchKeywordSubtitles();
    } else if (activeMatch) {
      fetchSubsForMatch(activeMatch);
    }
  }
});

autoSubChk.addEventListener("change", () => {
  chrome.storage.local.set({ autoSub: autoSubChk.checked });
});

init();
