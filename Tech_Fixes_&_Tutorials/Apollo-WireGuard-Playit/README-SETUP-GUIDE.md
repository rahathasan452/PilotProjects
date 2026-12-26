# Apollo + WireGuard + playit.gg — Complete Setup & Rebuild Guide

This folder contains your **final, working, zero-drop pure-UDP streaming setup** that bypasses both your PC's wall-port NAT and your home ISP's rotating CGNAT (`<YOUR_ISP_CGNAT_PREFIX>`) without needing a credit card, VPS, or router admin access.

---

## 1. Current Working Setup (Already Running!)

Everything runs automatically as Windows services and **auto-starts after PC reboot**.

| Component | Details |
|---|---|
| **Windows WireGuard Service** | `WireGuardTunnel$wg-apollo` (`Running`, auto-start) |
| **Live Server Config** | `C:\ProgramData\WireGuard\wg-apollo.conf` (backup in this folder as `wg-apollo-server-backup.conf`) |
| **PC WireGuard IP & Port** | `10.66.66.1/24`, UDP **`51820`**, `MTU = 1280` |
| **playit.gg Agent Service** | `playitd` (`Running`, auto-start; secret in `C:\ProgramData\playit_gg\playit.toml`) |
| **playit.gg Public UDP Tunnel** | **`<YOUR_PLAYIT_HOST>:<YOUR_PLAYIT_PORT>`** → forwards to `127.0.0.1:51820` |
| **Phone 1 (`sun`)** | `10.66.66.2/32` — `wg-sun.conf` / `wg-sun-qr.png` |
| **Phone 2 (`madprince`)** | `10.66.66.3/32` — `wg-madprince.conf` / `wg-madprince-qr.png` |
| **Artemis PC IP to Connect To** | **`10.66.66.1`** |
| **Windows Firewall Rules Kept** | `WireGuard-UDP-51820-In`, `Apollo-WireGuard-Subnet-In` (`10.66.66.0/24`), `Playit-Agent-In` |
| **PC Streaming Optimizations** | `Transmit Buffers = 128` (max), `Receive Buffers = 512`, `Interrupt Moderation = Disabled`, `Flow Control = Disabled`, `EEE / Green Ethernet = Disabled`, `NetworkThrottlingIndex = 0xFFFFFFFF`, auto-restart on crash for `wg-apollo` & `playitd` |
| **Backup VPN** | **Tailscale** remains installed untouched (`Tailscale-UDP-41641-In` and `tailscale-keepalive.ps1` removed) |

> **Security note:** Keep `wg-sun.conf`, `wg-madprince.conf`, `wg-sun-qr.png`, `wg-madprince-qr.png`, and `wg-apollo-server-backup.conf` private — they contain your WireGuard encryption keys.

---

## 2. How It Works (Simple Picture)

```text
Phone (sun / 10.66.66.2)
   │  (Pure UDP, encrypted by WireGuard, split-tunnel only 10.66.66.0/24)
   ▼
playit.gg Public UDP Address (<YOUR_PLAYIT_HOST>:<YOUR_PLAYIT_PORT>)
   │  (Forwards pure UDP outward-in; ignores rotating CGNAT & wall-port NAT)
   ▼
PC playitd service ──► 127.0.0.1:51820 ──► wg-apollo (10.66.66.1) ──► Apollo
```

- **Why 0% frame drops?** Pure **UDP** end-to-end (unlike Tailscale's `bom` relay, which forces UDP video over TCP and drops ~80% of frames).
- **Why ~129 ms ping?** Physical distance to `playit.gg`'s free Singapore/Asia relay (~56 ms PC→playit + ~73 ms phone→playit).
- **Does it slow down normal phone internet?** **No** — `AllowedIPs = 10.66.66.0/24` means **only** Artemis traffic uses WireGuard.

---

## 3. Daily Use & Best Artemis Settings

### Connecting From `sun` (or `madprince`)
1. Turn **Tailscale OFF** on the phone *(Android allows only 1 active VPN at a time; leave Tailscale ON on your PC as a backup)*.
2. Open the **WireGuard** app → toggle **`apollo` ON**.
3. Open **Artemis** → connect to **`10.66.66.1`**.

*(If setting up a phone again, open WireGuard → `+` → **Scan from QR code** → scan `wg-sun-qr.png` or `wg-madprince-qr.png`.)*

### Recommended Artemis Settings (Lowest Mouse Lag on ~129 ms)
- **Frame Pacing:** **`Lowest Latency`** *(biggest win — removes extra buffering delay)*
- **Resolution / FPS:** `1920x1080` at **`60 FPS`** (or `90/120 FPS` if your display supports it)
- **Codec / Bitrate:** **`HEVC (H.265)`**, **`8–15 Mbps`** *(keeps packets light so nothing queues)*
- **Desktop use:** Enable **Remote Desktop / Native Mouse** mode in Artemis
- **Network hygiene:** Keep PC on **Ethernet** (keep Wi-Fi off) and phone on **5 GHz Wi-Fi**

### Recommended Steam Link Settings (Valve Pure-UDP Relay)
- Turn **OFF** both WireGuard and Tailscale on the phone so Steam Link uses Valve's own nearby relay directly.
- **PC (Steam → Settings → Remote Play):** Enable **Remote Play** and **Hardware Encoding** (under Advanced Host Options).
- **Phone (Steam Link → Settings → Streaming):** Video **`Fast`** (or `Balanced`), Bandwidth **`15 Mbps`**, **HEVC Video: Enabled**, **Low Latency Networking: Enabled**.
- **Applied PC Network Optimizations (for both WireGuard + `playit.gg` and Steam Link):**
  - `Playit-Agent-In` Inbound Allow rule for `C:\Program Files\playit_gg\bin\playitd.exe`
  - Ethernet adapter: `Transmit Buffers = 128` (hardware max), `Receive Buffers = 512`, `Interrupt Moderation = Disabled`, `Flow Control = Disabled`, `Advanced EEE / Energy Efficient Ethernet / Green Ethernet = Disabled`
  - Windows multimedia unthrottling: `HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\NetworkThrottlingIndex = 0xFFFFFFFF` (original default was `10`)
  - Auto-restart on crash enabled for `WireGuardTunnel$wg-apollo` and `playitd` (restarts after 5 seconds)
  - *(Note: Ethernet `-NoRestart` settings and `NetworkThrottlingIndex` take full effect after your next normal PC reboot.)*

### Quick Health Checks (PowerShell on PC)
```powershell
Get-Service 'WireGuardTunnel$wg-apollo', playitd
& "C:\Program Files\playit_gg\bin\playit.exe" status
ping -n 4 10.66.66.2
```

---

## 4. Fresh PC Setup — Easy GUI-Only DIY Guide (No Commands!)

If you ever move to a fresh Windows PC and want to set everything up **using only clicks (zero PowerShell/CMD)**, follow these 5 steps:

### Step 1 — Install WireGuard & `playit.gg` (Normal Installers)
1. **WireGuard for Windows:** Download and install from https://www.wireguard.com/install/
2. **`playit.gg` for Windows:** Download and install the Windows `.msi` installer from https://playit.gg/download
3. **WireGuard on Android (`sun` / `madprince`):** Install the official **WireGuard** app from the **Google Play Store**.

### Step 2 — Link `playit.gg` & Create Your Free UDP Tunnel (Browser)
1. Open the **`playit`** app from the Windows Start Menu (or click the **playit** icon in your taskbar system tray).
2. Click/open the claim link it shows in your browser (sign in free — no credit card required) and click **Approve / Add Agent**.
3. Go to **https://playit.gg/account/tunnels** → click **Add Tunnel**:
   - **Tunnel Type:** **Custom UDP** (or **Other software → UDP**)
   - **Local IP:** **`127.0.0.1`**
   - **Local Port:** **`51820`**
   - **Region / Address:** **Automatic (Free)**
4. Click **Create tunnel**, then copy and save the public address it gives you (for example: `xxxx.tun.ply.gg:<PORT>`).

### Step 3 — Create the Server Tunnel in WireGuard Windows GUI
1. Open the **WireGuard** app on your PC.
2. Click the small down-arrow next to **Add Tunnel** (bottom-left) → choose **Add empty tunnel…**.
   - WireGuard automatically fills in your `PrivateKey` and shows your **`Public key`** at the top.
   - **Copy your PC's `Public key`** (keep it handy for your phone!).
3. Set **Name** to `wg-apollo`.
4. **Keep the `PrivateKey = ...` line**, and make the box look like this:
   ```ini
   [Interface]
   PrivateKey = <leave the auto-generated key here>
   Address = 10.66.66.1/24
   ListenPort = 51820
   MTU = 1280
   ```
   *(Do **not** click Activate yet — we will add your phone's key in Step 5.)*
5. Click **Save**.

### Step 4 — Create the Tunnel in WireGuard Android App (No QR Needed!)
1. Open **WireGuard** on your phone (`sun`) → tap the **`+`** button → tap **Create from scratch**.
2. Fill in the **Interface** section:
   - **Name:** `apollo`
   - **Private key:** Tap the **generate (circular arrows)** button — it automatically creates both keys.
   - **Copy your phone's `Public key`** (you'll paste it into your PC in Step 5).
   - **Addresses:** `10.66.66.2/32` *(for a 2nd phone like `madprince`, use `10.66.66.3/32`)*
   - **MTU:** `1280`
3. Tap **Add Peer** and fill in:
   - **Public key:** Paste your **PC's `Public key`** from Step 3.
   - **Endpoint:** Paste your **`playit.gg` address** from Step 2 (e.g., `xxxx.tun.ply.gg:<PORT>`).
   - **Allowed IPs:** `10.66.66.0/24` *(important — keeps normal phone internet off the tunnel!)*
   - **Persistent keepalive:** `20`
4. Tap the **Save** (floppy disk) icon at the top-right.

### Step 5 — Pair Phone → PC & Allow Through Windows Firewall (GUI)
1. **Add phone to PC WireGuard:**
   - On your PC WireGuard app, select `wg-apollo` → click **Edit**.
   - At the bottom of the text box, add:
     ```ini

     [Peer]
     PublicKey = <paste your phone's Public key here>
     AllowedIPs = 10.66.66.2/32
     ```
     *(To add a 2nd phone later, add another `[Peer]` block with its Public key and `AllowedIPs = 10.66.66.3/32`.)*
   - Click **Save**, then click **Activate** (status turns **Active**).
   - *(Tip: The WireGuard GUI automatically sets secure file permissions and auto-starts on reboot!)*
2. **Allow through Windows Firewall (GUI):**
   - Press the **`Win`** key → search and open **Windows Defender Firewall with Advanced Security**.
   - Click **Inbound Rules** (left sidebar) → click **New Rule…** (right sidebar).
   - **Rule 1 (WireGuard port):** Choose **Port** → Next → **UDP** + Specific local ports: **`51820`** → Next → **Allow the connection** → Next → keep **Domain, Private, Public** all checked → Next → Name: `WireGuard UDP 51820` → **Finish**.
   - **Rule 2 (Apollo over WireGuard):** Click **New Rule…** → choose **Custom** → Next → **All programs** → Next → Protocol type: **Any** → Next → under **Which remote IP addresses**, choose **These IP addresses** → **Add…** → type **`10.66.66.0/24`** → OK → Next → **Allow the connection** → Next → keep **Domain, Private, Public** all checked → Next → Name: `Apollo WireGuard Subnet` → **Finish**.
3. **Connect!**
   - On your phone, turn **Tailscale OFF**, toggle **`apollo` ON** in WireGuard.
   - Open **Artemis** → tap **`+`** (Add PC manually) → type **`10.66.66.1`** → pair and stream!

*(Shortcut if you kept this backup folder: On a fresh PC, just open WireGuard GUI → **Import tunnel(s) from file…** → pick `wg-apollo-server-backup.conf` → click **Activate**, then do the 2 Firewall GUI rules and `playit` claim step!)*

---

## 5. Optional: Rebuild Using Commands (PowerShell)

### Step A — Install WireGuard and `playit`
```powershell
winget install --id WireGuard.WireGuard --exact --accept-package-agreements --accept-source-agreements
winget install --id DevelopedMethods.playit --exact --accept-package-agreements --accept-source-agreements
```

### Step B — Generate Keys (or Reuse Backup Configs)
- **Fastest:** If you still have this folder's backup configs, skip key generation and copy `wg-apollo-server-backup.conf` to `C:\ProgramData\WireGuard\wg-apollo.conf`.
- **Fresh keys:** In PowerShell:
  ```powershell
  $wg = "C:\Program Files\WireGuard\wg.exe"
  $srvPriv = (& $wg genkey).Trim(); $srvPub = ($srvPriv | & $wg pubkey).Trim()
  $sunPriv = (& $wg genkey).Trim(); $sunPub = ($sunPriv | & $wg pubkey).Trim()
  ```
  - Server config (`C:\ProgramData\WireGuard\wg-apollo.conf`):
    ```ini
    [Interface]
    PrivateKey = <srvPriv>
    Address = 10.66.66.1/24
    ListenPort = 51820
    MTU = 1280

    [Peer]
    PublicKey = <sunPub>
    AllowedIPs = 10.66.66.2/32
    ```
  - Phone config (`wg-sun.conf`):
    ```ini
    [Interface]
    PrivateKey = <sunPriv>
    Address = 10.66.66.2/32
    MTU = 1280

    [Peer]
    PublicKey = <srvPub>
    Endpoint = <YOUR_PLAYIT_HOST>:<YOUR_PLAYIT_PORT>
    AllowedIPs = 10.66.66.0/24
    PersistentKeepalive = 20
    ```

### Step C — Lock Permissions, Install Service & Firewall (Run as Administrator)
```powershell
icacls "C:\ProgramData\WireGuard\wg-apollo.conf" /inheritance:r /grant:r "SYSTEM:(F)" "Administrators:(F)"
& "C:\Program Files\WireGuard\wireguard.exe" /installtunnelservice "C:\ProgramData\WireGuard\wg-apollo.conf"

New-NetFirewallRule -Name "WireGuard-UDP-51820-In" -DisplayName "WireGuard UDP 51820 (Inbound)" -Enabled True -Direction Inbound -Action Allow -Profile Any -Protocol UDP -LocalPort 51820
New-NetFirewallRule -Name "Apollo-WireGuard-Subnet-In" -DisplayName "Apollo over WireGuard Subnet (10.66.66.0/24)" -Enabled True -Direction Inbound -Action Allow -Profile Any -RemoteAddress "10.66.66.0/24"
```
Verify:
```powershell
Get-Service 'WireGuardTunnel$wg-apollo'
Get-NetIPAddress -InterfaceAlias "wg-apollo" -AddressFamily IPv4
```
*(Should show `Running` and `10.66.66.1`.)*

### Step D — Link `playit.gg` & Create the Free Custom UDP Tunnel
1. Run:
   ```powershell
   & "C:\Program Files\playit_gg\bin\playit.exe" setup
   ```
2. Open the printed `https://playit.gg/claim/...` URL in your browser and approve the agent.
3. Go to **https://playit.gg/account/tunnels** → **Add Tunnel**:
   - Type: **Custom UDP** (or **UDP**)
   - Local IP: **`127.0.0.1`**
   - Local Port: **`51820`**
   - Region: **Automatic (Free)**
4. Copy the generated address (`xxxx.tun.ply.gg:port`) into `Endpoint =` in `wg-sun.conf`.

### Step E — Generate a QR Code for Your Phone
```powershell
python -m pip install qrcode[pil]
python -c "import qrcode, pathlib; img=qrcode.make(pathlib.Path(r'wg-sun.conf').read_text()); img.save('wg-sun-qr.png')"
```
Scan `wg-sun-qr.png` in the **WireGuard** Android app, turn it **ON**, and add **`10.66.66.1`** in **Artemis**.

---

## 6. How to Lower Latency Later (Without Rebuilding!)

Because WireGuard is already set up on both your PC and phone, upgrading later only means changing **one line (`Endpoint = ...`)**:

| Option | Cost | Expected Latency | Frame Drops | Works on Mobile Data? |
|---|---|---|---|---|
| **playit.gg (current)** | Free | ~129 ms | 0% | Yes |
| **Oracle Cloud Always Free VPS (Mumbai/Hyderabad)** | Free forever* | ~80–85 ms | 0% | Yes |
| **Home ISP Fixed NAT IP or Real IP (`PPPoE: <YOUR_PPPOE_ID>`)** | Free / ~100–300 BDT/mo | ~26 ms direct | 0% | Home Wi-Fi only |
| **Dhaka / Bangladesh VPS running WireGuard** | ~300–500 BDT/mo | ~18–25 ms | 0% | Yes (everywhere) |

*\*Requires a card for account verification only.*

---

## 7. How to Undo / Uninstall Everything (Admin PowerShell)

```powershell
# Uninstall WireGuard + playit.gg setup
& "C:\Program Files\WireGuard\wireguard.exe" /uninstalltunnelservice wg-apollo
Remove-NetFirewallRule -Name "WireGuard-UDP-51820-In" -ErrorAction SilentlyContinue
Remove-NetFirewallRule -Name "Apollo-WireGuard-Subnet-In" -ErrorAction SilentlyContinue
Remove-NetFirewallRule -Name "Playit-Agent-In" -ErrorAction SilentlyContinue
Remove-Item "C:\ProgramData\WireGuard\wg-apollo.conf" -ErrorAction SilentlyContinue
winget uninstall --id DevelopedMethods.playit --exact
winget uninstall --id WireGuard.WireGuard --exact

# Undo PC network optimizations (restore Windows defaults)
Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile" -Name "NetworkThrottlingIndex" -Value 10 -Type DWord
Set-NetAdapterAdvancedProperty -Name "Ethernet" -DisplayName "Interrupt Moderation" -DisplayValue "Enabled"
Set-NetAdapterAdvancedProperty -Name "Ethernet" -DisplayName "Flow Control" -DisplayValue "Rx & Tx Enabled"
Set-NetAdapterAdvancedProperty -Name "Ethernet" -DisplayName "Energy Efficient Ethernet" -DisplayValue "Enabled"
Set-NetAdapterAdvancedProperty -Name "Ethernet" -DisplayName "Green Ethernet" -DisplayValue "Enabled"
Set-NetAdapterAdvancedProperty -Name "Ethernet" -DisplayName "Advanced EEE" -DisplayValue "Enabled"
```
