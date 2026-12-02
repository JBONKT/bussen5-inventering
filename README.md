# Bussen 5 Inventering

Mobilvänlig fältapp för inventering av fastighet **Bussen 5** (Menigo / Distreal).  
Baseline: **Sodexo 1751** + Bilaga 3. Vanås-utkast = ej i kraft.

## Starta

```bash
cd /Users/johan/Desktop/bussen5-inventering
npm install
npm run dev
```

Öppna URL:en Vite skriver ut (vanligen `http://127.0.0.1:5173`).

Produktion/preview:

```bash
npm run build
npm run preview
```

## HauHau-guide

Startsidan har kortet **HauHau-guide**: nästa steg, återuppta där du slutade och länkar rakt in i rätt objekt/vy. Guiden fungerar offline i telefonen (stegen ligger i `src/data/guide-steps.json`).

För kopplingen till HauHau (permanent minne, frågor) på Macen:

```bash
npm run bridge        # lokal brygga på http://127.0.0.1:5175, lyssnar bara på localhost
bussen5 start         # i terminalen: guide + HauHau
```

Bryggan delar framsteg via `~/.hauhau/bussen5/progress.json`: appen skickar objektstatus och manuellt klara steg, HauHau (`bussen5 klar`) skriver tillbaka. Steg du markerar klart i appen sparas även i HauHaus långtidsminne. Uppdatera stegen från HauHau-skillen med `npm run sync-steps`.

## Funktioner

- **Ställverk (prio 1):** seedade HT 070636, T1–T3, truckladd 16/17/22/32, kylskenor, övriga elrum + checklistor
- **Objektinventering:** Bilaga 1-ID (LA/LV/UC …)
- Foto via kamera/fil → IndexedDB
- Gaplista vs Bilaga 1
- Export CSV + JSON-backup (foton som base64)
- Offline: localStorage + enkel service worker

Se Project-store: `docs/inventeringsapp.md`.
