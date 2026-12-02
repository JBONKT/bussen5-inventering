# Bussen 5 Inventering

Mobilvänlig fältapp för inventering av fastighet **Bussen 5** (Menigo / Distreal).  
Baseline: **Sodexo 1751** + Bilaga 3. Vanås-utkast = ej i kraft.

## Starta

```bash
git clone https://github.com/JBONKT/bussen5-inventering.git
cd bussen5-inventering
npm install
npm run dev
```

Om du redan har repot: `cd` till klonens rot, sedan `npm install` och `npm run dev`.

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

## Export (CSV och JSON-backup)

Data sparas lokalt i webbläsaren (localStorage + IndexedDB för foton). Exportera från appen när du vill ta en säker kopia eller flytta data till Macen.

### I appen

1. Öppna inventeringsappen (dev eller preview).
2. Gå till export/backup (samma flöde som guidesteget **s12-export**).
3. Välj:
   - **CSV** — tabell med objektfält och `photoCount` (ingen bilddata). Bra för Excel/Sheets.
   - **JSON-backup** — full portabel dump: `meta`, `objects` och `photos` med `dataBase64`.
4. Filen laddas ner i enheten (på Mac ofta `~/Downloads/`).

Filnamn (tidsstämpel):

- `bussen5-inventering-YYYYMMDD-HHMM.csv`
- `bussen5-backup-YYYYMMDD-HHMM.json`

Implementation: `src/lib/export.ts` (`toCsv`, `toJsonBackup`, `downloadText`).

### JSON-backup-format

```json
{
  "meta": { "fastighet": "...", "exportedAt": "ISO-8601", "photoMetaCount": 0 },
  "objects": [ { "id": "...", "status": "ok|ej_besokt|...", "photoIds": [], "...": "..." } ],
  "photos": [ { "id": "...", "objectId": "...", "mimeType": "image/jpeg", "createdAt": "...", "caption": "", "dataBase64": "..." } ]
}
```

Backupfilen kan bli stor (tiotals–hundratals MB) när foton ingår.

### Repo-kopia under `backups/`

Fältbackuper som checkas in ligger i `backups/` (spåras med **Git LFS** — filer över GitHubs ~100 MB-gräns).

```bash
# Krävs en gång per klon/maskin
brew install git-lfs   # eller motsvarande
git lfs install
git lfs pull           # hämta riktigt LFS-innehåll efter clone

# Lägg in en ny export från Downloads
cp ~/Downloads/bussen5-backup-YYYYMMDD-HHMM.json backups/
git add backups .gitattributes README.md
git commit -m "Add field backup YYYYMMDD-HHMM"
git push
```

Aktuell incheckad backup: `backups/bussen5-backup-20261202-0820.json` (55 objekt, 10 foton vid export).

CSV-exporter checkas normalt **inte** in (lätta att återskapa); behåll dem lokalt vid behov.

Se Project-store: `docs/inventeringsapp.md`.
