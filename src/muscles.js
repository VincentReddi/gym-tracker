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

export const MUSCLE_KEYS = Object.keys(MUSCLES);

// Für die Muskel-Auswahl im Editor: dieselben Muskeln wie in der Karte,
// nach Körperregion sortiert.
export const MUSCLE_REGIONS = [
  { label: 'Brust & Schultern', keys: ['chest', 'frontDelts', 'sideDelts', 'rearDelts'] },
  { label: 'Rücken', keys: ['lats', 'midBack', 'traps', 'lowerBack'] },
  { label: 'Arme', keys: ['biceps', 'triceps', 'forearms'] },
  { label: 'Rumpf', keys: ['abs', 'obliques'] },
  { label: 'Beine', keys: ['glutes', 'quads', 'hamstrings', 'adductors', 'calves'] },
];

// Die grobe Muskelgruppe (Brust, Rücken, ...) ergibt sich aus dem ersten
// Hauptmuskel – so sprechen Übungsliste und Muskel-Karte dieselbe Sprache.
const GROUP_OF = {
  chest: 'Brust',
  frontDelts: 'Schultern',
  sideDelts: 'Schultern',
  rearDelts: 'Schultern',
  traps: 'Rücken',
  lats: 'Rücken',
  midBack: 'Rücken',
  lowerBack: 'Rücken',
  biceps: 'Bizeps',
  forearms: 'Bizeps',
  triceps: 'Trizeps',
  abs: 'Core',
  obliques: 'Core',
  glutes: 'Beine',
  quads: 'Beine',
  hamstrings: 'Beine',
  adductors: 'Beine',
  calves: 'Beine',
};

export function groupFor(primary) {
  return (primary && GROUP_OF[primary[0]]) || 'Sonstige';
}

/**
 * Prüft eine Muskel-Auswahl { primary, secondary, source } und räumt sie auf:
 * nur bekannte Muskeln, keine Doppelten, nichts zugleich Haupt- und Nebenmuskel.
 * Liefert null, wenn kein Hauptmuskel übrig bleibt.
 */
export function cleanSelection(sel, source) {
  if (!sel || typeof sel !== 'object') return null;
  const ok = (a) => (Array.isArray(a) ? [...new Set(a.filter((k) => MUSCLES[k]))] : []);
  const primary = ok(sel.primary).slice(0, 4);
  const secondary = ok(sel.secondary).filter((k) => !primary.includes(k)).slice(0, 6);
  if (!primary.length) return null;
  const src = source || sel.source;
  return { primary, secondary, source: src === 'ai' ? 'ai' : 'user' };
}

// --- Wie viel ist genug? ---------------------------------------------------
// Sätze pro Muskel und Woche, "fraktional" gezählt wie in der neueren
// Dose-Response-Forschung: ein Satz zählt für den Hauptmuskel 1, für
// mittrainierte Muskeln 0,5 (Pelland et al., Sports Medicine 2025).
//
// Einordnung nach Studienlage (Muskelaufbau, gesunde Erwachsene):
// - Schoenfeld, Ogborn & Krieger 2017 (J Sports Sci): mehr Zuwachs von
//   unter 5 über 5–9 zu 10+ Sätzen pro Woche.
// - Baz-Valle et al. 2022 (J Hum Kinet): 12–20 Sätze als Standardempfehlung,
//   mehr als 20 ohne klaren Zusatznutzen.
// - ACSM Position Stand 2026: etwa 10 Sätze pro Muskelgruppe und Woche,
//   jeden Muskel mindestens zweimal pro Woche.
// - Pelland et al. 2025: Zuwachs steigt mit dem Volumen, aber mit deutlich
//   abnehmendem Ertrag – über ~20 bringt jeder weitere Satz wenig.
// Mehr als 20 ist also nicht schädlich, aber selten nötig. Grün heißt deshalb
// 10–20 ("optimal"), darüber bleibt es grün mit eigenem Ton.
//
// Kleine Muskeln (Unterarme, Nacken, Waden, Bauch ...): Einen eigenen, belegten
// Wochenwert gibt es für sie nicht – die Empfehlungen oben sind über Muskeln
// gemittelt, gemessen vor allem an Oberschenkeln, Brust, Bizeps und Trizeps.
// Dazu gilt: Nur mittrainierte Muskeln wachsen teils weniger als der
// Hauptmuskel. Statt einen Wert zu erfinden, unterscheidet die App deshalb:
// Ein Muskel, der im Zeitraum NUR nebenbei mittrainiert wurde und unter 10
// Sätzen bleibt, gilt nicht als "wenig", sondern als "nur mittrainiert"
// (neutral). Kommt er auch so auf 10+, zählt er normal – die fraktionale
// Zählung sagt laut Pelland et al. das Wachstum am besten voraus.
//
// Was es für einzelne kleine Muskeln gibt (Stand Dez. 2026):
// - Waden: Kassiano et al. 2024 (Int J Sports Med): 12 Sätze/Woche brachten am
//   äußeren Wadenmuskel mehr Zuwachs als 6 – passt zur allgemeinen Skala.
// - Mittraining wirkt, aber schwächer: Rudern ließ die Armbeuger etwa halb so
//   stark wachsen wie Curls (≈5 % vs. 11 %) – stützt den Faktor 0,5. Gentil et
//   al. 2013/2015: Curls zusätzlich zum Latzug brachten keinen Mehrzuwachs.
// - Unterarme, Bauch, Nacken: keine Studie gefunden, die Satzzahlen vergleicht.
//   Es kursieren nur Trainer-Schätzungen; die übernimmt die App nicht als Norm.
export const ZONES = [
  { key: 'none', from: 0, label: 'nicht trainiert', color: '#2a2a2a' },
  { key: 'low', from: 0.01, label: 'wenig', range: 'unter 5', color: '#8a3b1a' },
  { key: 'mid', from: 5, label: 'ausbaufähig', range: '5–9', color: '#d49a12' },
  { key: 'optimal', from: 10, label: 'optimal', range: '10–20', color: '#c8ff00' },
  { key: 'high', from: 20.01, label: 'sehr viel', range: 'über 20', color: '#4dff91' },
];

/**
 * Ruhige Darstellung für Muskeln, die nur nebenbei mittrainiert wurden –
 * dasselbe gedämpfte Oliv wie "mittrainiert" im Muskel-Editor, damit Karte
 * und Editor dieselbe Farbe für dasselbe benutzen.
 */
export const INDIRECT_ZONE = { key: 'indirect', label: 'nur mittrainiert', color: '#5f7a0a' };

/**
 * Zone eines Muskels: `perWeek` = Sätze pro Woche (fraktional), `direct` =
 * davon direkte Sätze als Hauptmuskel. Nur mittrainiert und unter 10 -> neutral.
 */
export function zoneForMuscle(perWeek, direct) {
  if (perWeek > 0 && !(direct > 0) && perWeek < 10) return INDIRECT_ZONE;
  return zoneFor(perWeek);
}

/** Zone für einen Wert in Sätzen pro Woche. */
export function zoneFor(perWeek) {
  let z = ZONES[0];
  for (const zone of ZONES) if (perWeek >= zone.from) z = zone;
  return z;
}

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
/** Nur die Regeln: erkennt der Name eine bekannte Übung? Sonst null. */
export function detectMuscles(name, group) {
  const n = normalizeName(name);
  if (!n) return null;
  for (const r of RULES) {
    if (r.groups && !r.groups.includes(group)) continue;
    if (r.re.test(n)) return { primary: r.p, secondary: r.s || [], source: 'rule' };
  }
  return null;
}

/**
 * Muskeln einer Übung. Reihenfolge:
 * 1. selbst festgelegt oder von der KI zugeordnet (`ex.muscles`, wird gespeichert)
 * 2. am Namen erkannt (Regeln, wird nicht gespeichert – verbessert sich mit der App)
 * 3. grob über die Muskelgruppe
 */
export function musclesFor(ex) {
  if (!ex) return { primary: [], secondary: [], source: 'none' };
  const own = ex.muscles && cleanSelection(ex.muscles);
  if (own) return own;
  const key = ex.name + '|' + ex.muscle;
  if (cache.has(key)) return cache.get(key);
  let res = detectMuscles(ex.name, ex.muscle);
  if (!res) {
    const g = BY_GROUP[ex.muscle];
    res = g ? { primary: g.p, secondary: g.s, source: 'group' } : { primary: [], secondary: [], source: 'none' };
  }
  cache.set(key, res);
  return res;
}

/**
 * Sätze pro Muskel über eine Liste von Trainings (ohne Datumsfilter).
 * Liefert { sets: {muskel: n}, byExercise: {muskel: {Übungsname: n}} }.
 */
export function setsByMuscle(workouts, exerciseById) {
  const sets = {};
  const direct = {}; // nur Sätze als Hauptmuskel
  const byExercise = {};
  for (const w of workouts) {
    const ex = exerciseById(w.exId);
    if (!ex) continue;
    const m = musclesFor(ex);
    const n = w.sets.length;
    const add = (muscle, factor) => {
      sets[muscle] = (sets[muscle] || 0) + n * factor;
      const per = (byExercise[muscle] = byExercise[muscle] || {});
      per[ex.name] = (per[ex.name] || 0) + n * factor;
    };
    m.primary.forEach((mu) => {
      add(mu, 1);
      direct[mu] = (direct[mu] || 0) + n;
    });
    m.secondary.forEach((mu) => add(mu, 0.5));
  }
  return { sets, direct, byExercise };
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
  const inRange = workouts.filter((w) => w.date >= from && w.date <= todayDS);
  const { sets, direct, byExercise } = setsByMuscle(inRange, exerciseById);
  const perWeek = {};
  for (const [k, v] of Object.entries(sets)) perWeek[k] = (v * 7) / days;
  return { sets, direct, perWeek, byExercise };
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
