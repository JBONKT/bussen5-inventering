# Bussen 5 Inventering

Mobilvänlig fältapp för inventering av fastighet **Bussen 5** (Menigo / Distreal).  
Baseline: **Sodexo 1751** + Bilaga 3. Vanås-utkast = ej i kraft.

## Starta

```bash
cd /Users/johan/Desktop/bussen5-inventering
npm install
npm run dev
```

Vite lyssnar på alla nätverksgränssnitt. Öppna den **Network**-URL Vite skriver ut (t.ex. `http://192.168.x.x:5173`) i telefonen på samma Wi‑Fi, eller `http://127.0.0.1:5173` på Macen.

Produktion/preview:

```bash
npm run build
npm run preview
```

## HauHau-guide

Startsidan har kortet **HauHau-guide**: nästa steg, återuppta där du slutade och länkar rakt in i rätt objekt/vy. Guiden fungerar offline i telefonen (stegen ligger i `src/data/guide-steps.json`).

För kopplingen till HauHau (permanent minne, frågor) på Macen — i en **andra** terminal:

```bash
npm run bridge        # :5175 på LAN (0.0.0.0). Endast localhost: BUSSEN5_BRIDGE_HOST=127.0.0.1 npm run bridge
bussen5 start         # guide + HauHau i terminalen
```

Appen anropar bryggan på **samma hostnamn** som sidan (t.ex. `http://192.168.x.x:5175` från telefonen). Överskriv vid behov med `VITE_BRIDGE_URL`.

Bryggan delar framsteg via `~/.hauhau/bussen5/progress.json`: appen skickar objektstatus och manuellt klara steg, HauHau (`bussen5 klar`) skriver tillbaka. Steg du markerar klart i appen sparas även i HauHaus långtidsminne. Uppdatera stegen från HauHau-skillen med `npm run sync-steps`.

**Fält (mobil):** samma Wi‑Fi som Macen → öppna Network-URL för Vite; håll `npm run bridge` igång på Macen. Data sparas lokalt i telefonen även utan brygga; synk sker när bryggan nås. Exponera inte portarna mot internet (ingen portforward).

## Funktioner

- **Ställverk (prio 1):** seedade HT 070636, T1–T3, truckladd 16/17/22/32, kylskenor, övriga elrum + checklistor
- **Objektinventering:** Bilaga 1-ID (LA/LV/UC …)
- Foto via kamera/fil → IndexedDB
- Gaplista vs Bilaga 1
- Export CSV + JSON-backup (foton som base64)
- Offline: localStorage + enkel service worker

Se Project-store: `docs/inventeringsapp.md`.
