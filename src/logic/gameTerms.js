import {
  ACTION_COSTS,
  FACTION_PROFILES,
  RECOVER_TOTAL_ENERGY,
  STAT_KEYS,
  getCombatReference,
} from './combatEngine.js';

export const STAT_META = Object.freeze({
  tech: { label: 'Tech', short: 'TECH', icon: '⎈', summary: 'Technologie, digitale Systeme und technische Infrastruktur.' },
  capital: { label: 'Kapital', short: 'KAPITAL', icon: '⛃', summary: 'Geld, Besitz und wirtschaftliche Handlungsfähigkeit.' },
  influence: { label: 'Einfluss', short: 'EINFLUSS', icon: '◉', summary: 'Öffentlichkeit, Medien, Charisma und Legitimität.' },
  intrigue: { label: 'Intrige', short: 'INTRIGE', icon: '♚', summary: 'Geheimdienste, Elitennetzwerke und verdeckte Macht.' },
  sabotage: { label: 'Sabotage', short: 'SABOTAGE', icon: '⏚', summary: 'Destabilisierung, Korruption und Systemzerstörung.' },
  force: { label: 'Gewalt', short: 'GEWALT', icon: '☢', summary: 'Militärische, paramilitärische und physische Macht.' },
});

const baseTerms = {
  'combat.damage': { label: 'Schaden', category: 'Kampf', summary: 'Der höhere Wert gewinnt den Clash. Bis 20 Vorsprung gilt 20 + Vorsprung Grundschaden. Danach steigt er je 4 weitere Vorsprungspunkte um 1.', mechanic: 'Gleichstand: kein Schaden. Block und Konter fangen 10 ab, Konter schlägt zurück, All-In verdoppelt. Es gibt keinen Schadens-Cap.' },
  'combat.standard': { label: 'Standard', category: 'Kampf', summary: 'Normaler Angriff: Der Verlierer bekommt Grundschaden aus 20 + Stat-Vorsprung.', mechanic: `Kostet ${ACTION_COSTS.std} EP. Der Grundschaden wächst nach 20 Vorsprung weiter.` },
  'combat.allin': { label: 'All-in', category: 'Kampf', summary: 'Verdoppelt den Schaden in beide Richtungen. Verlierst du gegen einen Konter, trifft er dich doppelt.', mechanic: `Kostet ${ACTION_COSTS.allin} EP. Kein Schadens-Cap.` },
  'combat.block': { label: 'Blocken', category: 'Kampf', summary: 'Sichere Verteidigung: Gewinnst du den Clash, passiert nichts. Verlierst du, fängt der Block 10 Schaden ab.', mechanic: `Kostet ${ACTION_COSTS.block} EP.` },
  'combat.counter': { label: 'Konter', category: 'Kampf', summary: 'Ein Block, der zurückschlägt: Verlierst du den Clash, fängt Konter 10 ab wie ein Block. Gewinnst du, bekommt der Angreifer den Schaden.', mechanic: `Kostet ${ACTION_COSTS.konter} EP. Gleichstand: kein Schaden.` },
  'combat.recover': { label: 'Erholen', category: 'Kampf', summary: 'Rotiert deine aktive Karte und überspringt den Clash.', mechanic: `Du verursachst und erhältst keinen Schaden und bekommst insgesamt ${RECOVER_TOTAL_ENERGY} EP.` },
  'combat.lock': { label: 'Stat-Sperre', category: 'Kampf', summary: 'Die zuletzt für deinen Angriff genutzte Achse ist einmal gesperrt.', mechanic: 'Wähle beim nächsten eigenen Angriff eine andere Machtachse.' },
  'combat.clash': { label: 'Clash', category: 'Kampf', summary: 'Eine vollständig aufgelöste Angriffs- und Verteidigungsphase.', mechanic: 'Danach wechseln die Rollen und beide Seiten regenerieren 1 EP.' },
  'combat.crisis': { label: 'Krise', category: 'Kampf', summary: 'Eine seltene Störung macht eine Machtachse für zwei Clashes volatil.', mechanic: 'Schaden dieser Achse wird mit 1,5 multipliziert.' },
  'resource.hp': { label: 'Integrität / HP', category: 'Ressourcen', summary: 'Deine Lebenspunkte. Bei 0 ist das Match verloren.', mechanic: 'Im Roguelite bleiben verlorene HP über mehrere Nodes hinweg bestehen.' },
  'resource.energy': { label: 'Energie / EP', category: 'Ressourcen', summary: 'Wird für Angriffe, Konter und Taktiken ausgegeben.', mechanic: 'Startet bei 6, steigt nach jeder Phase um 1 und ist bei 10 gedeckelt.' },
  'resource.sp': { label: 'Skill Points / SP', category: 'Ressourcen', summary: 'Dauerhafte Upgrade-Punkte für deinen Ghost Agent.', mechanic: 'Ein Upgrade erhöht den gewählten Stat um 2; hohe Stats kosten mehr SP.' },
  'resource.xp': { label: 'Ghost XP', category: 'Ressourcen', summary: 'Fortschritt für deinen Rogue-Rang und neue Run-Optionen.', mechanic: 'Wird nach Kämpfen und abgeschlossenen Runs vergeben.' },
  'resource.credits': { label: 'Credits / CR', category: 'Ressourcen', summary: 'Währung für Markt, Packs und bestimmte Run-Ereignisse.', mechanic: 'Credits bleiben außerhalb eines einzelnen Runs erhalten.' },
  'resource.gti': { label: 'GTI', category: 'Ressourcen', summary: 'Kompakter Vergleichswert für die Gesamtstärke einer Karte.', mechanic: 'Im Rogue-Loadout dürfen die fünf gewählten Agenten zusammen höchstens 450 GTI haben.' },
  'card.faction': { label: 'Fraktion', category: 'Karten', summary: 'Ordnet eine Karte einem Machtblock und dessen Synergie zu.', mechanic: 'Ab drei Karten derselben Fraktion wird ihr Bonus aktiv; dein Ghost Agent zählt mit.' },
  'card.synergy': { label: 'Fraktionssynergie', category: 'Karten', summary: 'Ein flacher Bonus für Karten einer ausreichend vertretenen Fraktion.', mechanic: 'Aktiv ab 3 Karten. Der Bonus gilt nur für ausgespielte Karten dieser Fraktion.' },
  'card.signature': { label: 'Signatur', category: 'Karten', summary: 'Bestimmte Charaktere passen besonders gut zu einer Taktik.', mechanic: 'Eine passende Signaturkarte erhält zusätzlich +6 auf den Taktikbonus.' },
  'card.aura': { label: 'Aura', category: 'Karten', summary: 'Passiver Bonus einer Apex- oder Anomaly-Karte auf deiner Hand.', mechanic: 'Gibt bis zu +5 auf eine Achse; gleiche Auren stapeln nicht.' },
  'card.tactic': { label: 'Taktik', category: 'Karten', summary: 'Ein einmaliger Bonus auf genau eine Machtachse.', mechanic: 'Kostet zusätzliche EP und zieht nach Einsatz automatisch die nächste Taktik.' },
  'card.level': { label: 'Level', category: 'Karten', summary: 'Dauerhafte Verbesserung einer Karte.', mechanic: 'Charaktere erhalten +2 auf alle Stats pro Level; Taktiken +2 Bonus pro Level.' },
  'card.rarity': { label: 'Seltenheit', category: 'Karten', summary: 'Ordnet Karten nach Profil und besonderer Funktion ein.', mechanic: 'Höhere Seltenheit bedeutet meist mehr Flexibilität, nicht automatisch den höchsten Einzelwert.' },
  'run.standard': { label: 'Standard Node', category: 'Roguelite', summary: 'Regulärer Kampf mit moderatem Risiko und normaler Belohnung.' },
  'run.elite': { label: 'Elite Node', category: 'Roguelite', summary: 'Stärkerer Gegner mit besserer Belohnung.' },
  'run.boss': { label: 'Architect Node', category: 'Roguelite', summary: 'Sektor-Boss mit hoher Integrität und einer Augment-Belohnung.' },
  'run.encrypted': { label: 'Encrypted Node', category: 'Roguelite', summary: 'Unbekannte Begegnung, deren genaue Signatur erst beim Betreten sichtbar wird.' },
  'run.event': { label: 'Event', category: 'Roguelite', summary: 'Eine Entscheidung oder Ressourcentransaktion statt eines normalen Kampfes.' },
  'run.augment': { label: 'Augment', category: 'Roguelite', summary: 'Permanenter Bonus für den aktuellen Run.', mechanic: 'Bleibt bis zum Ende oder Abbruch dieses Runs aktiv.' },
  'run.vault': { label: 'Vault', category: 'Roguelite', summary: 'Reserve für Karten, die gerade nicht im aktiven Squad liegen.' },
  'run.daily': { label: 'Daily Breach', category: 'Roguelite', summary: 'Täglich festgelegter Run mit identischen Bedingungen für alle Spieler.' },
  'run.ascension': { label: 'Ascension', category: 'Roguelite', summary: 'Schwierigere Run-Stufe mit verschärften Regeln und stärkeren Gegnern.' },
  'coop.host': { label: 'Host', category: 'Co-op', summary: 'Leitet Lobby, Run-Zustand und kanonische Kampfauflösung.' },
  'coop.ready': { label: 'Bereit', category: 'Co-op', summary: 'Bestätigt, dass Agent und Loadout eines Spielers abgeschlossen sind.' },
  'coop.teamhp': { label: 'Team-HP', category: 'Co-op', summary: 'Gemeinsamer Integritätspool des Co-op-Teams.' },
  'coop.reconnect': { label: 'Reconnect', category: 'Co-op', summary: 'Stellt die Verbindung zu einem gespeicherten Co-op-Run wieder her.' },
  'coop.transfer': { label: 'Kartentransfer', category: 'Co-op', summary: 'Übergibt eine Karte zeitweise an ein anderes Teammitglied.', mechanic: 'Der Transfer besitzt einen Cooldown; die übertragene Karte wird auf Level 1 gesetzt.' },
};

const factionTerms = Object.fromEntries(Object.entries(FACTION_PROFILES).map(([id, buffs]) => {
  const name = id.replace(/\b\w/g, letter => letter.toUpperCase());
  const mechanic = Object.entries(buffs).map(([stat, value]) => `+${value} ${STAT_META[stat].label}`).join(' · ');
  return [`faction.${id}`, { label: name, category: 'Fraktionen', summary: 'Fraktionsbonus ab drei Karten derselben Fraktion.', mechanic }];
}));

export const GAME_TERMS = Object.freeze({
  ...Object.fromEntries(STAT_KEYS.map(stat => [`stat.${stat}`, { label: STAT_META[stat].label, category: 'Stats', summary: STAT_META[stat].summary, mechanic: 'Hohe Werte sind immer gut. Im Clash wird dein Wert direkt mit dem gegnerischen Wert verglichen.' }])),
  ...baseTerms,
  ...factionTerms,
});

export const HELP_SECTIONS = Object.freeze(['Stats', 'Kampf', 'Ressourcen', 'Karten', 'Fraktionen', 'Roguelite', 'Co-op']);

export function getTermDefinition(termId, context = {}) {
  const base = GAME_TERMS[termId];
  if (!base) return null;
  const contextLine = typeof context.line === 'function' ? context.line(base) : context.line;
  return { id: termId, ...base, context: contextLine || null };
}

export function getFactionTermId(faction) {
  const key = String(Array.isArray(faction) ? faction[0] : faction || '').trim().toLowerCase();
  return `faction.${key}`;
}

export function getRulesSnapshot() {
  return getCombatReference();
}
