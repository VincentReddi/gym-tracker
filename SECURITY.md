# Sicherheit

## Eine Schwachstelle melden

Bitte **kein öffentliches Issue** für Sicherheitsprobleme.

Nutze stattdessen GitHub Security Advisories:
**[Security → Report a vulnerability](https://github.com/VincentReddi/gym-tracker/security/advisories/new)**

Der Report ist privat sichtbar, bis ein Fix bereitsteht. Eine erste Rückmeldung
gibt es in der Regel innerhalb weniger Tage. Dies ist ein Hobbyprojekt ohne
Bug-Bounty — Dank gibt es trotzdem.

## Wie das Sicherheitsmodell aussieht

Gym Tracker ist eine **statische Seite ohne eigenen Server**. Das ist für die
Einordnung jedes Fundes entscheidend:

| Was               | Wo es liegt                                           | Wer rankommt                                                                 |
| ----------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| Trainingsdaten    | privater GitHub-Gist + `localStorage`                 | wer den GitHub-Token hat                                                     |
| GitHub-Token      | nur `localStorage` des jeweiligen Geräts              | wer physischen Zugriff aufs Gerät hat oder Code auf der Seite ausführen kann |
| Anthropic-API-Key | ausschließlich Environment Variable beim Proxy-Hoster | niemand über das Frontend                                                    |

### Es gibt bewusst kein Passwort-Login

Frühere Versionen hatten eine Passwortabfrage im Browser. Das wurde entfernt,
und zwar nicht aus Bequemlichkeit, sondern weil es aktiv schadete:

- Eine clientseitige Prüfung lässt sich in den DevTools immer umgehen — sie war
  nie ein Zugriffsschutz, sondern Dekoration.
- Um sie zu bauen, mussten **Passwort-Hashes im öffentlichen Quelltext** stehen.
  Unsalted SHA-256 mit bekanntem Prefix ist offline in Sekunden zu knacken. Die
  Hürde war also wirkungslos, der Preis dafür real.

Was die Daten tatsächlich schützt, ist der GitHub-Token. Ohne ihn lädt und
speichert die App nichts Remotes (`src/sync.js`). Für echte
Mehrbenutzer-Authentifizierung bräuchte es ein Backend — das ist bewusst nicht
Teil dieses Projekts.

> **Hinweis für alle, die eine ältere Version dieses Repositories geforkt oder
> geklont haben:** Die damaligen Passwort-Hashes stehen weiterhin in der
> Git-History. Passwörter, die dort verwendet wurden, sind als kompromittiert zu
> behandeln und sollten überall, wo sie sonst noch im Einsatz sind, geändert
> werden.

### GitHub-Token: so eng wie möglich

Nutze einen **Fine-grained Personal Access Token** mit **ausschließlich**
der Berechtigung `Gists: Read and write` — kein Repo-Zugriff, keine weiteren
Scopes, mit Ablaufdatum.

Ein klassischer Token mit `gist`-Scope kann **alle** deine Gists lesen und
schreiben, nicht nur die dieser App. Die Gist-Suche in `src/sync.js`
(`ensureGistId`) listet dafür deine Gists auf.

Über „Token von diesem Gerät entfernen" auf dem Start-Screen lässt sich der
Token jederzeit wieder löschen — wichtig auf geteilten Geräten.

### Content-Security-Policy

`index.html` setzt eine CSP. Der wichtigste Effekt: `connect-src` erlaubt nur
`api.github.com` und den eigenen KI-Proxy. Selbst wenn es jemand schaffen
würde, Code in die Seite zu bekommen, kann dieser den GitHub-Token nicht an
eine fremde Domain schicken. `script-src` steht auf `'self'` — es gibt keine
Inline-Scripts.

Zwei Header lassen sich per `<meta>` nicht setzen und fehlen auf GitHub Pages
deshalb: `frame-ancestors` (Clickjacking) und `X-Content-Type-Options`. Wer das
Projekt hinter einem eigenen Server oder CDN betreibt, sollte beide ergänzen.

**Beim Forken wichtig:** Trägst du in `src/coach.js` einen eigenen
`AI_ENDPOINT` ein, musst du dessen Host in der `connect-src`-Direktive in
`index.html` ergänzen — sonst blockt der Browser die Anfrage.

### KI-Proxy

Der Anthropic-API-Key liegt nur als Environment Variable beim Proxy-Hoster und
erreicht den Browser nie. Das eigentliche Risiko ist deshalb nicht Diebstahl des
Keys, sondern **Missbrauch des Endpoints auf fremde Rechnung**.

Ein öffentlicher Endpoint einer statischen Seite kann sich nicht wirklich
authentisieren: die Seite kann kein Geheimnis halten, und der `Origin`-Header
ist nur im Browser verbindlich — jedes Skript kann ihn frei setzen.
`worker/deno-deploy.js` macht Missbrauch deshalb teuer statt unmöglich:

- strikter Origin-Check (ein **fehlender** `Origin` ist 403, kein Freifahrtschein)
- Rate-Limit pro IP plus globale Obergrenze pro Stunde
- harte Größengrenze für den Request-Body
- strikte Schema-Validierung: akzeptiert wird nur die erwartete
  Trainings-Struktur, aus der ein neuer Prompt gebaut wird. Muskelnamen kommen
  aus einer festen Liste. Einziges Freitextfeld ist das Trainingsziel: höchstens
  280 Zeichen, im Prompt als Nutzerdaten markiert, und nur zusammen mit echten
  Trainingsdaten angenommen. Der Endpoint ist also kein offenes Claude-Relay
- nur sonntags (deutsche Zeit) – an den übrigen Tagen lehnt der Proxy ab
- Die zweite Aufgabe, Muskeln einer neuen Übung bestimmen, nimmt nur einen
  Namen mit höchstens 60 Zeichen an. Die Antwort ist per JSON-Schema auf eine
  feste Liste von 18 Muskel-Schlüsseln beschränkt, freier Text kommt nicht
  zurück. Eigenes Rate-Limit: 20 pro IP und Stunde
- keine Upstream-Fehlerdetails nach außen

**Die letzte Verteidigungslinie ist das Spend-Limit im Anthropic-Konto.**
Setz es (Settings → Limits), bevor du den Proxy öffentlich erreichbar machst.

## Bekannte, bewusst akzeptierte Grenzen

Diese Punkte sind keine Bugs, sondern Folgen der Architektur. Reports dazu
bringen nichts Neues:

- Ohne Backend gibt es keine serverseitige Authentifizierung.
- Der GitHub-Token liegt im `localStorage` und ist damit für Code auf derselben
  Origin erreichbar. Die CSP begrenzt den Schaden, schließt ihn nicht aus.
- „Eine KI-Analyse pro Woche" ist eine Sperre in der App (synchronisiert über
  den Gist), kein serverseitiger Zähler pro Person – der Proxy kennt keine
  Nutzer. Serverseitig begrenzen ihn Sonntags-Sperre, Rate-Limit und das
  Spend-Limit.
- „20 KI-Erkennungen pro Monat" ist ebenfalls eine Sperre in der App (pro
  Profil, synchronisiert), kein serverseitiger Zähler.
- Das Rate-Limit des Proxys liegt im Arbeitsspeicher. Deno Deploy startet
  Isolates pro Region und beendet sie wieder — es ist eine Kostenbremse, kein
  exakter globaler Zähler.
