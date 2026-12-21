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
  // Oberer Trapez (Nacken). Mittlerer/unterer Trapez liegen in der Grafik im
  // Bereich "Oberer Rücken" und werden dort mitgezählt (Rudern, Face Pulls ...).
  traps: { label: 'Nacken (oberer Trapez)', parts: ['trapezius'] },
  lats: { label: 'Latissimus', parts: ['upperBack'] },
  // Mittlerer/unterer Trapez, Rhomboiden, Rotatorenmanschette
  midBack: { label: 'Oberer Rücken', parts: ['rhomboids', 'rotatorCuff'] },
  lowerBack: { label: 'Unterer Rücken', parts: ['lowerBack'] },
  biceps: { label: 'Bizeps', parts: ['biceps'] },
  triceps: { label: 'Trizeps', parts: ['triceps'] },
  forearms: { label: 'Unterarme', parts: ['forearm'] },
  abs: { label: 'Bauch', parts: ['abs'] },
  // Nur die schrägen Bauchmuskeln. Der Sägemuskel (Serratus) bewegt das
  // Schulterblatt und gehört nicht zum Bauch – er wird nicht gezählt.
  obliques: { label: 'Seitlicher Bauch', parts: ['obliques'] },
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
// 10–20 ("Zielbereich" – ein einzelnes "Optimum" gibt die fließend
// abflachende Kurve nicht her), darüber bleibt es grün mit eigenem Ton.
// Einsteiger wachsen oft schon mit 5–9 Sätzen gut, zum Erhalten reicht meist
// deutlich weniger – deshalb heißen die unteren Stufen nicht "Mangel".
//
// Kleine Muskeln (Unterarme, Nacken, Waden, Bauch ...): Einen eigenen, belegten
// Wochenwert gibt es für sie nicht – die Empfehlungen oben sind über Muskeln
// gemittelt, gemessen vor allem an Oberschenkeln, Brust, Bizeps und Trizeps.
// Statt einen Wert zu erfinden, gilt für alle Muskeln dieselbe Skala – mit
// einer Ausnahme für drei typische HILFSMUSKELN, die meist nur nebenbei
// mitarbeiten und selten ein eigenes Ziel sind: Unterarme, oberer Trapez,
// vordere Schulter. Sie erscheinen unter 10 Sätzen ruhig in Oliv statt in
// Warnfarben, ab 10 normal grün. Die Regel hängt bewusst NICHT daran, ob
// direkt trainiert wurde – sonst würde ein zusätzlicher direkter Satz die
// Anzeige verschlechtern (oliv -> gelb), und große Muskeln wie die
// Oberschenkel hinten würden bei reinem Mittraining fälschlich "kein Mangel".
//
// Was es für einzelne kleine Muskeln gibt (Stand Dez. 2026):
// - Waden: Kassiano et al. 2024 (Int J Sports Med): 12 Sätze/Woche brachten am
//   äußeren Wadenmuskel mehr Zuwachs als 6 – passt zur allgemeinen Skala.
// - Mittraining wirkt, aber schwächer: Rudern ließ die Armbeuger etwa halb so
//   stark wachsen wie Curls (≈5 % vs. 11 %) – stützt den Faktor 0,5. Gentil et
//   al. 2013/2015: Curls zusätzlich zum Latzug brachten keinen Mehrzuwachs.
//   (Korrektur: Die Studie an Trainierten 2015 ist de França et al., Appl
//   Physiol Nutr Metab, Gentil Ko-Autor. Die Curls-vs-Rudern-Studie ist laut
//   Gegenprüfung Mannarino et al. 2021, J Strength Cond Res.)
// - Gegengewicht: Für manche Muskeln bringt Isolation klar mehr, z. B. den
//   langen Trizepskopf (Überkopf-Übungen) gegenüber Bankdrücken allein.
// - Kniebeugen lassen die Oberschenkel hinten praktisch nicht wachsen (Kubo
//   et al. 2019) – sie zählen dort deshalb auch nicht mit.
// - Reine Haltearbeit (Unterarme beim Rudern, unterer Rücken bei Kniebeugen)
//   wird bewusst nicht gezählt: statische Belastung bringt deutlich weniger
//   Wachstum als Bewegung, pauschal 0,5 würde sie überschätzen.
// - Unterarme, Bauch, Nacken: keine Studie gefunden, die Satzzahlen vergleicht.
//   Es kursieren nur Trainer-Schätzungen; die übernimmt die App nicht als Norm.
export const ZONES = [
  { key: 'none', from: 0, label: 'nicht trainiert', color: '#2a2a2a' },
  { key: 'low', from: 0.01, label: 'wenig für Aufbau', range: 'unter 5', color: '#8a3b1a' },
  { key: 'mid', from: 5, label: 'solider Reiz', range: '5–9', color: '#d49a12' },
  { key: 'optimal', from: 10, label: 'Zielbereich', range: '10–20', color: '#c8ff00' },
  { key: 'high', from: 20.01, label: 'hohes Volumen', range: 'über 20', color: '#4dff91' },
];

/** Typische Hilfsmuskeln – siehe Kommentar oben. */
export const HELPER_MUSCLES = ['forearms', 'traps', 'frontDelts'];

/**
 * Ruhige Darstellung für Hilfsmuskeln unter 10 Sätzen – dasselbe gedämpfte
 * Oliv wie "mittrainiert" im Muskel-Editor.
 */
export const HELPER_ZONE = { key: 'helper', label: 'Hilfsmuskel', range: 'Hilfsmuskel unter 10', color: '#5f7a0a' };

/** Zone eines Muskels (`key`) bei `perWeek` Sätzen pro Woche. Immer monoton: mehr Sätze -> nie schlechter. */
export function zoneForMuscle(perWeek, key) {
  if (HELPER_MUSCLES.includes(key) && perWeek > 0 && perWeek < 10) return HELPER_ZONE;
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
  // Überzüge: Kurzhantel-Varianten fordern die Brust mindestens so stark wie
  // den Lat (Marchetti & Uchida 2011). Unter "Brust" angelegt -> Brust zuerst.
  { re: /ueberzu|pull ?over/, groups: ['Brust'], p: ['chest'], s: ['lats'] },
  { re: /ueberzu|pull ?over/, p: ['lats'], s: ['chest'] },
  { re: /seitlich\w* hyperext|side hyperext/, p: ['obliques'], s: ['lowerBack'] },
  // Mit geradem Rücken strecken vor allem Po und Oberschenkel hinten die Hüfte.
  { re: /hyperext|rueckenstreck|back ?extension/, p: ['lowerBack', 'glutes'], s: ['hamstrings'] },

  // Hüfte / Beine (vor allgemeinem "Curl", "Kreuzheben", "Squat")
  // Der große Adduktor ist ein kräftiger Hüftstrecker und arbeitet beim Beugen mit.
  { re: /rumaen|romanian|\brdls?\b|gestreckt\w* (kreuzheben|beine)|stiff ?leg/, p: ['hamstrings', 'glutes'], s: ['lowerBack', 'adductors'] },
  { re: /kreuzheben|deadlift/, p: ['hamstrings', 'glutes', 'lowerBack'], s: ['quads', 'adductors'] },
  // Hip Thrust: Knie gebeugt -> Oberschenkel hinten verkürzt und wenig gefordert.
  { re: /hip ?thrust|glute ?bridge|beckenheb|\bbridge\b/, p: ['glutes'], s: ['adductors'] },
  { re: /kickback|kick ?back/, groups: ['Beine'], p: ['glutes'], s: ['hamstrings'] },
  { re: /abdukt|abduct/, p: ['glutes'] },
  { re: /addukt|adduct/, p: ['adductors'] },
  { re: /beinstreck|leg ?extension/, p: ['quads'] },
  { re: /beinbeug|leg ?curl|hamstring ?curl/, p: ['hamstrings'] },
  { re: /wade|calf|calves/, p: ['calves'] },
  // Kniebeugen-Muster einheitlich: Oberschenkel vorne + Po, Adduktoren mit.
  // Oberschenkel hinten wachsen dabei praktisch nicht (Kubo et al. 2019);
  // Haltearbeit von Rumpf/Rücken wird nicht gezählt.
  { re: /bulgar|split ?squat|ausfallschritt|lunge|step ?up/, p: ['quads', 'glutes'], s: ['adductors'] },
  { re: /front ?squat|frontkniebeuge/, p: ['quads', 'glutes'], s: ['adductors'] },
  { re: /goblet/, p: ['quads', 'glutes'], s: ['adductors'] },
  { re: /hack ?squat|beinpresse|leg ?press/, p: ['quads'], s: ['glutes', 'adductors'] },
  { re: /squa[dt]|kniebeuge/, p: ['quads', 'glutes'], s: ['adductors'] },

  // Rücken
  // Untergriff (Chin-ups, Latzug eng/untergriff): Bizeps arbeitet deutlich mehr.
  { re: /untergriff|kammgriff|chin ?up/, p: ['lats', 'biceps'], s: ['midBack'] },
  { re: /klimmz|pull ?up/, p: ['lats'], s: ['biceps', 'midBack'] },
  { re: /latzug|lat ?pull|pull ?down|\blat\b/, p: ['lats'], s: ['biceps', 'midBack'] },
  { re: /aufrecht\w* rudern|upright ?row/, p: ['sideDelts', 'traps'] },
  { re: /(rudern|row).*(breit|weit|wide)|(breit|weit|wide)\w* (rudern|row)/, p: ['midBack'], s: ['rearDelts', 'lats', 'biceps'] },
  { re: /rudern|\brows?\b|t ?bar/, p: ['lats', 'midBack'], s: ['biceps', 'rearDelts'] },
  { re: /shrug|schulterheb|nackenheb/, p: ['traps'] },

  // Schultern
  { re: /seitheb|seitenheb|seitlich\w* heben|lateral ?raise/, p: ['sideDelts'], s: ['traps'] },
  { re: /frontheb|front ?raise/, p: ['frontDelts'] },
  // Über Kopf dreht der obere Trapez das Schulterblatt nach oben mit.
  { re: /schulterdr|overhead ?press|military|arnold|shoulder ?press|\bohp\b|nackendr/, p: ['frontDelts'], s: ['sideDelts', 'triceps', 'traps'] },

  // Arme (Trizeps vor Brust, damit "Trizepsdrücken" nicht als Brustdrücken zählt)
  { re: /\bdips?\b/, groups: ['Brust'], p: ['chest'], s: ['triceps', 'frontDelts'] },
  { re: /\bdips?\b/, p: ['triceps'], s: ['chest', 'frontDelts'] },
  { re: /trizep|tricep|push ?down|skull|stirndr|french ?press|kickback|kick ?back/, p: ['triceps'] },
  // Hammer Curls: Der neutrale Griff trainiert gezielt den Oberarmspeichenmuskel
  // (Brachioradialis) am Unterarm – er zählt deshalb voll mit, nicht nur halb.
  { re: /hammer/, p: ['biceps', 'forearms'] },
  { re: /reverse ?curl|wrist|unterarm|handgelenk|farmer/, p: ['forearms'] },
  { re: /curl|bizep|bicep/, p: ['biceps'] },

  // Brust
  { re: /brust|bankdr|bench|chest|liegestuetz|push ?up|schraegbank|flachbank/, p: ['chest'], s: ['frontDelts', 'triceps'] },

  // Bauch
  { re: /russian ?twist|oblique|woodchop|seitstuetz|side ?plank/, p: ['obliques'], s: ['abs'] },
  // Bauchrolle: der Lat bremst und zieht die Arme dynamisch zurück.
  { re: /bauchroll|ab ?wheel|ab ?roll|rollout/, p: ['abs'], s: ['obliques', 'lats'] },
  { re: /crunch|bauch|sit ?up|leg ?s? ?raise|knee ?raise|beinheb|knieheb|plank|unterarmstuetz/, p: ['abs'], s: ['obliques'] },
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

const GROUP_ORDER = [...Object.keys(BY_GROUP), 'Sonstige'];

/**
 * Übungen nach Muskelgruppe sortiert: [[gruppe, übungen], ...] in fester
 * Reihenfolge, innerhalb der Gruppe alphabetisch. Unbekannte Gruppen
 * (ältere Daten) stehen hinten.
 */
export function groupExercises(exercises) {
  const groups = new Map();
  for (const e of exercises) {
    const g = e.muscle || 'Sonstige';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(e);
  }
  const rank = (g) => (GROUP_ORDER.includes(g) ? GROUP_ORDER.indexOf(g) : GROUP_ORDER.length);
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'de'))
    .map(([g, list]) => [g, list.sort((a, b) => a.name.localeCompare(b.name, 'de'))]);
}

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
    // Aufwärmsätze zählen nicht (siehe utils.js workSets)
    const n = (w.sets || []).filter((s) => !s.warmup).length;
    if (!n) continue;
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
