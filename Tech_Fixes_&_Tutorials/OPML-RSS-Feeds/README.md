# OPML 2.0 RSS Feed Collection

An extensive, **live-verified** collection of OPML 2.0 RSS/Atom feed category files covering **BCS & BD Govt Job Prep**, **EEE Engineering & Bangladesh Power Sector Prep**, **Bangladesh (English & Bangla)**, **Tech-Savvy Tutorials & DIY Tech**, and **Other High-Signal Topics** (AI/ML, Cybersecurity, Software Engineering, Science, Productivity & Tech Culture).

Every included feed URL was live-tested for HTTP `200` responses and valid `<rss>`, `<feed>`, or `<rdf:RDF>` XML roots. All files are UTF-8 encoded, valid OPML 2.0, and deduplicated by `xmlUrl` so strict readers (FreshRSS, Miniflux, etc.) import cleanly with zero duplicate-URL errors.

## Included Files

| File | Description | Subcategories | Feeds | Unique in Master |
| :--- | :--- | :---: | :---: | :---: |
| [`00-all-categories-master.opml`](./00-all-categories-master.opml) | **Master Bundle** — All 5 top-level categories combined & deduplicated | 5 top-level / 27 nested | **275** | 275 |
| [`01-bcs-prep.opml`](./01-bcs-prep.opml) | **BCS Prep & BD Govt Jobs** — BPSC/BCS & bank job alerts, governance, editorials, international affairs, English vocab & GK | 6 | **52** | 52 |
| [`02-eee-engineering-bd-power-sector.opml`](./02-eee-engineering-bd-power-sector.opml) | **EEE Engineering & BD Power Sector Prep** — BPDB/PGCB/DESCO/DPDC/NESCO/WZPDCL/BREB/SREDA/BERC alerts, power systems, HV, solar/storage, circuits & embedded | 5 | **50** | 50 |
| [`03-bangladesh.opml`](./03-bangladesh.opml) | **Bangladesh** — English & Bangla dailies, economy, DSE, startups, tech & communities | 4 | **43** | 32 |
| [`04-techsavvy-tutorials-diy.opml`](./04-techsavvy-tutorials-diy.opml) | **Tech-Savvy Tutorials & DIY Tech** — Maker/SBC/ESP32, 3D printing, self-hosting/homelab, Linux, Windows/Android fixes, PC hardware & dev tutorials | 6 | **70** | 68 |
| [`05-others-ai-cybersec-science-dev-productivity.opml`](./05-others-ai-cybersec-science-dev-productivity.opml) | **Others** — AI/LLMs, cybersecurity & privacy, software architecture, science/space, productivity/finance & tech culture | 6 | **76** | 73 |
| [`validate_feeds.ps1`](./validate_feeds.ps1) | PowerShell 5.1+ live XML/HTTP validator for checking feed health anytime | — | — | — |

> **Note:** Standalone category files (`01`–`05`) intentionally keep useful cross-listed sources (for example, *The Daily Star* appears in both `01-bcs-prep.opml` and `03-bangladesh.opml`) so each file works great imported on its own. `00-all-categories-master.opml` deduplicates across all categories (retaining each feed in its primary home: `02` → `01` → `03` → `04` → `05`).

## Category Breakdown

### 01 — BCS Prep & BD Govt Jobs (`52` feeds)
- **BCS, BPSC & Govt Job Alerts (BD)** (`9`) — Google News RSS alerts (English & Bangla) for BPSC/BCS circulars, Bangladesh Bank & Bankers Selection Committee jobs, NTRCA/primary recruitment, Prothom Alo Chakri, Daily Star Campus & Youth.
- **Bangladesh Current Affairs & Governance** (`10`) — The Daily Star (Frontpage, Bangladesh), Prothom Alo, TBS Top News, BBC Bangla, DW Bangla, plus Google News bridges for The Financial Express, bdnews24.com, New Age, and Constitution/Law/Policy.
- **Editorials, Opinion & Written Essay Prep** (`9`) — Daily Star Opinion, TBS Thoughts, The Conversation, Project Syndicate, The Diplomat, Asterisk Magazine, Works in Progress, Marginal Revolution, Noahpinion.
- **International Affairs, Diplomacy & Geopolitics** (`11`) — BBC World, BBC South Asia, The Guardian World, NYT World, Al Jazeera, DW News, UN News, NPR World, France 24, CFR, Foreign Policy.
- **English Vocabulary, Grammar & Writing** (`4`) — Merriam-Webster Word of the Day, Wordsmith A.Word.A.Day, Daily Writing Tips, Language Log.
- **General Knowledge, Economy, Geography & Environment** (`9`) — ADB News, Mongabay, Daily Star Environment, ScienceDaily Top Science, Phys.org, NASA Breaking News, Smithsonian, Aeon, and IMF/World Bank/ADB Bangladesh tracker.

### 02 — EEE Engineering & BD Power Sector Prep (`50` feeds)
- **BD Power Sector News, Utilities & Recruitment** (`12`) — Energy Bangla, TBS All News, Daily Star Business & Energy, plus tailored Google News RSS trackers for:
  - `BPDB`, `PGCB`, `DESCO`, `DPDC`, `NESCO`, `WZPDCL`, `BREB`
  - `EGCB`, `NWPGCL`, `APSCL`, `RPCL`, `Rooppur`, `Payra`, `Matarbari`, `Rampal`
  - AE/SAE Assistant Engineer recruitment & job circulars
  - `SREDA`, `BERC`, solar & renewable energy in Bangladesh
  - Petrobangla, LNG, substation, grid & Power Division/MoPEMR updates (EN & BN)
- **Power Systems, High Voltage, Transmission & Grid** (`11`) — Electrical Engineering Portal (EEP), Electrical Technology, POWER Magazine, Utility Dive, IEEE Spectrum Energy, U.S. DOE, Transformer Technology, ScienceDaily (Electricity & Engineering), Substation/HVDC/Switchgear tracker, T&D World (via Google News).
- **Renewable Energy, Solar, EV & Energy Storage** (`10`) — pv magazine, PV Tech, CleanTechnica, Energy Storage News, Canary Media, Electrek, Solar Power World, RenewEconomy, Phys.org Energy & Green Tech, ScienceDaily Solar.
- **Core EEE, Circuits, Analog/Digital & Semiconductors** (`10`) — IEEE Spectrum, EDN Network, EE Times, Electronics Weekly, Semiconductor Engineering, Power Electronics News, EE Power, Tech Xplore, plus Google News bridges for All About Circuits and Electronics-Lab.
- **Embedded Systems, PLC, Automation & Control** (`7`) — EEVblog, Embedded.com, Embedded Artistry, Memfault/Nordic Interrupt, CNX Software, Hackaday, RealPars (PLC & Industrial Automation).

### 03 — Bangladesh (`43` feeds)
- **English Dailies & National News** (`17`) — Native RSS for The Daily Star (Frontpage, Bangladesh, Business, Tech & Startup, Sports, Opinion), The Business Standard (Top, Bangladesh, Economy, Tech), and BSS; Google News `site:` RSS bridges for Dhaka Tribune, bdnews24.com, The Financial Express, New Age, UNB, and Daily Sun.
- **Bangla Dailies & Portals** (`14`) — Native RSS for Prothom Alo (Bangla & English), BBC Bangla, DW Bangla, The Daily Ittefaq, Bangla Tribune, and Jago News 24; Google News `site:` Bangla RSS bridges for Jugantor, Kaler Kantho, Samakal, Dhaka Post, RisingBD, Somoy News, and bdnews24 Bangla.
- **Bangladesh Economy, DSE & Startups** (`7`) — Future Startup, LightCastle Partners, Financial Express Economy & Stock Market (via Google News), plus trackers for DSE/macroeconomy, startups/VC/fintech, and Bangladesh Bank monetary policy.
- **Bangladesh Tech, Science & Communities** (`5`) — TrickBD (Latest & Education), Techtunes (via Google News BN), Roar Bangla (via Google News BN), and Bangladesh Telecom/IT/BASIS tracker.

### 04 — Tech-Savvy Tutorials & DIY Tech (`70` feeds)
- **DIY Electronics, Maker, SBC & Microcontrollers** (`11`) — Hackaday, Adafruit, Raspberry Pi Official Blog, Arduino Blog, CNX Software, Make: Magazine, Home Assistant, Seeed Studio, Random Nerd Tutorials, Liliputing, Bambu Lab Blog (3D Printing).
- **Self-Hosting, Homelab & Networking** (`9`) — selfh.st, ServeTheHome, Jeff Geerling, Tailscale, Cloudflare, Packet Pushers, noted.lol, Mariushosting, Techno Tim.
- **Linux, Open Source & SysAdmin** (`16`) — It's FOSS, OMG! Ubuntu, Phoronix, LWN.net, Linuxiac, Arch Linux News, GamingOnLinux, Fedora Magazine, Debian News, Ubuntu Blog, Tecmint, Linux Handbook, FOSS Post, DebugPoint, Linux Uprising, NixOS Announcements.
- **Windows, Android, Tweaks & Tech Fixes** (`14`) — How-To Geek, gHacks, BleepingComputer, XDA Developers, MakeUseOf, Lifehacker, Neowin, Winaero, Android Police, 9to5Google, iFixit News, TorrentFreak, Fossbytes, AskVG.
- **PC Hardware, Benchmarks & Reviews** (`9`) — Tom's Hardware, TechSpot, Ars Technica, Notebookcheck, Guru3D, TechPowerUp, Wccftech, StorageReview, PCWorld.
- **Developer Tutorials & Deep Dives** (`11`) — freeCodeCamp, DEV Community, Hacker News Best, Lobsters, Real Python, Julia Evans, Smashing Magazine, DigitalOcean Tutorials, CSS-Tricks, Rust Blog, Go Blog.

### 05 — Others (`76` feeds)
- **AI, LLMs & Machine Learning** (`13`) — Simon Willison, Hugging Face, OpenAI News, Google DeepMind, MIT Technology Review, Machine Learning Mastery, Lil'Log, Ahead of AI (Sebastian Raschka), MarkTechPost, arXiv cs.AI, The Gradient, BAIR Blog, ScienceDaily AI.
- **Cybersecurity & Privacy** (`12`) — Krebs on Security, The Hacker News, Schneier on Security, Dark Reading, Troy Hunt, EFF Deeplinks, Malwarebytes Labs, Graham Cluley, CISA Advisories, SANS ISC, Google Project Zero, RestorePrivacy.
- **Software Engineering & Tech Architecture** (`15`) — Martin Fowler, GitHub Blog, Netflix TechBlog (Medium), Engineering at Meta, AWS Architecture, Pragmatic Engineer, ByteByteGo, Overreacted, High Scalability, Stripe Engineering, Discord Engineering, Slack Engineering, InfoQ, System Design Newsletter, Spotify Engineering.
- **Science, Space & Math** (`11`) — Quanta Magazine, Phys.org, ScienceDaily, Ars Technica Science, NASA Science, Space.com, Scientific American, New Scientist, Nautilus, WIRED Science, Universe Today.
- **Productivity, Mental Models, Writing & Finance** (`14`) — Farnam Street, Cal Newport, James Clear, Wait But Why, Paul Graham, Scott H Young, The Marginalian, Aeon, Works in Progress, Stratechery, Ness Labs, A Wealth of Common Sense, Big Think, Astral Codex Ten.
- **Tech Culture, Gaming & Media** (`11`) — The Verge, WIRED, NYT Technology, 404 Media, PC Gamer, Rock Paper Shotgun, Rest of World, Engadget, TechCrunch, Eurogamer, Kottke.org.

## Why Some Sites Use `(via Google News)`

Several Bangladeshi newspapers (e.g., Jugantor, Kaler Kantho, Samakal, Dhaka Post, Daily Sun, RisingBD, Somoy News, The Financial Express, New Age, UNB, Dhaka Tribune) and a few engineering sites (All About Circuits, T&D World, Electronics-Lab) either discontinued native RSS, changed endpoints, or sit behind strict Cloudflare bot checks that reject standard RSS pollers. Bridging them via Google News RSS (`https://news.google.com/rss/search?q=site:...`) gives reliable, valid RSS 2.0 XML feeds with zero downtime.

> **Tip about Reddit feeds:** Reddit's `.rss` endpoints (e.g., `https://www.reddit.com/r/ElectricalEngineering/.rss`, `r/PowerSystems`, `r/selfhosted`, `r/homelab`, `r/bangladesh`, `r/LocalLLaMA`) were intentionally omitted from the verified OPMLs because Reddit returns HTTP `429` / login gates to unauthenticated bulk requests. You can add individual subreddits manually inside your desktop/self-hosted RSS reader if your IP isn't rate-limited.

## How to Import

- **Feedly:** Organize Sources → *Import OPML* → select `00-all-categories-master.opml` (or individual category files).
- **Inoreader:** Preferences → *Import/Export* → *Import OPML*.
- **FreshRSS:** Settings (gear icon) → *Subscription management* → *Import / Export* → choose `.opml` file.
- **Miniflux:** Feeds → *Import* → upload `.opml` file.
- **NetNewsWire (macOS/iOS):** File → *Import Subscriptions…*
- **Fluent Reader (Windows/macOS/Linux):** Settings → *Sources* → *Import OPML*.
- **Feeder (Browser/Mobile):** Settings → *Import* → upload `.opml`.
- **Thunderbird:** Account Settings → *Manage Subscriptions* → *Import…*

## Validating Feed Health Anytime

Run the included PowerShell script (`PowerShell 5.1+`, Windows 10/11):

```powershell
# Check all OPML files in this folder
.\validate_feeds.ps1

# Check only the master file quietly and export a CSV report
.\validate_feeds.ps1 -Path .\00-all-categories-master.opml -Quiet -ExportCsv .\health-report.csv

# Check a single category file with longer timeout
.\validate_feeds.ps1 -Path .\02-eee-engineering-bd-power-sector.opml -TimeoutSeconds 15
```
