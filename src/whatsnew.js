// "Was ist neu"-Screen – zeigt nach einem Update einmalig kompakt die Neuerungen.
// Merkt sich die zuletzt gesehene Version in localStorage, damit er nur einmal erscheint.

export const APP_VERSION = '2.5';
const SEEN_KEY = 'gym_seen_version';

const NOTES = [
  {
    icon: '🫀',
    text: 'Muskel-Karte auf dem Dashboard: welche Muskeln wie viel bekommen. Grün heißt 10–20 Sätze pro Woche – laut Studienlage der übliche Zielbereich für Muskelaufbau.',
  },
  {
    icon: '🎯',
    text: 'Dein Trainingsziel: Sag dem KI-Coach in 1–2 Sätzen, worauf du hinarbeitest – die Wochenanalyse richtet sich danach.',
  },
  {
    icon: '🤖',
    text: 'Der KI-Coach sieht jetzt, welche Muskeln du trainiert hast. Die Analyse gibt es einmal pro Woche am Sonntag.',
  },
  {
    icon: '🧠',
    text: 'Neue Übungen: Die Muskeln werden automatisch erkannt – bei unbekannten Namen per KI (20× pro Monat). Tipp auf eine Übung, um sie anzupassen.',
  },
  {
    icon: '🔥',
    text: 'Aufwärmsätze: Beim Loggen auf die Satznummer tippen macht ein „W" daraus – der Satz wird gespeichert, zählt aber nicht für Volumen, Bestleistungen und Muskel-Karte.',
  },
  {
    icon: '⚙️',
    text: 'Neue Einstellungen (Zahnrad oben rechts): Übungen einzeln neu starten – z. B. nach neuen Geräten. Verlauf und Heatmap bleiben.',
  },
  {
    icon: '📅',
    text: 'Behoben: Trainings landen nicht mehr am Vortag, wenn die App über Nacht offen war.',
  },
];

let onClosed = null;

/** Callback, sobald der Screen geschlossen wurde (z.B. um danach nach dem Ziel zu fragen). */
export function onWhatsNewClosed(cb) {
  onClosed = cb;
}

/** Zeigt den Screen, wenn diese Version noch nicht gesehen wurde. Gibt zurück, ob er erscheint. */
export function maybeShowWhatsNew() {
  if (localStorage.getItem(SEEN_KEY) === APP_VERSION) return false;
  return showWhatsNew();
}

/** Zeigt den Screen in jedem Fall (z.B. aus den Einstellungen). */
export function showWhatsNew() {
  const list = document.getElementById('whatsnew-list');
  if (!list) return false;
  const v = document.getElementById('whatsnew-version');
  if (v) v.textContent = 'Version ' + APP_VERSION;
  list.innerHTML = NOTES.map(
    (n) =>
      `<li style="display:flex;gap:12px;align-items:flex-start;">
        <span style="font-size:20px;line-height:1.3;">${n.icon}</span>
        <span style="font-size:14px;color:var(--text);line-height:1.5;">${n.text}</span>
      </li>`
  ).join('');
  document.getElementById('whatsnew-screen').style.display = 'flex';
  list.scrollTop = 0;
  return true;
}

export function dismissWhatsNew() {
  localStorage.setItem(SEEN_KEY, APP_VERSION);
  const el = document.getElementById('whatsnew-screen');
  if (el) el.style.display = 'none';
  const cb = onClosed;
  onClosed = null;
  if (cb) cb();
}
