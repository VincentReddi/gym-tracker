<p align="center">
  <img src="docs/logo.svg" alt="GYM TRACKER" width="480" />
</p>

<p align="center">
  <a href="https://github.com/VincentReddi/gym-tracker/actions/workflows/static.yml">
    <img src="https://github.com/VincentReddi/gym-tracker/actions/workflows/static.yml/badge.svg" alt="Deploy" />
  </a>
  <img src="https://img.shields.io/badge/PWA-installierbar-5A0FC8" alt="PWA" />
  <img src="https://img.shields.io/badge/build-none-brightgreen" alt="No build step" />
  <img src="https://img.shields.io/badge/vanilla-JS-f7df1e" alt="Vanilla JS" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
</p>

<p align="center">
  <b>🔗 <a href="https://vincentreddi.github.io/gym-tracker/?demo">Live-Demo ausprobieren</a></b><br>
  <sub>startet mit Beispieldaten · Änderungen werden nicht gespeichert</sub>
</p>

Eine schlanke, **installierbare** Web-App zum Tracken von Krafttraining: Übungen anlegen,
Workouts mit Sätzen/Gewicht/Wiederholungen loggen, Fortschritt in Charts sehen, die
Trainingsaktivität als Heatmap — und sonntags eine **persönliche KI-Wochenanalyse**.
Läuft komplett im Browser, ohne Build-Schritt, offline-fähig, und synchronisiert optional
über einen privaten GitHub-Gist.

## 📱 Screenshots

<p align="center">
  <img src="docs/screenshots/dashboard.jpg" alt="Dashboard" width="245" />
  &nbsp;
  <img src="docs/screenshots/coach.jpg" alt="KI-Coach" width="245" />
  &nbsp;
  <img src="docs/screenshots/log.jpg" alt="Workout loggen" width="245" />
</p>
<p align="center"><sub>Dashboard &amp; Heatmap · KI-Wochenanalyse · Loggen mit Auto-Vorbelegung</sub></p>

## ✨ Features

- **Dashboard** – Aktivitäts-Heatmap, Monatskennzahlen (Trainings, Volumen, Übungen) und Fortschritts-Chart pro Übung
- **🫀 Muskel-Karte** – Körper von vorne und hinten, eingefärbt nach Sätzen pro Muskel und Woche (7 Tage / 30 Tage / 3 Monate). Die Farben folgen der Studienlage: **grün = 10–20 Sätze, der übliche Zielbereich** für Muskelaufbau. Die Skala gilt für alle Muskeln gleich – für kleine gibt es keinen eigenen belegten Richtwert (Quellen in `src/muscles.js`); bei typischen Hilfsmuskeln (Unterarme, oberer Trapez, vordere Schulter) steht beim Antippen ein Hinweis dazu. Dazu, welche Muskeln länger nicht dran waren. Welche Muskeln eine Übung trifft, erkennt die App am Namen – auch bei selbst angelegten Übungen
- **🎯 Trainingsziel** – 1–2 Sätze, worauf du hinarbeitest („Fokus auf Beine", „Ganzkörper gleichmäßig" …). Der KI-Coach richtet seine Analyse danach aus
- **🤖 KI-Coach** – sonntags (ab 2 Trainings/Woche) eine kompakte, persönliche Analyse deiner Trainingswoche – einmal pro Woche, bezogen auf dein Ziel und die Sätze pro Muskel
- **🏋️ Trainings** – Übungen in fester Reihenfolge zu einem Training mit Namen zusammenstellen (sortieren per Ziehen) und auf der Startseite starten. Beim Loggen stehen dann alle Übungen untereinander, vorausgefüllt mit den Werten vom letzten Mal; Gespeichertes verschwindet aus der Liste. Extra-Übungen, Auslassen und früher Abschließen gehen jederzeit, am Ende gibt es Dauer, Volumen und neue Bestleistungen
- **Loggen** – einzelne Übung mit beliebig vielen Sätzen erfassen; die Werte der letzten Einheit werden **automatisch vorausgefüllt**. **Aufwärmsätze** per Schalter oder Tipp auf die Satznummer (W) – sie werden gespeichert, zählen aber nicht für Volumen, Bestleistungen, Muskel-Karte und Coach. Nicht gespeicherte Eingaben und ein laufendes Training bleiben erhalten, wenn die Seite geschlossen wird
- **Übungen** – beim Anlegen erkennt die App die Muskeln (Haupt- und mittrainierte Muskeln, dieselben wie in der Muskel-Karte) **am Namen**; bei unbekannten Namen hilft die **KI** (höchstens 20× pro Monat und Profil). Per Tipp auf eine Übung lassen sich die Muskeln am Körper oder per Liste anpassen. Löschen entfernt **kaskadierend** auch die zugehörigen Einträge (mit Bestätigung)
- **Verlauf & Fortschritt** – komplette Historie, filterbar; Charts für Max-Gewicht und Volumen inkl. Trend
- **⚙️ Einstellungen** – Übungen einzeln **neu starten** (z. B. nach neuen Geräten im Gym: Gewichte und Bestleistungen beginnen neu, Verlauf und Heatmap bleiben – nichts wird gelöscht), Trainingsziel, Körper der Muskel-Karte, Token & Sync
- **Multi-Device-Sync** – über einen privaten GitHub-Gist, mit konfliktfreiem **Merge** (kein Datenverlust bei parallelen Geräten)
- **📲 Installierbar (PWA)** – „Zum Homescreen hinzufügen", Vollbild, **offline**; auf Mobile mit **Bottom-Navigation** und Touch-Feinschliff

## 🧰 Tech-Stack

- **Vanilla JavaScript** (ES-Module, kein Framework, kein Bundler)
- **[Chart.js](https://www.chartjs.org/)** (selbst gehostet, offline-fähig)
- **localStorage** als Cache · **GitHub Gists** als Sync-Backend
- **Service Worker** + **Web App Manifest** für PWA/Offline · **CSP** ohne Inline-Scripts
- **KI-Coach** über einen kleinen **Deno-Deploy-Proxy** (hält den API-Key server-seitig)
- Deployment über **GitHub Pages** (GitHub Actions)

## 📂 Projektstruktur

```text
gym-tracker/
├── index.html                 # Markup – keine Logik, keine Inline-Handler
├── styles.css                 # Gesamtes Styling
├── manifest.json · sw.js      # PWA (installierbar + offline)
├── icons/                     # App-Icons
├── vendor/chart.umd.min.js    # Chart.js, selbst gehostet
├── src/
│   ├── main.js                # Einstiegspunkt: Event-Verdrahtung + Navigation
│   ├── state.js               # Zustand, localStorage, Merge & Tombstones
│   ├── sync.js                # Gist-Sync: Pull → Merge → entprellter Push
│   ├── auth.js                # Profilwahl + Token-Verwaltung (kein Passwort, siehe SECURITY.md)
│   ├── coach.js               # KI-Wochenanalyse (Frontend)
│   ├── muscles.js             # Übung -> Muskeln (Regeln nach Namen), Sätze pro Muskel, Richtwerte
│   ├── session.js             # Laufendes Training (offene Übungen, nur auf diesem Gerät)
│   ├── draft.js               # Entwurf der Einzel-Eingabe (nur auf diesem Gerät)
│   ├── goal.js                # Trainingsziel (Abfrage nach Update, im Coach-Tab änderbar)
│   ├── classify.js            # Muskelerkennung per KI für unbekannte Übungen (20/Monat)
│   ├── bodypaths.js           # Körper-Umrisse (aus MuscleMap, MIT)
│   ├── whatsnew.js · utils.js
│   └── views/                 # dashboard · plans · training · sets · musclemap · muscleeditor · exercises · log · history · progress · settings
├── worker/                    # KI-Proxy (Deno Deploy) + Setup-Anleitung
└── .github/workflows/static.yml   # Auto-Deploy nach GitHub Pages
```

## 🚀 Lokale Entwicklung

Weil die App ES-Module nutzt, muss sie über **HTTP** ausgeliefert werden (`file://` geht nicht).
Ein beliebiger statischer Server genügt:

```bash
python -m http.server 5510
```

Danach http://localhost:5510 öffnen.

## 🤖 KI-Coach einrichten

Die KI läuft über einen winzigen Proxy, damit der API-Key **nie in den Browser** gelangt.
Komplette Schritt-für-Schritt-Anleitung: **[`worker/README.md`](worker/README.md)** — kurz:

1. Anthropic-API-Key besorgen (+ Spend-Limit als Kostenbremse).
2. [`worker/deno-deploy.js`](worker/deno-deploy.js) bei **Deno Deploy** deployen, `ANTHROPIC_API_KEY` als Secret setzen.
3. Die Proxy-URL in [`src/coach.js`](src/coach.js) bei `AI_ENDPOINT` eintragen.

## 🔐 Sicherheit (ehrlich)

Dies ist eine **statische Seite ohne eigenen Server**. Darum gibt es bewusst **kein
Passwort-Login**: Eine Prüfung im Browser lässt sich in den DevTools immer umgehen — sie wäre
Dekoration, würde aber Passwort-Hashes im öffentlichen Quelltext erfordern, und die sind
offline knackbar. Lieber ehrlich ohne als scheinbar mit.

Was tatsächlich schützt:

- **Deine Daten** – der private **GitHub-Token**. Ohne ihn lädt und speichert die App nichts
  Remotes. Nutze einen *Fine-grained Token* mit ausschließlich `Gists: Read and write`.
  Er bleibt im `localStorage` deines Geräts und lässt sich dort jederzeit wieder löschen.
- **Dein API-Key** – liegt ausschließlich als Environment Variable beim Proxy-Hoster und
  erreicht den Browser nie. Der Proxy selbst ist gegen Missbrauch gehärtet (strikter
  Origin-Check, Rate-Limit, Schema-Validierung) — die letzte Kostenbremse bleibt dein
  **Spend-Limit** bei Anthropic.
- **Gegen eingeschleusten Code** – eine **CSP** ohne Inline-Scripts; `connect-src` erlaubt nur
  GitHub und den eigenen Proxy, der Token kann also nicht abfließen.

Details, Grenzen und wie man eine Lücke meldet: **[SECURITY.md](SECURITY.md)**.

> Für echte Mehrbenutzer-Authentifizierung bräuchte es ein Backend. Das ist bewusst nicht
> Teil dieses Projekts.

## 🤝 Mitmachen

Issues und Pull Requests sind willkommen — siehe **[CONTRIBUTING.md](CONTRIBUTING.md)**.
Sicherheitsprobleme bitte **nicht** als Issue, sondern über
[Security Advisories](https://github.com/VincentReddi/gym-tracker/security/advisories/new).

## 📄 Lizenz

[MIT](LICENSE). Mitgelieferte Fremdbestandteile (Chart.js, die Körper-Umrisse aus
[MuscleMap](https://github.com/melihcolpan/MuscleMap)) und ihre Lizenzen:
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
