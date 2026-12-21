import { getFactionBuffs } from './combatEngine.js';

// Die beiden Module eines Builds werden einzeln gedraftet. Fraktionsmodule
// nutzen dieselbe Freischaltung wie der Neural-Link-Event.
const builds = [
  { id: 'tech', name: 'Technik', stat: 'tech', statName: 'Tech', module: 'TECH-RELAIS', faction: 'Tech Cartel', factionModule: 'KARTELL-NETZ' },
  { id: 'capital', name: 'Finanznetz', stat: 'capital', statName: 'Kapital', module: 'KAPITAL-RESERVE', faction: 'Finance Elite', factionModule: 'FINANZNETZ' },
  { id: 'influence', name: 'Öffentlichkeit', stat: 'influence', statName: 'Einfluss', module: 'MEDIENARCHIV', faction: 'Narrative Matrix', factionModule: 'NARRATIVES NETZ' },
  { id: 'intrigue', name: 'Nachrichtendienst', stat: 'intrigue', statName: 'Intrige', module: 'GEHEIMAKTEN', faction: 'Intelligence Syndicate', factionModule: 'NACHRICHTENNETZ' },
  { id: 'sabotage', name: 'Systemdruck', stat: 'sabotage', statName: 'Sabotage', module: 'SYSTEMDRUCK', faction: 'Fanatics', factionModule: 'FANATIKER-NETZ' },
  { id: 'force', name: 'Hegemonie', stat: 'force', statName: 'Gewalt', module: 'MACHTRESERVE', faction: 'Hegemony', factionModule: 'HEGEMONIE-NETZ' },
];

const statNames = Object.fromEntries(builds.map(build => [build.stat, build.statName]));

export const ROGUE_BUILD_STAT_BONUS = 5;

export const ROGUE_BUILD_PATHS = Object.freeze(builds.map(build => Object.freeze({
  id: build.id,
  name: build.name,
  stat: build.stat,
  faction: build.faction,
  statAugmentId: `mod_stat_${build.id}`,
  factionAugmentId: `mod_faction_${build.id}`,
})));

export const ROGUE_BUILD_AUGMENTS = Object.freeze(builds.flatMap(build => {
  const bonuses = Object.entries(getFactionBuffs(build.faction))
    .map(([stat, value]) => `+${value} ${statNames[stat]}`)
    .join(', ');
  return [
    Object.freeze({
      id: `mod_stat_${build.id}`,
      type: 'stat',
      stat: build.stat,
      val: ROGUE_BUILD_STAT_BONUS,
      icon: '⬡',
      name: build.module,
      desc: `+${ROGUE_BUILD_STAT_BONUS} ${build.statName} für alle Karten. Gleiche Auren und Augments addieren sich nicht.${build.stat === 'influence' ? ' HEGEMONY gibt im Sektor bereits +5.' : ''}`,
    }),
    Object.freeze({
      id: `mod_faction_${build.id}`,
      type: 'synergy',
      faction: build.faction,
      icon: '◈',
      name: build.factionModule,
      desc: `Aktiviert ${build.faction} auch unter 3 Karten (${bonuses}). Nur für passende Karten. Bei bereits aktiver Fraktion kein Zusatzbonus.`,
    }),
  ];
}));
