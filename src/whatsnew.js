// "Was ist neu"-Screen – zeigt nach einem Update einmalig kompakt die Neuerungen.
// Merkt sich die zuletzt gesehene Version in localStorage, damit er nur einmal erscheint.

export const APP_VERSION = '2.6';
const SEEN_KEY = 'gym_seen_version';

const NOTES = [
  {
    icon: '🏋️',
    text: 'Trainings: Stell dir auf der Startseite deinen Ablauf zusammen. Mit „Starten“ stehen beim Loggen alle Übungen untereinander – was du speicherst, verschwindet aus der Liste.',
  },
  {
    icon: '🏆',
    text: 'Am Ende siehst du Dauer, Sätze, Volumen und neue Bestleistungen.',
  },
  {
    icon: '💾',
    text: 'Seite aus Versehen geschlossen? Eingetippte Werte und ein laufendes Training sind beim Öffnen wieder da.',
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
