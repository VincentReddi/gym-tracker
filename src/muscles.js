// Muskel-Zuordnung: welche Muskeln trifft eine Übung?
//
// Übungen legt jeder selbst an, mit freiem Namen und genau einer Muskelgruppe
// (Brust, Rücken, ...). Für die Muskel-Karte reicht das nicht: Bankdrücken
// trifft auch Trizeps und Schulter, und "Beine" ist ein ganzer Block.
//
// Deshalb wird aus dem NAMEN abgeleitet, was trainiert wird – über Regeln mit
// Schlüsselwörtern statt einer Liste fester Namen. "Rudern (breiter Griff)",
// "Breites Rudern" und "rudern weit" landen so in derselben Regel, Tippfehler
// wie "Squads" oder "Rdls" werden mit abgefangen. Es wird nichts gespeichert:
// die Zuordnung entsteht beim Anzeigen, ändert keine Daten und braucht keinen
// Sync. Passt keine Regel, entscheidet die beim Anlegen gewählte Muskelgruppe.
//
// Die gewählte Muskelgruppe dient außerdem zum Auflösen von Mehrdeutigkeiten:
// "Butterfly" unter Rücken ist die Reverse-Variante für die hintere Schulter,
// "Kickbacks" unter Beine sind für den Po, nicht für den Trizeps.

// --- Muskeln ---------------------------------------------------------------
// `parts`: Flächen in der Körpergrafik (Namen aus MuscleMap, src/bodypaths.js).
// `overlay`: Teilfläche, die über einer größeren liegt (vordere/hintere
// Schulter über dem ganzen Deltamuskel) und nur bei Bedarf gezeichnet wird.
export const MUSCLES = {
  chest: { label: 'Brust', parts: ['chest'] },
  frontDelts: { label: 'Vordere Schulter', parts: ['frontDeltoid'], overlay: true },
  sideDelts: { label: 'Seitliche Schulter', parts: ['deltoids'] },
  rearDelts: { label: 'Hintere Schulter', parts: ['rearDeltoid'], overlay: true },
  traps: { label: 'Nacken (Trapez)', parts: ['trapezius'] },
  lats: { label: 'Latissimus', parts: ['upperBack'] },
  midBack: { label: 'Oberer Rücken', parts: ['rhomboids', 'rotatorCuff'] },
  lowerBack: { label: 'Unterer Rücken', parts: ['lowerBack'] },
  biceps: { label: 'Bizeps', parts: ['biceps'] },
  triceps: { label: 'Trizeps', parts: ['triceps'] },
  forearms: { label: 'Unterarme', parts: ['forearm'] },
  abs: { label: 'Bauch', parts: ['abs'] },
  obliques: { label: 'Seitlicher Bauch', parts: ['obliques', 'serratus'] },
  glutes: { label: 'Po', parts: ['gluteal'] },
  quads: { label: 'Oberschenkel vorne', parts: ['quadriceps'] },
  hamstrings: { label: 'Oberschenkel hinten', parts: ['hamstring'] },
  adductors: { label: 'Adduktoren', parts: ['adductors'] },
  calves: { label: 'Waden', parts: ['calves'] },
};

// --- Regeln ----------------------------------------------------------------
// Reihenfolge zählt: die erste passende Regel gewinnt, Spezielles steht daher
// vor Allgemeinem ("Beinbeuger"/"Leg Curl" vor "Curl", "Rumänisches
// Kreuzheben" vor "Kreuzheben"). Geprüft wird gegen den normalisierten Namen:
// klein, Umlaute als ae/oe/ue/ss, Satzzeichen als Leerzeichen.
// `groups`: Regel gilt nur, wenn die Übung unter einer dieser Gruppen angelegt ist.
// p = Hauptmuskeln (zählen voll), s = Nebenmuskeln (zählen halb).
const RULES = [
  // Rücken / hintere Schulter
  { re: /reverse ?(butterfly|fly|flys)|face ?pull|hintere schulter|rear ?delt/, p: ['rearDelts', 'midBack'], s: ['traps'] },
  { re: /butterfly|fliegende|\bflys?\b|pec ?deck/, groups: ['Rücken', 'Schultern'], p: ['rearDelts', 'midBack'], s: ['traps'] },
  { re: /butterfly|fliegende|\bflys?\b|pec ?deck|cable ?cross|crossover|kabelzug ?brust/, p: ['chest'], s: ['frontDelts'] },
  { re: /ueberzu|pull ?over/, p: ['lats'], s: ['chest', 'triceps'] },
  { re: /seitlich\w* hyperext|side hyperext/, p: ['obliques'], s: ['lowerBack'] },
  { re: /hyperext|rueckenstreck|back ?extension/, p: ['lowerBack'], s: ['glutes', 'hamstrings'] },

  // Hüfte / Beine (vor allgemeinem "Curl", "Kreuzheben", "Squat")
  { re: /rumaen|romanian|\brdls?\b|gestreckt\w* (kreuzheben|beine)|stiff ?leg/, p: ['hamstrings', 'glutes'], s: ['lowerBack'] },
  { re: /kreuzheben|deadlift/, p: ['hamstrings', 'glutes', 'lowerBack'], s: ['quads', 'traps', 'forearms'] },
  { re: /hip ?thrust|glute ?bridge|beckenheb|\bbridge\b/, p: ['glutes'], s: ['hamstrings'] },
  { re: /kickback|kick ?back/, groups: ['Beine'], p: ['glutes'], s: ['hamstrings'] },
  { re: /abdukt|abduct/, p: ['glutes'] },
  { re: /addukt|adduct/, p: ['adductors'] },
  { re: /beinstreck|leg ?extension/, p: ['quads'] },
  { re: /beinbeug|leg ?curl|hamstring ?curl/, p: ['hamstrings'] },
  { re: /wade|calf|calves/, p: ['calves'] },
  { re: /bulgar|split ?squat|ausfallschritt|lunge|step ?up/, p: ['quads', 'glutes'], s: ['adductors', 'hamstrings'] },
  { re: /front ?squat|frontkniebeuge/, p: ['quads'], s: ['glutes', 'abs'] },
  { re: /goblet/, p: ['quads', 'glutes'], s: ['adductors', 'abs'] },
  { re: /hack ?squat|beinpresse|leg ?press/, p: ['quads'], s: ['glutes', 'adductors'] },
  { re: /squa[dt]|kniebeuge/, p: ['quads', 'glutes'], s: ['adductors', 'lowerBack'] },

  // Rücken
  { re: /klimmz|pull ?up|chin ?up/, p: ['lats'], s: ['biceps', 'midBack'] },
  { re: /latzug|lat ?pull|pull ?down|\blat\b/, p: ['lats'], s: ['biceps', 'midBack'] },
  { re: /aufrecht\w* rudern|upright ?row/, p: ['sideDelts', 'traps'] },
  { re: /(rudern|row).*(breit|weit|wide)|(breit|weit|wide)\w* (rudern|row)/, p: ['midBack'], s: ['rearDelts', 'lats', 'biceps'] },
  { re: /rudern|\brows?\b|t ?bar/, p: ['lats', 'midBack'], s: ['biceps', 'rearDelts'] },
  { re: /shrug|schulterheb|nackenheb/, p: ['traps'] },

  // Schultern
  { re: /seitheb|seitenheb|seitlich\w* heben|lateral ?raise/, p: ['sideDelts'], s: ['traps'] },
  { re: /frontheb|front ?raise/, p: ['frontDelts'] },
  { re: /schulterdr|overhead ?press|military|arnold|shoulder ?press|\bohp\b|nackendr/, p: ['frontDelts'], s: ['sideDelts', 'triceps'] },

  // Arme (Trizeps vor Brust, damit "Trizepsdrücken" nicht als Brustdrücken zählt)
  { re: /\bdips?\b/, groups: ['Brust'], p: ['chest'], s: ['triceps', 'frontDelts'] },
  { re: /\bdips?\b/, p: ['triceps'], s: ['chest', 'frontDelts'] },
  { re: /trizep|tricep|push ?down|skull|stirndr|french ?press|kickback|kick ?back/, p: ['triceps'] },
  { re: /hammer/, p: ['biceps'], s: ['forearms'] },
  { re: /reverse ?curl|wrist|unterarm|handgelenk|farmer/, p: ['forearms'] },
  { re: /curl|bizep|bicep/, p: ['biceps'] },

  // Brust
  { re: /brust|bankdr|bench|chest|liegestuetz|push ?up|schraegbank|flachbank/, p: ['chest'], s: ['frontDelts', 'triceps'] },

  // Bauch
  { re: /russian ?twist|oblique|woodchop|seitstuetz|side ?plank/, p: ['obliques'], s: ['abs'] },
  { re: /crunch|bauch|sit ?up|leg ?s? ?raise|knee ?raise|beinheb|knieheb|ab ?wheel|ab ?roll|plank|unterarmstuetz/, p: ['abs'], s: ['obliques'] },
];

// Passt keine Regel: grobe Zuordnung über die gewählte Muskelgruppe.
const BY_GROUP = {
  Brust: { p: ['chest'], s: [] },
  Rücken: { p: ['lats'], s: ['midBack'] },
  Schultern: { p: ['sideDelts'], s: ['frontDelts'] },
  Bizeps: { p: ['biceps'], s: [] },
  Trizeps: { p: ['triceps'], s: [] },
  Beine: { p: ['quads'], s: ['hamstrings', 'glutes'] },
  Core: { p: ['abs'], s: ['obliques'] },
};

export function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const cache = new Map();

/**
 * Muskeln einer Übung: { primary: [...], secondary: [...], source }.
 * `source` ist 'rule' (am Namen erkannt), 'group' (nur über die Muskelgruppe)
 * oder 'none' (z.B. "Sonstige" ohne erkennbaren Namen).
 */
export function musclesFor(ex) {
  if (!ex) return { primary: [], secondary: [], source: 'none' };
  const key = ex.name + '|' + ex.muscle;
  if (cache.has(key)) return cache.get(key);
  const n = normalizeName(ex.name);
  let res = null;
  for (const r of RULES) {
    if (r.groups && !r.groups.includes(ex.muscle)) continue;
    if (r.re.test(n)) {
      res = { primary: r.p, secondary: r.s || [], source: 'rule' };
      break;
    }
  }
  if (!res) {
    const g = BY_GROUP[ex.muscle];
    res = g ? { primary: g.p, secondary: g.s, source: 'group' } : { primary: [], secondary: [], source: 'none' };
  }
  cache.set(key, res);
  return res;
}

/**
 * Sätze pro Muskel in den letzten `days` Tagen (inkl. heute).
 * Hauptmuskel zählt einen Satz voll, Nebenmuskel halb – das übliche Maß für
 * Trainingsvolumen pro Muskel. Gewichte spielen bewusst keine Rolle: 8 kg
 * Seitheben und 200 kg Beinpresse wären sonst nicht vergleichbar.
 *
 * Liefert { sets: {muskel: n}, perWeek: {muskel: n}, byExercise: {muskel: {Übungsname: n}} }.
 */
export function muscleVolume(workouts, exerciseById, days, todayDS) {
  const from = shiftDay(todayDS, -(days - 1));
  const sets = {};
  const byExercise = {};
  for (const w of workouts) {
    if (w.date < from || w.date > todayDS) continue;
    const ex = exerciseById(w.exId);
    if (!ex) continue;
    const m = musclesFor(ex);
    const n = w.sets.length;
    const add = (muscle, factor) => {
      sets[muscle] = (sets[muscle] || 0) + n * factor;
      const per = (byExercise[muscle] = byExercise[muscle] || {});
      per[ex.name] = (per[ex.name] || 0) + n * factor;
    };
    m.primary.forEach((mu) => add(mu, 1));
    m.secondary.forEach((mu) => add(mu, 0.5));
  }
  const perWeek = {};
  for (const [k, v] of Object.entries(sets)) perWeek[k] = (v * 7) / days;
  return { sets, perWeek, byExercise };
}

/**
 * Wann wurde jeder Muskel zuletzt als HAUPTmuskel trainiert?
 * Liefert {muskel: 'YYYY-MM-DD'} – nur für Muskeln, die überhaupt vorkommen.
 */
export function lastTrained(workouts, exerciseById) {
  const last = {};
  for (const w of workouts) {
    const ex = exerciseById(w.exId);
    if (!ex) continue;
    for (const mu of musclesFor(ex).primary) {
      if (!last[mu] || w.date > last[mu]) last[mu] = w.date;
    }
  }
  return last;
}

/** 'YYYY-MM-DD' um `delta` Tage verschieben (lokal, ohne UTC-Versatz). */
export function shiftDay(ds, delta) {
  const [y, m, d] = ds.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}
