# Mitmachen

Danke fürs Interesse! Gym Tracker ist ein kleines Hobbyprojekt — Issues und
Pull Requests sind willkommen.

## Sicherheitsprobleme

**Nicht** als öffentliches Issue melden, sondern über
[Security Advisories](https://github.com/VincentReddi/gym-tracker/security/advisories/new).
Siehe [SECURITY.md](SECURITY.md).

## Lokal entwickeln

Es gibt keinen Build-Schritt. Weil die App ES-Module nutzt, muss sie aber über
HTTP ausgeliefert werden (`file://` funktioniert nicht):

```bash
python -m http.server 5510
```

Dann http://localhost:5510 öffnen. Mit `?demo` startest du den Demo-Modus mit
Beispieldaten, ohne Token und ohne dass etwas gespeichert wird:

```text
http://localhost:5510/?demo
```

### Content-Security-Policy beachten

`index.html` setzt eine CSP. Zwei Dinge, über die man beim Entwickeln stolpert:

- **Keine Inline-Scripts.** `script-src` steht auf `'self'`. Neuer JS-Code
  gehört in eine Datei unter `src/`, nicht in ein `<script>`-Tag und nicht in
  ein `onclick`-Attribut. Events werden zentral in `src/main.js` verdrahtet.
- **Neue externe Hosts müssen eingetragen werden.** Wer eine weitere API
  anspricht, ergänzt deren Host in `connect-src` — sonst blockt der Browser die
  Anfrage. Das betrifft insbesondere einen eigenen `AI_ENDPOINT`
  (siehe [`worker/README.md`](worker/README.md)).

### Service Worker

Der Service Worker cacht die App-Shell. Wenn Änderungen im Browser nicht
ankommen: Hard-Reload, oder in den DevTools unter *Application → Service
Workers* „Unregister". Bei neuen Dateien unter `src/` die Liste `ASSETS` in
`sw.js` ergänzen und `CACHE` hochzählen.

## Code-Stil

[Prettier](https://prettier.io/) mit den Einstellungen in `.prettierrc`:

```bash
npm install
npm run format        # schreibt
npm run format:check  # prüft nur
```

Der Bestand ist noch nicht durchgehend formatiert. Bitte **nur die Dateien
formatieren, die du ohnehin anfasst** — sonst versinkt die inhaltliche
Änderung in einem Reformatierungs-Diff.

## Pull Requests

- Ein Thema pro PR.
- Kurz beschreiben, **warum** die Änderung sinnvoll ist, nicht nur was sie tut.
- Vorher im Browser testen: Demo-Modus, Loggen, Verlauf, und — falls betroffen —
  der Sync mit einem eigenen Gist.
- Keine Secrets, Tokens oder API-Keys im Diff. Der
  [Secret-Scan](.github/workflows/security.yml) läuft automatisch mit.
