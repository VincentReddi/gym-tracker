# KI-Coach – Proxy (Setup)

Die KI-Wochenanalyse braucht einen API-Key, der **niemals in den Browser** darf.
Dieser kleine Proxy hält den Key server-seitig und ruft Claude auf. Das Frontend
(GitHub Pages) spricht nur mit dem Proxy.

Umgesetzt über **Deno Deploy** (kostenlos, kein Build, kein CLI). Der Code:
[`deno-deploy.js`](deno-deploy.js).

## 1. Anthropic-API-Key besorgen
1. Konto anlegen bei **https://console.anthropic.com**
2. Etwas Guthaben aufladen (eine Analyse kostet grob **~1–2 Cent**).
3. **Wichtig – Kostenbremse:** unter *Settings → Limits* ein **Spend-Limit** setzen (z. B. 5 $/Monat).
4. Unter *API Keys* einen Key erstellen (`sk-ant-api03-...`) und kopieren.

## 2. Deno Deploy einrichten
1. Anmelden bei **https://dash.deno.com** (mit GitHub).
2. **New Project → Playground** (leeres Playground).
3. Den kompletten Inhalt von [`deno-deploy.js`](deno-deploy.js) einfügen.
4. **Settings → Environment Variables:** Name `ANTHROPIC_API_KEY`, Value = dein Key → **Save**.
5. **Save & Deploy** → die URL kopieren (`https://<name>.deno.dev` bzw. `.deno.net`).

## 3. Frontend verbinden
In [`../src/coach.js`](../src/coach.js) oben `AI_ENDPOINT` auf die Proxy-URL setzen, dann committen + pushen:

```js
export const AI_ENDPOINT = 'https://DEIN-PROJEKT.deno.net';
```

**Zwei Stellen nicht vergessen**, sonst blockt entweder der Browser oder der Proxy:

1. In [`deno-deploy.js`](deno-deploy.js) `ALLOWED_ORIGINS` auf deine eigene Seite setzen
   (z. B. `https://deinname.github.io`) — sonst antwortet der Proxy mit `403`.
2. In [`../index.html`](../index.html) deine Proxy-URL in der `connect-src`-Direktive der
   CSP ergänzen — sonst blockt der Browser die Anfrage, bevor sie rausgeht.

Fertig – ab Sonntag (bei ≥ 2 Trainings) erscheint die Analyse.

## Nach einem Update neu deployen

Der Proxy läuft unabhängig von GitHub Pages. Ändert sich `deno-deploy.js`, muss
der neue Code **von Hand** in den Deno-Playground kopiert und deployt werden –
sonst läuft dort weiter die alte Fassung.

## Was der Proxy annimmt

Der Proxy hat zwei Aufgaben:

- **`{ summary }` – Wochenanalyse** des KI-Coaches, nur sonntags
- **`{ classify: { name } }` – Muskeln einer neuen Übung bestimmen**, jeden Tag.
  Der Name (max. 60 Zeichen) geht an `claude-opus-5-5`. Die Antwort ist per
  JSON-Schema auf die 18 Muskel-Schlüssel aus `src/muscles.js` beschränkt
  (`enum`) und wird im Proxy noch einmal gefiltert. Zurück kommt nur
  `{ primary, secondary }`, also kein freier Text. Die App fragt nur, wenn ihre
  Regeln den Namen nicht kennen, und höchstens 20-mal pro Monat und Profil.

Bei der Wochenanalyse werden nur diese Felder übernommen, alles andere wird verworfen:

| Feld | Inhalt | Grenze |
|---|---|---|
| `uebungen`, `trainingstage`, `gesamtvolumen_kg` … | Trainingsdaten der Woche | Zahlen gedeckelt, Namen max. 60 Zeichen |
| `muskel_saetze` | Sätze pro Muskel (Hauptmuskel 1, mittrainiert 0,5) | nur die 18 Muskelnamen aus `src/muscles.js` |
| `ziel` | Trainingsziel des Nutzers | **einziges Freitextfeld**, max. 280 Zeichen, im Prompt als Nutzerdaten markiert |

Ohne Übungen lehnt der Proxy ab – ein Ziel allein reicht nicht, damit der
Endpoint nicht als allgemeines Claude-Relay taugt.

## Wie der Proxy sich schützt

Ein öffentlicher Endpoint einer statischen Seite kann sich nicht wirklich authentisieren:
Die Seite kann kein Geheimnis halten, und der `Origin`-Header ist nur im Browser verbindlich —
jedes Skript kann ihn frei setzen. Der Proxy macht Missbrauch deshalb **teuer statt unmöglich**:

| Maßnahme | Wogegen |
|---|---|
| strikter Origin-Check (fehlender `Origin` = 403) | Aufrufe per `curl` / Skript |
| nur sonntags (deutsche Zeit, bis 1 Uhr Kulanz) | Dauerbetrieb – an 6 von 7 Tagen antwortet der Proxy gar nicht |
| Rate-Limit pro IP + globale Obergrenze pro Stunde – getrennt für Analyse (5 pro 10 Min.) und Muskelerkennung (20 pro Std.) | Dauerfeuer auf deine Rechnung |
| Größengrenze für den Request-Body (16 KB) | aufgeblähte Prompts |
| strikte Schema-Validierung der Trainingsdaten | Nutzung als offenes Claude-Relay: Freitext kommt nicht durch, es wird nur die erwartete Struktur übernommen |
| keine Upstream-Fehlerdetails nach außen | Rückschlüsse auf Konto/Key |

Alle Grenzwerte stehen oben in `deno-deploy.js` als Konstanten und lassen sich anpassen.
Zum Testen an einem anderen Wochentag `SUNDAY_ONLY` vorübergehend auf `false` setzen.

Lehnt Claudes Sicherheitsfilter eine Anfrage ab, beantwortet sie serverseitig ein
Ausweichmodell (`fallbacks: "default"`). Lehnt auch das ab, bekommt die App ein
neutrales `refused`.

> **Die letzte Verteidigungslinie ist das Spend-Limit** aus Schritt 1.3. Das Rate-Limit liegt
> im Arbeitsspeicher, und Deno Deploy startet Isolates pro Region und beendet sie wieder —
> es ist eine Kostenbremse, kein exakter globaler Zähler. Setz das Spend-Limit.

### Läuft der Proxy?

Einen `debug`-Endpoint gibt es bewusst nicht — er hätte Informationen über den Key
preisgegeben. Ob der Key ankommt, steht stattdessen im **Log** deines Deno-Deploy-Projekts
(Dashboard → dein Projekt → *Logs*): Fehlt die Environment Variable, erscheint dort
`ANTHROPIC_API_KEY fehlt oder ist leer`, und der Aufrufer bekommt nur ein neutrales
`not_configured` zurück.

## Nützliches
- **Modell/Kosten:** in `deno-deploy.js` die Konstante `MODEL` ändern (z. B. `claude-sonnet-5`
  oder `claude-haiku-4-5` für günstiger).
- **Ton/Aufbau der Analyse:** den `SYSTEM_PROMPT` in `deno-deploy.js` anpassen.
- **Andere Plattform?** Die `fetch`-Logik ist Standard – lässt sich genauso auf Cloudflare
  Workers, Vercel oder Val Town betreiben.
