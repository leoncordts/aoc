import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import Card, { getFactionIcon } from './components/Card';
import SystemOverrides, { ACHIEVEMENTS } from './components/SystemOverrides';
import GhostNetwork, { CyberAvatar } from './components/GhostNetwork'; // NEU
import cardsData from './data/cards.json';
import packageJson from '../package.json';
import { playSound, playMusic, setSFXVolume, setMusicVolume } from './logic/audio';
import { supabase } from './logic/supabase';
import { createSeededRandom } from './logic/random';
import {
  advanceRoguelikeRun,
  calculateRogueXp,
  createRoguelikeRun,
  getDailyRunIdentity,
  getEliteUpgradeIndex,
  getRogueEnemyGtiBand,
  getRogueEnemyHP,
  getRogueEnemyProfile,
  getRogueLevel,
  getRogueWinHeal,
  ROGUE_DRAFT_UPGRADE_CHANCE,
  getRunMaxHP,
  pickForRun,
  ROGUE_BUILD_AUGMENTS,
  ROGUE_UNLOCKS,
  shuffleForRun,
} from './logic/roguelikeEngine';
import { loadAllRuns, safeParseJSON } from './logic/saveSchema';
import { getCardImageName, getPortraitName } from './logic/imageNames';
import { RETIRED_CARD_IDS, RETIRED_CARD_NAMES, uniqueCards } from './logic/retiredCards';
import { getTacticCost } from './logic/combatEngine';
import { upgradeExistingRunCard } from './logic/runCardRewards.js';
import { isClientMessageAllowed, sendNetworkMessage, validateNetworkMessage } from './logic/networkProtocol';
import { getShellMode, routeToLegacyView } from './logic/navigation';
import { getOnboardingState, shouldStartPrologue, withOnboarding } from './logic/onboarding';
import { getInitialRunSelection, getRunCheckpoint, restoreRunSelection } from './logic/runJourney';
import { useGameNavigation } from './hooks/useGameNavigation';
import { Peer } from 'peerjs';
import { Settings } from 'lucide-react';
import GameShell from './components/GameShell';
import NavigationHub from './components/NavigationHub';
import RunSetupFlow from './components/RunSetupFlow';
import RoguelikeSquad from './components/Roguelikesquad';
import FirstRunPrologue from './components/FirstRunPrologue';
import { HelpCenter, openGameHelp, resetGameHints } from './components/HelpSystem';
import { Button, Dialog } from './ui';
import UiGallery from './ui/UiGallery';

const Auth = lazy(() => import('./components/AuthScreen'));
const AvatarLab = lazy(() => import('./components/AvatarLab'));
const Inventory = lazy(() => import('./components/Inventory'));
const Leaderboard = lazy(() => import('./components/Leaderboard'));
const Market = lazy(() => import('./components/Market'));
const MatchEngine = lazy(() => import('./components/MatchEngine'));
const RoguelikeMap = lazy(() => import('./components/RoguelikeMap'));
const RoguelikeReward = lazy(() => import('./components/RoguelikeReward'));

function ScreenLoader() {
  return <div className="screen active editorial-loader"><div>Modul wird geladen…</div></div>;
}
// Electron liefert seine Paketversion selbst; Web/Android nutzen dieselbe Quelle.
const APP_VERSION = window.electronAPI?.appVersion || packageJson.version;

function shuffle(array, random = Math.random) {
  const result = [...array];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

// ── NEWS TICKER (AUSSERHALB DER APP DEFINIERT GEGEN RE-RENDERING) ──
const NewsTicker = React.memo(({ characters }) => {
  const [newsSet, setNewsSet] = React.useState("");

  React.useEffect(() => {
    if (!characters || characters.length === 0) return;

    const templates = [
  (c1, c2) => `+++ ANALYSE: Hat ${c1.name} wirklich die volle Kontrolle über ${c2.name}s Neural-Link? Die Indizien verdichten sich +++`,
  (c1, c2) => `+++ ${c1.name} hat den kompletten Kaffeebohnen-Vorrat von ${c2.name} beschlagnahmt – "Präventivmaßnahme gegen Übermüdung" +++`,
  (c1, c2) => `+++ REVOLTE: ${c1.name}s Untergebene tragen jetzt T-Shirts mit dem durchgestrichenen Konterfei von ${c2.name} +++`,
  (c1, c2) => `+++ ${c1.name} bietet ${c2.name}s geheime Tagebücher als NFT an – Mindestgebot: 1 Milliarde Credits +++`,
  (c1, c2) => `+++ SYSTEM-CHECK: ${c1.name} hat festgestellt, dass ${c2.name}s Logik-Modul durch einen Hamster im Laufrad ersetzt wurde +++`,
  (c1, c2) => `+++ ${c1.name} lässt den Luftraum über ${c2.name}s Residenz mit beleidigenden Hologrammen fluten +++`,
  (c1, c2) => `+++ SKANDAL: ${c1.name} wurde dabei gefilmt, wie er ${c2.name}s privaten Pool mit grünem Wackelpudding füllte +++`,
  (c1, c2) => `+++ ${c1.name} hat alle Passwörter von ${c2.name} auf "I-Love-${c1.name}" geändert +++`,
  (c1, c2) => `+++ ${c1.name} behauptet, ${c2.name} habe bei der letzten GTI-Zertifizierung massiv geschummelt +++`,
  (c1, c2) => `+++ EILMELDUNG: ${c1.name} lässt ${c2.name}s Lieblings-Emoji weltweit sperren +++`,
  (c1, c2) => `+++ EXKLUSIV: ${c1.name} verkauft Eintrittskarten für den geplanten Untergang von ${c2.name} +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s persönliches Archiv mit 10 Terabyte an antiken Katzenvideos geflutet +++`,
  (c1, c2) => `+++ ZITAT: ${c1.name} zu ${c2.name}: "Dein Einfluss auf die Matrix ist statistisch gesehen irrelevant" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s privaten Jet auf "Autopilot Richtung Sonne" umprogrammiert +++`,
  (c1, c2) => `+++ KLATSCH: ${c1.name} verbreitet, dass ${c2.name}s Frisur eigentlich eine getarnte Alien-Sonde ist +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s komplettes Personal mit manipulierten Glückskeksen auf seine Seite gezogen +++`,
  (c1, c2) => `+++ WETTE: ${c1.name} setzt 500k Credits darauf, dass ${c2.name} die nächste Patch-Notizen-Welle nicht überlebt +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Lieblings-Restaurant aufgekauft und serviert dort nun nur noch Dinge, die er hasst +++`,
  (c1, c2) => `+++ INTERVIEW: ${c1.name} lässt verlauten: "Wer ${c2.name} folgt, hat die Kontrolle über seine Hardware verloren" +++`,
  (c1, c2) => `+++ HACK: ${c1.name} hat ${c2.name}s tägliches Horoskop manipuliert – Vorhersage: "Dramatischer Kartenverlust" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s private Cloud in einen öffentlichen Chatraum für Trolle verwandelt +++`,
  (c1, c2) => `+++ ${c1.name} lässt ${c2.name}s Palast mit einem gigantischen "ZU VERMIETEN"-Schild dekorieren +++`,
  (c1, c2) => `+++ ENTHÜLLUNG: ${c1.name} behauptet, ${c2.name} benutzt noch Disketten für seine Backups +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Neural-Link-Soundtrack auf "Fahrstuhlmusik" in Endlosschleife gestellt +++`,
  (c1, c2) => `+++ MODEKRITIK: ${c1.name} lässt mitteilen, dass ${c2.name}s Socken nicht zum Rest des Outfits passen +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s gesamten Vorrat an Kaugummi konfisziert – "Sicherheitsrisiko" +++`,
  (c1, c2) => `+++ ${c1.name} zu ${c2.name}: "Sogar eine Haushalts-KI aus den 90ern hat mehr Charisma als du" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s privaten Satelliten für illegale Werbebanner zweckentfremdet +++`,
  (c1, c2) => `+++ GOSSIP: ${c1.name} behauptet, ${c2.name} habe Angst vor der Dunkelheit und leeren Batterien +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Lieblings-Serie abgesetzt – "Aus Gründen der mentalen Stabilität" +++`,
  (c1, c2) => `+++ GERÜCHT: ${c1.name} lässt verlauten, dass ${c2.name} heimlich für das Tech-Cartel spioniert +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Garten mit selbstreplizierendem Metall-Unkraut bepflanzt +++`,
  (c1, c2) => `+++ BEOBACHTUNG: ${c1.name} wettet, dass ${c2.name} keine drei Sätze sagen kann, ohne das Wort "Synergie" zu benutzen +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Kaffeetasse mit einem unlösbaren Tracking-Code versehen +++`,
  (c1, c2) => `+++ ${c1.name} zu ${c2.name}: "Deine Strategie ist so durchsichtig wie billiges Fensterglas" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s digitalen Kalender mit fiktiven Terminen wie "Weltherrschaft aufgeben" gefüllt +++`,
  (c1, c2) => `+++ ${c1.name} behauptet, ${c2.name} trage eine Perücke – Beweisfotos sollen bald folgen +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s private Yacht in ein schwimmendes Lager für defekte Androiden verwandelt +++`,
  (c1, c2) => `+++ ${c1.name} lässt mitteilen: "${c2.name}s Humor-Modul braucht dringend ein Update" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Lieblings-Schuhe mit hochempfindlichen Peilsendern ausgestattet +++`,
  (c1, c2) => `+++ ${c1.name} zu ${c2.name}: "Du bist nur eine Randnotiz in meiner persönlichen Erfolgsgeschichte" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s komplette Playlist durch meditative Walgesänge ersetzt +++`,
  (c1, c2) => `+++ ${c1.name} behauptet öffentlich, ${c2.name} habe noch nie ein echtes Buch gelesen +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Smart-Mirror so programmiert, dass er ihn jeden Morgen auslacht +++`,
  (c1, c2) => `+++ ${c1.name} lässt verbreiten, dass ${c2.name}s Vorfahren eigentlich Staubsaugervertreter waren +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Neural-Interface auf "Piraten-Dialekt" umgestellt +++`,
  (c1, c2) => `+++ ${c1.name} zu ${c2.name}: "Deine Firewall ist so löchrig wie ein alter Schweizer Käse" +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s Lieblings-Parkplatz dauerhaft für seine Drohnen-Armee reserviert +++`,
  (c1, c2) => `+++ ${c1.name} behauptet, ${c2.name} könne nicht mal unfallfrei geradeaus gehen +++`,
  (c1, c2) => `+++ ${c1.name} hat ${c2.name}s privates Archiv mit ferngesteuerten Glitzerbomben präpariert +++`
];

    let items = [];
    for (let i = 0; i < 20; i++) {
      const char1 = characters[Math.floor(Math.random() * characters.length)];
      const char2 = characters[Math.floor(Math.random() * characters.length)];
      const template = templates[Math.floor(Math.random() * templates.length)];
      if (char1 && char2 && char1.id !== char2.id) {
        items.push(template(char1, char2));
      }
    }
    setNewsSet(items.join("          "));
  }, [characters]);

  if (!newsSet) return null;

  return (
    <div className="news-ticker-container">
      <div className="news-ticker-wrapper">
        <span className="news-item">{newsSet}</span>
        <span className="news-item">{newsSet}</span>
      </div>
    </div>
  );
});

const defaultStarterChars = [...cardsData.characters].sort((a, b) => (a.gti || 0) - (b.gti || 0)).slice(0, 12);
const defaultStarterEffs = cardsData.effects ? [...cardsData.effects].slice(0, 3) : [];
const canonicalCards = [...cardsData.characters, ...(cardsData.effects || [])];
const canonicalById = new Map(canonicalCards.map(card => [String(card.id), card]));
const canonicalByName = new Map(canonicalCards.map(card => [card.name, card]));
const rehydrateCard = (savedCard, { forceLevelOne = false } = {}) => {
  if (!savedCard) return null;
  const replacementId = RETIRED_CARD_IDS.get(String(savedCard.id)) || RETIRED_CARD_NAMES.get(savedCard.name);
  const baseCard = replacementId
    ? canonicalById.get(replacementId)
    : canonicalById.get(String(savedCard.id)) || canonicalByName.get(savedCard.name);
  if (!baseCard) return savedCard;
  return {
    ...baseCard,
    level: forceLevelOne ? 1 : (savedCard.level || 1),
    isNew: savedCard.isNew || false,
    sp: savedCard.sp || 0,
  };
};
const rehydrateDeck = deck => ({
  ...deck,
  chars: uniqueCards((deck?.chars || []).map(card => rehydrateCard(card))),
  effs: (deck?.effs || []).map(card => rehydrateCard(card)).filter(Boolean),
});
const allFactions = [...new Set(cardsData.characters.flatMap(c =>
  Array.isArray(c.faction) ? c.faction : (c.faction ? [c.faction] : []),
))].sort();
const cardHasFaction = (card, faction) => (Array.isArray(card?.faction) ? card.faction : [card?.faction]).includes(faction);
const MISSION_POOL = [
  { type: 'play', target: 3, desc: 'Absolviere 3 Matches', reward: 150 },
  { type: 'play', target: 8, desc: 'Absolviere 8 Matches', reward: 350 },
  { type: 'play', target: 15, desc: 'Marathon: Absolviere 15 Matches', reward: 600 },
  { type: 'win', target: 2, desc: 'Gewinne 2 Matches', reward: 200 },
  { type: 'win', target: 5, desc: 'Gewinne 5 Matches', reward: 500 },
  { type: 'win', target: 10, desc: 'Dominanz: Gewinne 10 Matches', reward: 1000 },
  { type: 'play_hard', target: 2, desc: 'Spiele 2x auf STRATEGIST oder höher', reward: 250 },
  { type: 'win_hard', target: 1, desc: 'Gewinne 1x auf STRATEGIST oder höher', reward: 300 },
  { type: 'win_hard', target: 3, desc: 'Gewinne 3x auf STRATEGIST oder höher', reward: 800 },
  { type: 'buy_pack', target: 2, desc: 'Öffne 2 beliebige Packs', reward: 100 },
  { type: 'buy_pack', target: 5, desc: 'Öffne 5 beliebige Packs', reward: 300 },
  { type: 'buy_pack', target: 10, desc: 'Kaufrausch: Öffne 10 Packs', reward: 700 },
  { type: 'upgrade', target: 1, desc: 'Verbessere 1 Karte (Upgrade Lab)', reward: 150 },
  { type: 'upgrade', target: 4, desc: 'Verbessere 4 Karten (Upgrade Lab)', reward: 500 },
  { type: 'sell', target: 1, desc: 'Verkaufe 1 Max-Level Kopie / Effekt', reward: 100 },
  { type: 'sell', target: 5, desc: 'Verkaufe 5 Max-Level Kopien / Effekte', reward: 400 },
  // --- NEU: GHOST NODE SPEZIFISCH ---
  { type: 'gn_node', target: 5, desc: 'Infiltration: 5 Nodes hacken', reward: 250 },
  { type: 'gn_node', target: 15, desc: 'Ghost Runner: 15 Nodes hacken', reward: 800 },
  { type: 'gn_boss', target: 1, desc: 'System-Crash: Besiege 1 Sektor-Boss', reward: 600 },
  { type: 'gn_elite', target: 3, desc: 'Präzisionsschlag: 3 Elite-Nodes klären', reward: 500 },
  { type: 'gn_sector', target: 3, desc: 'Deep Dive: Erreiche Sektor 3', reward: 1000 },
    // --- EXTREM-ZIELE ---
  { type: 'gn_no_damage', target: 1, desc: 'Ghost: Kläre 1 Node ohne Schaden', reward: 500 },
  { type: 'gn_fast_clear', target: 5, desc: 'Blitz-Hacker: 5 Nodes in 1 Run', reward: 400 }
].map((m, i) => ({ ...m, baseId: `m_${i}` }));

const generateNewMissions = (oldIds = []) => {
  const available = MISSION_POOL.filter(m => !oldIds.includes(m.baseId));
  const shuffled = shuffle(available);
  return shuffled.slice(0, 3).map(m => ({
    ...m,
    id: m.baseId + '_' + Date.now() + Math.random(),
    progress: 0,
    claimed: false
  }));
};

export const GHOST_MODULES = [
  { id: 'mod_scan', type: 'scanner', icon: '📟', name: 'SYS_SCANNER', desc: 'Scannt die nächste Signatur des Gegners.' },
  { id: 'mod_ep', type: 'ep_start', val: 2, icon: '🔋', name: 'EP-KONDENSATOR', desc: 'Starte jedes Match mit +2⚡ extra.' },
  { id: 'mod_crisis', type: 'crisis_anchor', icon: '⚓', name: 'CRISIS ANCHOR', desc: 'Macht ein bevorstehendes Krisensignal sichtbar.' },
  { id: 'mod_siphon', type: 'data_siphon', icon: 'CR', name: 'DATA SIPHON', desc: '+20% Credit-Gewinn nach jedem Node.' },
  { id: 'mod_vault', type: 'vault_expander', icon: '🏦', name: 'VAULT EXPANDER', desc: 'Erweitert den Encryption Vault um 1 Slot.' },
  ...ROGUE_BUILD_AUGMENTS,
];

export const SECTOR_FACTIONS = [
  { id: 'TECH', name: 'TECH CARTEL', color: '#00e5ff', rule: 'Taktiken kosten -1⚡' },
  { id: 'FINANCE', name: 'FINANCE ELITE', color: '#ffd700', rule: '+50% Credits / Heilung kostet Credits' },
  { id: 'SHADOW', name: 'SHADOW POWER', color: '#00ff44', rule: 'Start mit +2 EP / Gegner kontern oft' },
  { id: 'HEGEMONY', name: 'HEGEMONY', color: '#ffffff', rule: '+5 Einfluss-Aura / All-In kostet +1⚡' }
];
export const getSectorFaction = (sector, seed = 0) => {
   const r = Math.sin(sector * 13.37 + seed * 999) * 10000;
   const index = Math.floor((r - Math.floor(r)) * SECTOR_FACTIONS.length);
   return SECTOR_FACTIONS[index];
};

const DIFFICULTY_CONFIG = {
  1: { 
    name: 'TRAINEE', 
    color: 'var(--win)', 
    reward: 100, 
    loseReward: 25, 
    lvl: 1, 
    desc: "Spielt unaufmerksam: nimmt nicht immer den besten Wert, verteidigt mit irgendeiner Karte und kontert zufällig. Zufallsdeck auf Level 1."
  },
  2: { 
    name: 'OPERATIVE', 
    color: 'var(--ep)', 
    reward: 250, 
    loseReward: 50, 
    lvl: 1, 
    desc: "Spielt solide, aber vorsichtig: immer der beste Wert, nie All-In, kontert nur grob geschätzt. Zufallsdeck auf Level 1."
  },
  3: { 
    name: 'STRATEGIST',
    color: 'var(--r-epi)', 
    reward: 500, 
    loseReward: 100, 
    lvl: 1, 
    desc: "Spielt wie ein guter Spieler: All-In mit starken Werten, verteidigt mit der besten Karte, kontert gut geschätzt. Zufallsdeck auf Level 1."
  },
  4: { 
    name: 'ARCHITECT', 
    color: 'var(--lose)', 
    reward: 1000, 
    loseReward: 250, 
    lvl: 2, 
    desc: "Spielt wie der Strategist, spart zusätzlich Energie für All-In und sucht tödliche Konter. Eingespieltes Fraktionsdeck auf Level 2."
  }
};

function RoguelikeEventScreen({ nodeObj, roguelikeRun, avatarCard, cardsData, onComplete }) {
  const [selectedCard, setSelectedCard] = useState(null);
  const [selectedFaction, setSelectedFaction] = useState(null);
  const [processed, setProcessed] = useState(false);
  const [rewardCard, setRewardCard] = useState(null);
  const [pendingUpdates, setPendingUpdates] = useState(null);
  const [showVaultReplace, setShowVaultReplace] = useState(false); // NEU

  const isLeak = nodeObj.type === 'dataleak';
  const isMarket = nodeObj.type === 'blackmarket';
  const isNeuralLink = nodeObj.type === 'neurallink';

  // Belohnung vorab berechnen (wird erst bei "processed" angezeigt)
  const [marketReward] = useState(() => {
    if (isMarket) {
      const legacies = cardsData.characters.filter(c => c.type === 'legacy');
      return pickForRun(legacies, roguelikeRun, 'market-legacy');
    }
    return null;
  });

  const processEvent = () => {
    if (isMarket && !selectedCard) return;
    if (isNeuralLink && !selectedFaction) return;

    playSound('upgrade');
    setProcessed(true);

    // Deep copy for safe mutation
    let nextRun = { ...roguelikeRun, bank: [...(roguelikeRun.bank || [])], runDeck: { chars: [...roguelikeRun.runDeck.chars], effs: [...roguelikeRun.runDeck.effs] } };
    let nextAvatar = { ...avatarCard };
    let marketUpgradeLocation = null;

    if (isLeak) {
      nextRun.currentHP = Math.max(1, nextRun.currentHP - 50);
      nextAvatar.sp = (nextAvatar.sp || 0) + 2;
    } else if (isMarket) {
      // FIX: Suche auch in der Bank (Vault) nach der ausgewählten Karte
      const cIdx = nextRun.runDeck.chars.findIndex(c => c.name === selectedCard.name);
      const eIdx = nextRun.runDeck.effs.findIndex(c => c.name === selectedCard.name);
      const bIdx = (nextRun.bank || []).findIndex(c => c.name === selectedCard.name);

      if (cIdx > -1) nextRun.runDeck.chars.splice(cIdx, 1);
      else if (eIdx > -1) nextRun.runDeck.effs.splice(eIdx, 1);
      else if (bIdx > -1) nextRun.bank.splice(bIdx, 1);

      const marketResult = upgradeExistingRunCard(nextRun, marketReward);
      nextRun = marketResult.run;
      marketUpgradeLocation = marketResult.location;
      setRewardCard(marketResult.card);
    } else if (isNeuralLink) {
      nextRun.augments = [...(nextRun.augments || [])];
      nextRun.augments.push({ id: 'synergy_' + Date.now(), type: 'synergy', faction: selectedFaction, name: `SYNERGY: ${selectedFaction}`, desc: 'Dauerhaft aktiv für den gesamten Run' });
    }

    // Node direkt hochzählen
    if (nextRun.node === nodeObj.step) {
        let newNode = nextRun.node + 1;
        let newSec = nextRun.sector;
        if (newNode > 7) { 
            newNode = 1; 
            newSec++; 
            const healAmount = Math.floor(nextRun.maxHP * 0.20);
            nextRun.currentHP = Math.min(nextRun.maxHP, nextRun.currentHP + healAmount);
            playSound('upgrade');
        }
        nextRun.node = newNode;
        nextRun.sector = newSec;
    }

    setPendingUpdates({ nextRun, nextAvatar, duplicateUpgrade: marketUpgradeLocation });
  };

  const title = isLeak ? 'DATA LEAK' : isNeuralLink ? 'SYNERGY UPLINK' : 'SHADOW BROKER';
  const color = isLeak ? '#ff0055' : isNeuralLink ? '#bc13fe' : 'var(--legacy-sepia)';
  const icon = isLeak ? '🔓' : isNeuralLink ? '🔗' : '🛒';
  const desc = isLeak ? 'Bestätige den Transfer: +2 SP für deinen Avatar, aber -50 HP Systemschaden.' 
             : isNeuralLink ? 'Wähle eine Fraktion. Ihr Synergie-Bonus ist für den gesamten restlichen Run aktiv.'
             : 'Opfere ein Asset (aus Squad oder Vault) für ein illegales Legacy-Upgrade.';

  const isReady = isLeak || (isMarket && selectedCard) || (isNeuralLink && selectedFaction);
  const btnText = processed ? 'VERARBEITE...' : (isLeak ? 'PROTOKOLL AUSFÜHREN ›' : isNeuralLink ? 'UPLINK ETABLIEREN ›' : 'ASSET OPFERN ›');
  const allFactions = isNeuralLink ? [...new Set(cardsData.characters.map(c => c.faction).flat())].filter(Boolean).sort() : [];

  return (
    <div className="screen active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px', overflowY: 'auto', background: `radial-gradient(circle at 50% 30%, ${color}11 0%, rgba(5,5,8,0.98) 60%)` }}>
      <style>{`
        @keyframes shimmerBtn {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
      
      <div style={{ width: '100%', maxWidth: '1400px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        
        {/* Cinematic Header */}
        <div style={{ textAlign: 'center', marginBottom: '50px' }}>
          <div style={{ fontSize: '3.5rem', marginBottom: '10px' }}>{icon}</div>
          <div className="game-title-small" style={{ color: color, fontSize: '3rem', marginBottom: '10px', textShadow: `0 0 30px ${color}66` }}>
            ⬡ {title}
          </div>
          <div className="mono" style={{ fontSize: '1.1rem', color: 'rgba(255,255,255,0.6)', letterSpacing: '2px' }}>
            {desc}
          </div>
        </div>

        {/* Content Area */}
        {processed && isMarket && rewardCard && pendingUpdates ? (
           <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'modalScaleIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards' }}>
             <div className="mono" style={{ fontSize: '1.2rem', color: color, marginBottom: '25px', letterSpacing: '4px', textShadow: `0 0 15px ${color}` }}>
               LEGACY ASSET ERHALTEN
             </div>
             <div style={{ width: '342px', height: '478px', borderRadius: '12px', boxShadow: `0 0 50px ${color}88` }}>
               <div style={{ transform: 'scale(0.95)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                 <Card card={rewardCard} context="hand" />
               </div>
             </div>
             {pendingUpdates.duplicateUpgrade ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', marginTop: '28px', width: '100%', maxWidth: '560px', textAlign: 'center' }}>
                   <div className="mono" style={{ color: '#62efff', fontSize: '1rem', fontWeight: 900, letterSpacing: '2px', textShadow: '0 0 14px rgba(0,229,255,0.5)' }}>
                     DUPLIKAT → UPGRADE AUF LEVEL {rewardCard.level || 2}
                   </div>
                   <div className="mono" style={{ color: 'rgba(255,255,255,0.52)', fontSize: '0.8rem', lineHeight: 1.6 }}>
                     Diese Karte ist bereits {pendingUpdates.duplicateUpgrade === 'vault' ? 'im Vault' : 'im Squad'}. Sie wurde dort aufgewertet und wird nicht doppelt hinzugefügt.
                   </div>
                   <button className="menu-btn" style={{ minWidth: '260px', borderColor: '#62efff', color: '#8bf6ff', padding: '15px 20px', fontWeight: 'bold' }} onClick={() => {
                      playSound('upgrade');
                      onComplete(pendingUpdates.nextRun, pendingUpdates.nextAvatar);
                   }}>
                      UPGRADE ÜBERNEHMEN ›
                   </button>
                </div>
             ) : showVaultReplace ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', marginTop: '30px' }}>
                   <div className="mono" style={{ color: '#bc13fe', marginBottom: '15px', letterSpacing: '2px' }}>WÄHLE EINE KARTE IM VAULT ZUM ERSETZEN</div>
                   <div style={{ display: 'flex', gap: '15px', justifyContent: 'center', flexWrap: 'wrap' }}>
                       {pendingUpdates.nextRun.bank.map((c, i) => (
                           <div key={i} onClick={() => {
                               playSound('upgrade');
                               const finalRun = { ...pendingUpdates.nextRun, bank: [...pendingUpdates.nextRun.bank] };
                               finalRun.bank.splice(i, 1, { ...rewardCard, isNew: true });
                               onComplete(finalRun, pendingUpdates.nextAvatar);
                           }} style={{ width: '180px', height: '252px', cursor: 'pointer', border: '2px solid #bc13fe', borderRadius: '8px', overflow: 'hidden', transition: '0.2s', background: 'rgba(0,0,0,0.8)' }} onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-5px)'} onMouseLeave={e => e.currentTarget.style.transform = 'none'}>
                               <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                                   <Card card={c} context="hand" />
                               </div>
                           </div>
                       ))}
                   </div>
                   <button className="menu-btn" style={{ marginTop: '20px', borderColor: '#888', color: '#888' }} onClick={() => setShowVaultReplace(false)}>ZURÜCK</button>
                </div>
             ) : (
                <div style={{ display: 'flex', gap: '20px', marginTop: '40px', width: '100%', maxWidth: '600px' }}>
                   <button className="menu-btn" style={{ flex: 1, borderColor: 'var(--win)', color: 'var(--win)', padding: '15px', fontWeight: 'bold' }} onClick={() => {
                      playSound('upgrade');
                      const finalRun = { ...pendingUpdates.nextRun };
                      finalRun.runDeck.chars.push({ ...rewardCard, isNew: true });
                      onComplete(finalRun, pendingUpdates.nextAvatar);
                   }}>
                      IN DEN SQUAD
                   </button>
                   {(() => {
                       const vaultSize = 2 + (pendingUpdates.nextRun.augments?.filter(a => a.type === 'vault_expander').length || 0);
                       const bankFull = (pendingUpdates.nextRun.bank?.length || 0) >= vaultSize;
                       return (
                           <button className="menu-btn" style={{ flex: 1, borderColor: '#bc13fe', color: '#bc13fe', padding: '15px', fontWeight: 'bold' }} 
                              onClick={() => {
                                  if (bankFull) {
                                      playSound('click');
                                      setShowVaultReplace(true);
                                  } else {
                                      playSound('upgrade');
                                      const finalRun = { ...pendingUpdates.nextRun, bank: [...(pendingUpdates.nextRun.bank || [])] };
                                      finalRun.bank.push({ ...rewardCard, isNew: true });
                                      onComplete(finalRun, pendingUpdates.nextAvatar);
                                  }
                           }}>
                              {bankFull ? 'VAULT KARTE ERSETZEN' : `IN DEN VAULT (${pendingUpdates.nextRun.bank?.length || 0} / ${vaultSize})`}
                           </button>
                       );
                   })()}
                </div>
             )}
           </div>
        ) : processed && pendingUpdates ? (
           <div role="status" style={{ textAlign: 'center', margin: '30px 0' }}>
             <p>{isLeak ? 'Transfer abgeschlossen · +2 SP für deinen Agenten. Die HP wurden angepasst.' : 'Fraktionsbonus für diesen Run aktiviert.'}</p>
             <button className="menu-btn btn-primary" onClick={() => onComplete(pendingUpdates.nextRun, pendingUpdates.nextAvatar)}>ZUR KARTE</button>
           </div>
        ) : isMarket ? (
           <div style={{ display: 'flex', justifyContent: 'center', gap: '30px', flexWrap: 'wrap', maxWidth: '1400px' }}>
              {/* FIX: Bank-Array in die Auswahl einfügen */}
              {[...roguelikeRun.runDeck.chars, ...roguelikeRun.runDeck.effs, ...(roguelikeRun.bank || [])].map((c, i) => {
                 // Avatar ist immer der erste Charakter im RunDeck
                 const isAv = c.name === roguelikeRun.runDeck.chars[0]?.name;
                 if (isAv) return null; // Avatar ist geschützt
                 const isSelected = selectedCard?.name === c.name;
                 const isDimmed = selectedCard && !isSelected;
                 
                 return (
                   <div key={i} onClick={() => { playSound('click'); setSelectedCard(c); }} 
                        style={{ cursor: 'pointer', position: 'relative', transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)', transform: isSelected ? 'translateY(-15px) scale(1.05)' : 'none', filter: isDimmed ? 'grayscale(0.8) opacity(0.4)' : 'none', borderRadius: '12px', boxShadow: isSelected ? `0 0 40px ${color}88` : '0 0 20px rgba(0,0,0,0.6)' }}>
                      <div style={{ width: '252px', height: '352px', overflow: 'hidden', borderRadius: '12px', border: isSelected ? `3px solid ${color}` : '2px solid transparent', transition: 'border 0.2s' }} onMouseEnter={(e)=>e.currentTarget.style.border=`2px solid ${color}`} onMouseLeave={(e)=>e.currentTarget.style.border=isSelected?`3px solid ${color}`:'2px solid transparent'}>
                        <div style={{ transform: 'scale(0.7)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                           <Card card={c} context="inventory" />
                        </div>
                      </div>
                      {isSelected && (
                         <div className="mono" style={{ position: 'absolute', bottom: -15, left: '50%', transform: 'translateX(-50%)', background: color, color: '#000', padding: '8px 24px', borderRadius: '4px', fontWeight: 900, letterSpacing: '2px', fontSize: '0.9rem', zIndex: 2, whiteSpace: 'nowrap', boxShadow: `0 0 20px ${color}` }}>
                            OPFER
                         </div>
                      )}
                   </div>
                 )
              })}
           </div>
        ) : isNeuralLink ? (
           <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', flexWrap: 'wrap', maxWidth: '1000px' }}>
              {allFactions.map(fac => {
                  const isSelected = selectedFaction === fac;
                  return (
                      <div key={fac} onClick={() => { playSound('click'); setSelectedFaction(fac); }} 
                           style={{ 
                             padding: '20px 25px', 
                             background: isSelected ? `linear-gradient(135deg, ${color}22 0%, rgba(0,0,0,0.8) 100%)` : 'linear-gradient(135deg, rgba(20,20,25,0.8) 0%, rgba(0,0,0,0.9) 100%)', 
                             border: `1px solid ${isSelected ? color : '#333'}`, 
                             borderLeft: `4px solid ${isSelected ? color : '#444'}`,
                             borderRadius: '8px', 
                             cursor: 'pointer', 
                             transition: 'all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)', 
                             boxShadow: isSelected ? `0 0 30px ${color}44, inset 0 0 15px ${color}15` : '0 5px 15px rgba(0,0,0,0.5)', 
                             minWidth: '260px',
                             display: 'flex',
                             alignItems: 'center',
                             gap: '15px',
                             transform: isSelected ? 'translateY(-5px) scale(1.02)' : 'none'
                           }}
                           onMouseEnter={(e)=>{ e.currentTarget.style.borderColor=color; e.currentTarget.style.transform='translateY(-5px) scale(1.02)'; }} 
                           onMouseLeave={(e)=>{ e.currentTarget.style.borderColor=isSelected?color:'#333'; e.currentTarget.style.transform=isSelected?'translateY(-5px) scale(1.02)':'none'; }}>
                          
                          <div style={{ 
                            fontSize: '2.2rem', 
                            color: isSelected ? color : '#666', 
                            textShadow: isSelected ? `0 0 15px ${color}` : 'none',
                            transition: '0.2s',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '40px'
                          }}>
                            {getFactionIcon ? getFactionIcon(fac) : '⬡'}
                          </div>
                          
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
                            <div className="mono" style={{ fontSize: '0.75rem', color: isSelected ? color : '#666', letterSpacing: '3px', marginBottom: '4px', transition: '0.2s' }}>
                              {isSelected ? 'UPLINK TARGET' : 'FACTION'}
                            </div>
                            <div className="mono" style={{ color: isSelected ? '#fff' : '#aaa', fontWeight: 900, fontSize: '1.1rem', letterSpacing: '1px', textShadow: isSelected ? '0 0 10px rgba(255,255,255,0.3)' : 'none' }}>
                              {fac.toUpperCase()}
                            </div>
                          </div>
                      </div>
                  );
              })}
           </div>
        ) : null}

        {/* Action Shimmer Button */}
        {!processed && (
          <div style={{ marginTop: '70px', display: 'flex', justifyContent: 'center', width: '100%' }}>
            <button 
              onClick={processEvent} 
              disabled={!isReady}
              style={{
                position: 'relative', overflow: 'hidden',
                width: '460px', padding: '24px 0',
                background: isReady ? `linear-gradient(90deg, ${color}33 0%, ${color}11 100%)` : 'rgba(0,0,0,0.5)',
                border: `2px solid ${isReady ? color : '#444'}`,
                color: isReady ? '#fff' : '#666',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '1.2rem', fontWeight: 900, letterSpacing: '8px',
                cursor: isReady ? 'pointer' : 'not-allowed',
                boxShadow: isReady ? `0 0 40px ${color}44, 0 0 80px ${color}22, inset 0 0 20px ${color}22` : 'none',
                textShadow: isReady ? `0 0 12px ${color}` : 'none',
                transition: 'all 0.2s ease-out',
                clipPath: 'polygon(14px 0%, 100% 0%, calc(100% - 14px) 100%, 0% 100%)',
              }}
            >
              {isReady && (
                <div style={{
                  position: 'absolute', inset: 0,
                  background: `linear-gradient(90deg, transparent 0%, ${color}44 50%, transparent 100%)`,
                  animation: 'shimmerBtn 2s ease-in-out infinite',
                  pointerEvents: 'none',
                }} />
              )}
              {btnText}
            </button>
          </div>
        )}
        {!processed && (
          <button type="button" className="menu-btn" style={{ marginTop: '16px' }} onClick={() => {
            const { run } = advanceRoguelikeRun(roguelikeRun);
            onComplete(run, avatarCard);
          }}>Ohne Transfer weiter</button>
        )}
      </div>
    </div>
  );
}

const InspectorModal = ({ card, onClose }) => {
  const [gyroActive, setGyroActive] = useState(true);

  useEffect(() => {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }
  }, []);

  return (
    <div className="glass-overlay active" style={{ zIndex: 99999, flexDirection: 'column', padding: '20px', background: 'rgba(5, 5, 8, 0.95)' }}>
      <button className="btn-back" style={{ position: 'absolute', top: '20px', right: '20px', zIndex: 100 }} onClick={onClose}>
        X SCHLIESSEN
      </button>
      
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
        <div className="inspector-card-scaler" style={{ display: 'flex', justifyContent: 'center' }}>
          <Card card={card} context="lexicon" isInspecting={gyroActive} />
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const avatarLabDirtyRef = useRef(false);
  const handleAvatarDirtyChange = React.useCallback(dirty => { avatarLabDirtyRef.current = dirty; }, []);
  const confirmRouteLeave = React.useCallback((currentRoute) => {
    if (currentRoute?.area === 'arsenal' && currentRoute?.screen === 'agent' && !avatarLabDirtyRef.current) return true;
    return window.confirm('Diese laufende Sequenz wirklich verlassen? Ungespeicherte Änderungen können verloren gehen.');
  }, []);
  const navigation = useGameNavigation({ confirmLeave: confirmRouteLeave });
  const { currentView, setLegacyView: setCurrentView, openOverlay: navOpenOverlay, closeOverlay: navCloseOverlay } = navigation;
  /* MOBILE OPTIMIZATION START */
  // NEU: Echter Layout-State für Inline-Style Anpassungen auf dem Handy
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  /* MOBILE OPTIMIZATION END */

  // ── Auth / Cloud ──────────────────────────────────────────────────────────
  const [session,       setSession]       = useState(undefined);
  const [guestMode,     setGuestMode]     = useState(false);
  const cloudSyncReady                    = useRef(false);
  const hadAuthenticatedSession           = useRef(false);

  // ── Roguelike States ──────────────────────────────────────────────────────
  const [avatarCard, setAvatarCard] = useState(() => {
    const saved = localStorage.getItem('aoc_avatar');
    return safeParseJSON(saved, null);
  });
  // NEU: Multi-Avatar Slots (Max 5)
  const [avatars, setAvatars] = useState(() => {
    const saved = localStorage.getItem('aoc_avatars');
    return safeParseJSON(saved, [null, null, null, null, null]);
  });
  // NEU: Multi-Save System
  const [allRuns, setAllRuns] = useState(() => {
    return loadAllRuns();
  });
  const [runContext, _setRunContext] = useState('solo'); 
  const runContextRef = useRef('solo'); // FIX: Verhindert Closure-Traps in Netzwerk-Callbacks
  
  const setRunContext = (ctx) => {
      runContextRef.current = ctx; // Speichert sofort, ohne auf Reacts Render-Zyklus zu warten
      _setRunContext(ctx);
      localStorage.setItem('aoc_last_run_context', ctx);
  };
  
  // Magischer Trick: Das Spiel denkt, es gäbe nur einen Run, holt ihn sich aber dynamisch aus dem Wörterbuch!
  const roguelikeRun = allRuns[runContext] || null;
  const setRoguelikeRun = (updater) => {
    setAllRuns(prev => {
      const ctx = runContextRef.current; // Holt sich den absolut aktuellsten Context
      const nextRun = typeof updater === 'function' ? updater(prev[ctx]) : updater;
      return { ...prev, [ctx]: nextRun };
    });
  };

  const [rewardPacks, setRewardPacks] = useState(() => {
    const saved = localStorage.getItem('aoc_reward_packs');
    return safeParseJSON(saved, []);
  });

  const [ghostPresets, setGhostPresets] = useState(() => {
    const saved = localStorage.getItem('aoc_ghost_presets');
    return safeParseJSON(saved, []);
  });

  const makeStarterInventory = () => [
    ...defaultStarterChars.map(c=>({...c,level:1,isNew:false})),
    ...defaultStarterEffs.map(c=>({...c,level:1,isNew:false})),
  ];
  const makeStarterDecks = () => [
    { id:'deck-'+Date.now(), name:'STARTER DECK',
      chars:defaultStarterChars.map(c=>({...c,level:1,isNew:false})),
      effs: defaultStarterEffs.map(c=>({...c,level:1,isNew:false})),
      isActive:true }
  ];
  const [menuBackdrop] = useState(() => {
    const characters = cardsData.characters || [];
    if (!characters.length) return null;

    const previousName = sessionStorage.getItem('aoc_menu_backdrop');
    let nextIndex = Math.floor(Math.random() * characters.length);
    if (characters.length > 1 && characters[nextIndex]?.name === previousName) {
      nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (characters.length - 1))) % characters.length;
    }

    const nextCharacter = characters[nextIndex];
    sessionStorage.setItem('aoc_menu_backdrop', nextCharacter.name);
    return nextCharacter;
  });
  const [menuBackdropExt, setMenuBackdropExt] = useState('.png');
  const menuBackdropSrc = menuBackdropExt === 'fallback'
    ? `${import.meta.env.BASE_URL}photos/snowden.png`
    : `${import.meta.env.BASE_URL}photos/${getPortraitName(menuBackdrop)}${menuBackdropExt}`;
  const handleMenuBackdropError = () => setMenuBackdropExt(current => (
    current === '.png' ? '.jpg' : current === '.jpg' ? '.jpeg' : 'fallback'
  ));
  const [volSFX, setSFXVol] = useState(() => parseInt(localStorage.getItem('aoc_vol_sfx') || '70'));
  const [volMusic, setMusicVol] = useState(() => parseInt(localStorage.getItem('aoc_vol_music') || '40'));

  useEffect(() => {
    setSFXVolume(volSFX / 100);
    localStorage.setItem('aoc_vol_sfx', volSFX.toString());
  }, [volSFX]);

  useEffect(() => {
    setMusicVolume(volMusic / 100);
    localStorage.setItem('aoc_vol_music', volMusic.toString());
  }, [volMusic]);
  const [difficulty, setDifficulty] = useState(1);
  const [floats, setFloats] = useState([]);
  const [showDifficultySelect, setShowDifficultySelect] = useState(false);
  const [pendingRunConfig, setPendingRunConfig] = useState(null);
  const runSetupStep = Math.max(1, Math.min(3, Number(navigation.route.params?.step) || 1));

  // --- ADMIN BALANCING STATES (NORMAL GAMES) ---
  const [normalPlayerHp, setNormalPlayerHp] = useState(120);
  const [normalEnemyHp, setNormalEnemyHp] = useState(120);

  const username = (session?.user?.user_metadata?.username || '').toUpperCase();
  // Admin wird von der Datenbank entschieden (Tabelle "admins", siehe supabase/migrations),
  // nicht vom Namen – sonst könnte sich jeder "LEON" nennen.
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!session?.user?.id) { setIsAdmin(false); return; }
    let active = true;
    supabase.rpc('is_admin')
      .then(({ data, error }) => { if (active) setIsAdmin(!error && data === true); })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [session?.user?.id]);

  const [credits, setCredits] = useState(() => {
    const saved = localStorage.getItem('aoc_credits');
    return (saved !== null && !isNaN(parseInt(saved))) ? parseInt(saved) : 500;
  });
  const [inventory, setInventory] = useState(() => {
    const savedInv = localStorage.getItem('aoc_inventory');
    if (savedInv !== null) {
      let parsedInv = safeParseJSON(savedInv, []);
      if (!Array.isArray(parsedInv) || parsedInv.length === 0) return makeStarterInventory();
      
      parsedInv = uniqueCards(parsedInv.map(savedCard => rehydrateCard(savedCard)));

      const savedDecks = localStorage.getItem('aoc_decks');
      if (savedDecks) {
        const parsedDecks = safeParseJSON(savedDecks, []);
        
        // FIX: Verwandle das Inventar in eine Map für perfekten Level-Vergleich
        const invMap = new Map(parsedInv.map(c => [c.name, c]));
        
        parsedDecks.forEach(d => {
          [...(d.chars || []), ...(d.effs || [])].forEach(deckCard => {
            const restoredCard = rehydrateCard(deckCard);
            if (!restoredCard) return;
            const poolCard = invMap.get(restoredCard.name);
            
            // Wenn die Karte im Deck ein HÖHERES Level hat, überschreiben!
            if (!poolCard || (deckCard.level || 1) > (poolCard.level || 1)) {
              invMap.set(restoredCard.name, { ...restoredCard, isNew: false });
            }
          });
        });
        return Array.from(invMap.values());
      }
      return parsedInv;
    }
    return [
      ...defaultStarterChars.map(c => ({ ...c, level: 1, isNew: false })),
      ...defaultStarterEffs.map(c => ({ ...c, level: 1, isNew: false })),
    ];
  });
  
  const [runSetupSelection, setRunSetupSelection] = useState(() => {
    const route = window.history.state?.aocRoute;
    const draft = safeParseJSON(localStorage.getItem('aoc_run_setup_draft'), null);
    return route?.area === 'play' && route?.screen === 'solo-setup' && draft
      ? restoreRunSelection(inventory, draft, avatarCard)
      : getInitialRunSelection(inventory, ghostPresets, avatarCard);
  });
  useEffect(() => {
    if (currentView !== 'runsetup') return;
    localStorage.setItem('aoc_run_setup_draft', JSON.stringify({
      chars: runSetupSelection.chars.map(card => card.name),
      effs: runSetupSelection.effs.map(card => card.name),
    }));
  }, [currentView, runSetupSelection]);
  const [decks, setDecks] = useState(() => {
    const savedDecks = localStorage.getItem('aoc_decks');
    if (savedDecks) {
      const parsedDecks = safeParseJSON(savedDecks, []);
      if (Array.isArray(parsedDecks) && parsedDecks.length > 0) return parsedDecks.map(rehydrateDeck);
    }
    return [{ id: 'deck-' + Date.now(), name: 'STARTER DECK', chars: defaultStarterChars.map(c => ({...c, level: 1, isNew: false})), effs: defaultStarterEffs.map(c => ({...c, level: 1, isNew: false})), isActive: true }];
  });

  const [stats, setStats] = useState(() => {
    const s = safeParseJSON(localStorage.getItem('aoc_stats'), { wins: 0, losses: 0 });
    return { packsOpened: 0, upgradesDone: 0, bossDefeats: 0, ...s };
  });

  const [metaStats, setMetaStats] = useState(() => {
    const saved = localStorage.getItem('aoc_meta_stats');
    return safeParseJSON(saved, {});
  });

  const onboardingState = getOnboardingState(metaStats, { avatarCard, allRuns, stats });
  // Solange die drei Prolog-Clashes nicht gespielt sind, läuft der Prolog im echten Kampfbildschirm.
  const prologueInMatch = currentView === 'prologue' && onboardingState.step < 3;
  // Startpunkt beim Betreten einfrieren, damit der Fortschritt den Kampf nicht neu startet.
  const [prologueStart, setPrologueStart] = useState(null);
  useEffect(() => {
    setPrologueStart(prev => (prologueInMatch ? (prev ?? onboardingState.step) : null));
  }, [prologueInMatch, onboardingState.step]);
  
  const [missions, setMissions] = useState(() => {
    const saved = safeParseJSON(localStorage.getItem('aoc_missions'), []);
    if (saved.length === 0 || !saved[0].baseId) return generateNewMissions();
    return saved;
  });

  // RETROACTIVE PATCH: Gib alten Test-Accounts die 3 Taktiken, falls sie fehlen
  useEffect(() => {
    if (!inventory || inventory.length === 0) return;
    const hasEffects = inventory.some(c => c.type === 'effect' || c.buff !== undefined);
    
    const safeStarterEffs = defaultStarterEffs && defaultStarterEffs.length > 0 
      ? defaultStarterEffs 
      : (cardsData.effects ? [...cardsData.effects].slice(0, 3) : []);

    if (!hasEffects && safeStarterEffs.length > 0) {
      const starterEffs = safeStarterEffs.map(c => ({ ...c, level: 1, isNew: true }));
      
      setInventory(prev => {
        // Verhindert doppeltes Hinzufügen durch React Strict Mode
        if (prev.some(c => c.type === 'effect' || c.buff !== undefined)) return prev;
        return [...prev, ...starterEffs];
      });
      
      setDecks(prev => prev.map(d => {
        if (d.isActive && (!d.effs || d.effs.length === 0)) {
          return { ...d, effs: starterEffs };
        }
        return d;
      }));
    }
  }, [inventory]);

  const [freeCycleUsedAt, setFreeCycleUsedAt] = useState(() => {
    const saved = localStorage.getItem('aoc_free_cycle_time');
    return saved ? parseInt(saved, 10) : 0;
  });

  const [lastMatch, setLastMatch] = useState(null);
  const [lexiconInspectCard, setLexiconInspectCard] = useState(null);
  const [lexSearch, setLexSearch] = useState('');
  const [lexFaction, setLexFaction] = useState('ALL'); // FIX: Dieser State hat für das Lexikon gefehlt!



  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // NEU: Ghost Network Sidebar
  const [showSettings, setShowSettings] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null); // { message, onConfirm }
  const [showDevMode, setShowDevMode] = useState(false); // NEU: Stealth Admin Panel
  const openSettingsOverlay = React.useCallback(() => { navOpenOverlay('settings'); setShowSettings(true); }, [navOpenOverlay]);
  const closeSettingsOverlay = React.useCallback(() => { navCloseOverlay('settings'); setShowSettings(false); }, [navCloseOverlay]);
  const openNetworkOverlay = React.useCallback(() => { navOpenOverlay('network'); setIsSidebarOpen(true); }, [navOpenOverlay]);
  const closeNetworkOverlay = React.useCallback(() => { navCloseOverlay('network'); setIsSidebarOpen(false); }, [navCloseOverlay]);
  const closeConfirmDialog = React.useCallback(() => setConfirmDialog(null), [setConfirmDialog]);

  // ── GHOST LINK CHAT & TRANSMISSIONS ──
  const [chatMessages, setChatMessages] = useState([]);
  const [incomingTransmission, setIncomingTransmission] = useState(null);
  const isSidebarOpenRef = React.useRef(isSidebarOpen);
  
  useEffect(() => { isSidebarOpenRef.current = isSidebarOpen; }, [isSidebarOpen]);

  // GLOBALES SIGNAL (DIRECT MESSAGES) ÜBERWACHEN
  useEffect(() => {
    if (!session?.user?.id) return;
    const channel = supabase.channel('global_comms')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `receiver_id=eq.${session.user.id}` }, async (payload) => {
         // Absender-Namen für das HUD-Popup holen
         const { data } = await supabase.from('profiles').select('username').eq('id', payload.new.sender_id).single();
         const senderName = data ? data.username : 'UNKNOWN';
         handleIncomingChat({ sender: senderName, text: payload.new.text });
      })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [session]);

  const handleIncomingChat = (msg) => {
    playSound('upgrade');
    setChatMessages(prev => [...prev, msg]);
    // Popup nur zeigen, wenn das Network geschlossen ist
    if (!isSidebarOpenRef.current) {
      setIncomingTransmission(msg);
      setTimeout(() => setIncomingTransmission(null), 5000);
    }
  };

  const sendChatMessage = (text) => {
    if (!conn) return;
    const msg = { sender: username, text, timestamp: Date.now() };
    broadcast({ type: 'CHAT_MESSAGE', payload: msg });
    setChatMessages(prev => [...prev, msg]);
  };
  const [systemLogs, setSystemLogs] = useState(["[SYSTEM] Kern-Module initialisiert...", "[NETWORK] Ghost-Verschlüsselung aktiv."]);

  // ── GHOST NODE AUTO-UPDATER LISTENER ──
  useEffect(() => {
    // Prüfen, ob wir in Electron sind und die API geladen wurde
    if (window.electronAPI && window.electronAPI.onUpdateMessage) {
      const cleanup = window.electronAPI.onUpdateMessage((message) => {
        // Die Nachricht vom Updater direkt ins Terminal schieben
        setSystemLogs(prev => [...prev.slice(-4), message]);
      });
      return cleanup; // Entfernt den Listener, wenn die Komponente unmountet
    }
  }, []);

  // Kleiner Effekt für die Live-Konsole unten rechts im Dashboard
  useEffect(() => {
    if (currentView !== 'menu') return;
    const logInterval = setInterval(() => {
      const logs = [
        `[LOG] Agent ${session?.user?.user_metadata?.username || 'GHOST'} synchronisiert Daten...`,
        `[GHOST] Node-Sektor ${Math.floor(Math.random()*99)} Scan läuft...`,
        `[SYSTEM] Cache-Bereinigung abgeschlossen.`,
        `[NET] Latenz zu Ghost-Zentrum: ${Math.floor(Math.random()*20)+5}ms`,
        `[LOG] Neue Verschlüsselungs-Keys generiert.`,
        `[SYNC] Cloud-Abgleich Sektor ${Math.floor(Math.random()*5)+1} erfolgreich.`
      ];
      setSystemLogs(prev => [...prev.slice(-4), logs[Math.floor(Math.random() * logs.length)]]);
    }, 4500);
    return () => clearInterval(logInterval);
  }, [session, currentView]);

  // ADMIN STATE: Dynamischer HP-Faktor (GLOBAL CLOUD STATE)
  const [baseHp, setBaseHp] = useState(200);

  useEffect(() => {
    // 1. Lade den aktuellen Wert beim Start
    const fetchGlobalHp = async () => {
      // FIX: .maybeSingle() verhindert den 406 Crash, falls die Tabelle/Zeile noch nicht existiert!
      const { data } = await supabase.from('game_settings').select('base_hp').eq('id', 1).maybeSingle();
      if (data && data.base_hp) setBaseHp(data.base_hp);
    };
    fetchGlobalHp();

    // 2. Lausche live auf Änderungen von anderen Admins
    const hpSub = supabase.channel('hp_sync')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'game_settings', filter: 'id=eq.1' }, (payload) => {
         setBaseHp(payload.new.base_hp);
      })
      .subscribe();

    return () => { supabase.removeChannel(hpSub); };
  }, []);

  // --- MULTIPLAYER STATE ---
  const [peer, setPeer] = useState(null);
  const peerRef = useRef(null);
  useEffect(() => { peerRef.current = peer; }, [peer]);

  // Destroy peer on unmount to prevent WebRTC leaks
  useEffect(() => {
    return () => { if (peerRef.current) { peerRef.current.destroy(); peerRef.current = null; } };
  }, []);

  const [myPeerId, setMyPeerId] = useState('');
  const [remotePeerId, setRemotePeerId] = useState('');

  const [conn, setConn] = useState(null);
  const connRef = useRef(null); // NEU: Sicherer Ref für die Client-Verbindung
  useEffect(() => { connRef.current = conn; }, [conn]);
  
  // NEU: Der Host speichert hier alle Client-Verbindungen (Multiplayer-Routing)
  const [hostConnections, setHostConnections] = useState([]); 
  const hostConnsRef = useRef([]); // Stale-Closure Schutz für Host
  useEffect(() => { hostConnsRef.current = hostConnections; }, [hostConnections]);

  const [lobbyMode, setLobbyMode] = useState('select'); 
  const lobbyModeRef = useRef('select'); // NEU: Sicherer Ref für Host/Client Check
  useEffect(() => { lobbyModeRef.current = lobbyMode; }, [lobbyMode]);

  const [isCoopMode, setIsCoopMode] = useState(false); 
  const [squadSize, setSquadSize] = useState(2); 
      const [lobbyClientReady, setLobbyClientReady] = useState(false); 
      const [lobbyClientReadies, setLobbyClientReadies] = useState(0); 
      const hostLobbyReadiesRef = useRef({}); // NEU: Bulletproof Dictionary für Ready-States pro Spieler!
      const [lobbySelectedMode, setLobbySelectedMode] = useState('pvp');
      const [fairDuelMode, setFairDuelMode] = useState(true);
      const [incomingInvite, setIncomingInvite] = useState(null);
      const [pendingOutgoingInvite, setPendingOutgoingInvite] = useState(null);
      const [sentLobbyInvites, setSentLobbyInvites] = useState(new Set()); // NEU: Tracking für Direkt-Einladungen
  const [myOnlineDeck, setMyOnlineDeck] = useState(null);
  
  // SQUAD SIGNATURE PROTOCOL: Verhindert Overwrites von Solo- oder anderen Co-Op Runs
  const [lobbyMembers, setLobbyMembers] = useState([]);
  const lobbyMembersRef = useRef([]);
  useEffect(() => { lobbyMembersRef.current = lobbyMembers; }, [lobbyMembers]);

  const updateRunContextForSquad = (members) => {
      if (!members || members.length <= 1) { setRunContext('solo'); return; }
      const sig = 'coop_' + [...members].sort().join('_');
      setRunContext(sig);
  };
  
  // Reparierte fehlende States
      const [remoteDeck, setRemoteDeck] = useState(null);
      const [coopAIDecks, setCoopAIDecks] = useState(null);
      const [friends, setFriends] = useState([]); // NEU: Liste für Ghost Node Direct-Invites
      
      const [onlineUsers, setOnlineUsers] = useState({}); // NEU: Ghost Network Presence
      const [toastRequest, setToastRequest] = useState(null); // NEU: Freundschafts-Toast

      const [clientSquadReady, setClientSquadReady] = useState(null); // Für den Client
      const hostSquadReadiesRef = useRef({}); // NEU: Bulletproof Dictionary für fertige Squads
      const [clientSquadReadies, setClientSquadReadies] = useState([]); // Array für UI Count

  // ── SQUAD MSG INBOX ───────────────────────────────────────────────────────
  // Zentraler State für alle Map-relevanten Nachrichten aus dem Netzwerk.
  // Wird von App.jsx befüllt (alle Verbindungen!) und von RoguelikeMap gelesen.
  // _ts sorgt dafür, dass jede Nachricht als "neu" erkannt wird, auch wenn der Typ gleich bleibt.
  const [squadMsg, setSquadMsg] = useState(null);
  const [mySquadReady, setMySquadReady] = useState(false);
  const [roguelikeMatchData, setRoguelikeMatchData] = useState(null);
  const [roguelikeEventData, setRoguelikeEventData] = useState(null);
  const [rewardData, setRewardData] = useState(null);
  const [rewardMapPreview, setRewardMapPreview] = useState(false);
  const [runFailure, setRunFailure] = useState(null);
  const activeDeck = decks.find(d => d.isActive) || decks[0];
  const rogueProgress = getRogueLevel(metaStats.rogue_xp || 0);
  const nextRogueUnlock = ROGUE_UNLOCKS.find(unlock => unlock.level > rogueProgress.level) || null;

  // --- GLOBAL SOUNDTRACK ENGINE ---
  useEffect(() => {
    const handleMusicSwitch = () => {
      if (currentView === 'match') {
        const isBoss = roguelikeMatchData?.node?.type === 'boss' || (!roguelikeMatchData && difficulty === 4);
        playMusic(isBoss ? 'boss' : 'fight');
      } else {
        playMusic('menu');
      }
    };

    // 1. Initialer Versuch (wird oft blockiert, setzt aber den Status)
    handleMusicSwitch();

    // 2. INTERACTION UNLOCKER: Erzwingt den Start beim allerersten Klick oder Tastendruck
    const unlockAudio = () => {
      handleMusicSwitch();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };

    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [currentView, roguelikeMatchData, difficulty]);3

  // NEU: Freunde für das Schnell-Invite-System im Ghost Node Hub laden
  useEffect(() => {
    if (!session?.user?.id) return;
    const loadFriends = async () => {
        const { data } = await supabase.from('profiles').select('id, username').neq('id', session.user.id).limit(10);
        if (data) setFriends(data);
    };
    loadFriends();
  }, [session]);

  // NEU: Supabase Realtime & Presence Listener (Invites, Friends & Online Status)
  useEffect(() => {
    if (!session?.user?.id) return;
    
    // 1. Invites (Game Requests) - Hört auf INSERT und UPDATE (event: '*')
    const inviteSub = supabase.channel('realtime_game_invites')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_invites', filter: `receiver_id=eq.${session.user.id}` }, (payload) => {
         const record = payload.new;
         if (record && record.status === 'pending') { 
             playSound('crisis'); 
             setIncomingInvite(record); 
         }
      })
      .subscribe();

    // 1b. Friend Requests (Toasts) - Eigener, sicherer Kanal
    const friendSub = supabase.channel('realtime_friend_requests')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships', filter: `user_id_2=eq.${session.user.id}` }, async (payload) => {
         if (payload.new.status === 'pending') {
             playSound('click');
             const { data } = await supabase.from('profiles').select('username').eq('id', payload.new.user_id_1).single();
             if (data) {
                 setToastRequest({ id: payload.new.id, username: data.username });
                 setTimeout(() => setToastRequest(null), 8000); // Verschwindet nach 8 Sekunden
             }
         }
      })
      .subscribe();

    // 2. Presence Tracking (Online Status)
    const presenceChannel = supabase.channel('global_presence');
    presenceChannel.on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState();
        const usersOnline = {};
        for (const id in state) { usersOnline[state[id][0].user_id] = state[id][0].status; }
        setOnlineUsers(usersOnline);
    }).subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
            await presenceChannel.track({ user_id: session.user.id, status: currentView === 'match' ? 'ingame' : 'menu' });
        }
    });

    return () => { 
        supabase.removeChannel(inviteSub); 
        supabase.removeChannel(friendSub); 
        supabase.removeChannel(presenceChannel); 
    };
  }, [session, currentView]); // Update Status wenn View wechselt
 
  // FIX: Lighthouse-Protokoll - Host sendet regelmäßige Heartbeats, Client synct Deck
  useEffect(() => {
    if (!conn || !isCoopMode || !roguelikeRun) return;
    
    // Eigene Karten sofort einmalig an den Neural Link des Partners senden
    sendNetworkMessage(conn, { type: 'DECK_SYNC', chars: roguelikeRun.runDeck.chars, effs: roguelikeRun.runDeck.effs }, username);
    
    if (lobbyMode === 'host') {
            const beaconInterval = setInterval(() => {
                const currentPath = JSON.parse(localStorage.getItem('aoc_path_' + roguelikeRun.seed) || '[]');
                
                // Der Lighthouse-Snapshot erzwingt globale UI-Integrität
                broadcast({ 
                    type: 'LIGHTHOUSE_BEACON', 
                    runState: {
                        hp: roguelikeRun.currentHP, 
                        sector: roguelikeRun.sector, 
                        node: roguelikeRun.node, 
                        seed: roguelikeRun.seed,
                        pathHistory: currentPath,
                        fullRun: roguelikeRun // FIX: Kompletten Run mitsenden als ultimativen Fallback
                    },
                    view: currentView
                });
            }, 8000); // Alle 8 Sekunden feuert der Host einen Sync-Beacon
        
        return () => clearInterval(beaconInterval);
    }
  }, [conn, isCoopMode, roguelikeRun, lobbyMode, currentView]); // Broadcast ist ref-basiert

  useEffect(()=>{
    localStorage.setItem('aoc_credits',   credits.toString());
    localStorage.setItem('aoc_inventory', JSON.stringify(inventory));
    localStorage.setItem('aoc_decks',     JSON.stringify(decks));
    localStorage.setItem('aoc_stats',     JSON.stringify(stats));
    localStorage.setItem('aoc_missions',  JSON.stringify(missions));
    localStorage.setItem('aoc_avatar',    JSON.stringify(avatarCard));
    localStorage.setItem('aoc_avatars',   JSON.stringify(avatars)); // NEU
    localStorage.setItem('aoc_all_runs',  JSON.stringify(allRuns));
    localStorage.setItem('aoc_reward_packs', JSON.stringify(rewardPacks));
    localStorage.setItem('aoc_meta_stats', JSON.stringify(metaStats));
    localStorage.setItem('aoc_ghost_presets', JSON.stringify(ghostPresets));
  },[credits,inventory,decks,stats,missions,avatarCard,allRuns,rewardPacks,metaStats,ghostPresets]);

  // ── Supabase Auth ─────────────────────────────────────────────────────────
  useEffect(() => {
    let subRef;
    const init = async () => {
      try {
        const { data: { session: s } } = await supabase.auth.getSession();
        setSession(s ?? null);
        if (s) {
          hadAuthenticatedSession.current = true;
          cloudSyncReady.current = false;
          await loadProfile(s.user);
        }
      } catch (e) {
        console.error("Auth Init Error", e);
        setSession(null);
      }
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_, s) => {
        setSession(s ?? null);
        if (s) {
          hadAuthenticatedSession.current = true;
          cloudSyncReady.current = false;
          loadProfile(s.user);
        } else if (hadAuthenticatedSession.current) {
          hadAuthenticatedSession.current = false;
          cloudSyncReady.current = false;
          // Nur ein echter Logout leert Account-Daten. Das initiale SIGNED_OUT-
          // Event darf bestehende lokale Gast-Spielstände nicht überschreiben.
          setCredits(500);
          setInventory(makeStarterInventory());
          setDecks(makeStarterDecks());
          setAvatarCard(null);
          setAvatars([null, null, null, null, null]);
          setAllRuns({ solo: null });
          setMissions(generateNewMissions()); // NEU: Missionen des alten Accounts leeren
        }
      });
      subRef = subscription;
    };
    init();
    return () => { subRef?.unsubscribe(); };
  }, []);

  const loadProfile = async (user) => {
    cloudSyncReady.current = false;
    try {
      const { data: p, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw error;

      if (p) {
        if (p.credits != null && !isNaN(p.credits)) setCredits(p.credits);
        
        // NEU: Auto-Sync für Cloud-Daten. 
        // Wir nehmen die Namen aus der DB, aber die Stats frisch aus der cards.json.
        const allBaseCards = [...cardsData.characters, ...(cardsData.effects || [])];

        if (p.inventory?.length) {
          const syncedInv = uniqueCards(p.inventory.map(savedCard => {
            if (RETIRED_CARD_IDS.has(String(savedCard.id)) || RETIRED_CARD_NAMES.has(savedCard.name)) return rehydrateCard(savedCard);
            const baseCard = allBaseCards.find(c => c.name === savedCard.name);
            // Falls die Karte in der JSON existiert, überschreibe Stats, behalte Level/SP
            return baseCard ? { ...baseCard, level: savedCard.level, isNew: savedCard.isNew, sp: savedCard.sp } : savedCard;
          }));
          setInventory(syncedInv);
          localStorage.setItem('aoc_inventory', JSON.stringify(syncedInv));
        }

        if (p.decks?.length) {
          const syncedDecks = p.decks.map(deck => ({
            ...deck,
            chars: uniqueCards((deck.chars || []).map(savedCard => {
              if (RETIRED_CARD_IDS.has(String(savedCard.id)) || RETIRED_CARD_NAMES.has(savedCard.name)) return rehydrateCard(savedCard);
              const baseCard = allBaseCards.find(c => c.name === savedCard.name);
              return baseCard ? { ...baseCard, level: savedCard.level, isNew: savedCard.isNew, sp: savedCard.sp } : savedCard;
            })),
            effs: (deck.effs || []).map(savedCard => {
              const baseCard = allBaseCards.find(c => c.name === savedCard.name);
              return baseCard ? { ...baseCard, level: savedCard.level, isNew: savedCard.isNew, sp: savedCard.sp } : savedCard;
            })
          }));
          setDecks(syncedDecks);
          localStorage.setItem('aoc_decks', JSON.stringify(syncedDecks));
        }
        
        if (p.avatar_card) {
          const baseAvatar = allBaseCards.find(c => c.name === p.avatar_card.name);
          let avatarData = baseAvatar ? { ...baseAvatar, sp: p.avatar_card.sp } : p.avatar_card;
          const normalizedName = p.username?.toUpperCase();
          if (normalizedName === 'MANU') avatarData.photo = 'avatars/manu.png';
          else if (normalizedName === 'LEON') avatarData.photo = 'avatars/leon.png';
          setAvatarCard(avatarData);
        } else if (p.avatar_card === null) {
          setAvatarCard(null);
        }

        // NEU: Lade alle 5 Avatar-Slots aus der Cloud
        if (p.avatars && Array.isArray(p.avatars)) {
          setAvatars(p.avatars);
          localStorage.setItem('aoc_avatars', JSON.stringify(p.avatars));
        }
        if (p.active_run !== undefined) {
           if (p.active_run && typeof p.active_run === 'object' && ('solo' in p.active_run || Object.keys(p.active_run).some(k => k.startsWith('coop_')))) {
               setAllRuns(p.active_run);
           } else {
               setAllRuns({ solo: p.active_run });
           }
        }
        if (p.meta_stats !== undefined) setMetaStats(p.meta_stats || {});
        
        // Settings & Packs aus der Cloud
        if (p.settings) {
          setSFXVol(p.settings.vol_sfx ?? 70);
          setMusicVol(p.settings.vol_music ?? 40);
        }
        if (p.reward_packs) setRewardPacks(p.reward_packs);
        if (p.ghost_presets) setGhostPresets(p.ghost_presets);

        // NEU: Missionen aus der Cloud laden
        if (p.missions && p.missions.length > 0) {
            setMissions(p.missions);
        } else {
            setMissions(generateNewMissions());
        }

        localStorage.setItem('aoc_credits', (p.credits || 500).toString());
        localStorage.setItem('aoc_inventory', JSON.stringify(p.inventory || []));
        localStorage.setItem('aoc_decks', JSON.stringify(p.decks || []));
        localStorage.setItem('aoc_avatar', JSON.stringify(p.avatar_card || null));
        localStorage.setItem('aoc_all_runs', JSON.stringify(p.active_run ? (p.active_run.solo !== undefined ? p.active_run : { solo: p.active_run }) : { solo: null }));
        localStorage.setItem('aoc_meta_stats', JSON.stringify(p.meta_stats || {}));
        
      } else {
        const inv = makeStarterInventory();
        const d = makeStarterDecks();
        const initialMissions = generateNewMissions(); 
        
        const { error: insertError } = await supabase.from('profiles').insert({
          id: user.id, username: (user.user_metadata?.username || 'AGENT').toUpperCase(),
          credits: 500, inventory: inv, decks: d, avatar_card: null, active_run: null, meta_stats: {}, missions: initialMissions, ghost_presets: []
        });

        if (insertError) {
          console.error("[SUPABASE INSERT ERROR]:", insertError);
          alert("PROFIL ERSTELLEN FEHLGESCHLAGEN:\n" + insertError.message);
        }

        setCredits(500); setInventory(inv); setDecks(d); setMissions(initialMissions);
      }
      cloudSyncReady.current = true;
    } catch (e) {
      console.error('[Profile Load Error]', e);
    }
  };

  // ── Cloud-Save Logik ──
  const saveToCloud = async (updates) => {
    if (!session?.user?.id || !cloudSyncReady.current) return;

    try {
      const { error } = await supabase.from('profiles').update(updates).eq('id', session.user.id);
      
      if (error) {
        console.error("[SUPABASE ERROR]:", error);
        // FIX: Kein blockierendes alert() mehr! 
        // Ein kurzer Netzwerk-Hiccup darf das Spiel (und den Co-Op Sync) nicht einfrieren.
        // Die lokalen Daten (localStorage) sind ohnehin sicher und syncen sich beim nächsten Versuch.
      } else {
        console.log("[SYSTEM] Cloud-Save erfolgreich!");
      }
    } catch (error) {
      console.error("[SYSTEM] Netzwerkfehler:", error);
    }
  };

  useEffect(() => {
    // CLOUD SHIELD CHECK
    if (guestMode || !cloudSyncReady.current) return;

    const t = setTimeout(() => {
      // NEU: Packs und einzigartige Karten dynamisch fürs Leaderboard erfassen
      const uniqueCardsCount = new Set(inventory.map(c => c.name)).size;
      const syncedMeta = {
        ...metaStats,
        packs_opened: stats.packsOpened || 0,
        cards_collected: uniqueCardsCount
      };

      saveToCloud({ 
          credits, 
          inventory, 
          decks, 
          avatar_card: avatarCard, 
          avatars: avatars, 
          active_run: allRuns,
          meta_stats: syncedMeta,
          missions: missions,
          settings: { vol_sfx: volSFX, vol_music: volMusic },
          reward_packs: rewardPacks,
          ghost_presets: ghostPresets
        });
      }, 1500);
      return () => clearTimeout(t);
    }, [credits, inventory, decks, avatarCard, avatars, allRuns, metaStats, missions, volSFX, volMusic, rewardPacks, ghostPresets, guestMode, session]);

  // NEU: Manueller Claim-Handler für System Overrides
  const claimOverride = (ach, e) => {
    playSound('win');
    setMetaStats(prev => {
      const claimed = prev.claimed_achievements || [];
      if (!claimed.includes(ach.id)) {
        return { ...prev, claimed_achievements: [...claimed, ach.id] };
      }
      return prev;
    });
    handleCreditGain(e.clientX, e.clientY, ach.reward);
  };

  // Prüft, ob es uneingelöste Achievements gibt (für den Dot im Menü)
  const hasClaimableOverrides = ACHIEVEMENTS.some(ach => {
    const claimed = metaStats?.claimed_achievements || [];
    if (claimed.includes(ach.id)) return false;
    return (metaStats?.[ach.type] || 0) >= ach.target;
  });

  const handleGuestLogin = ()=>{ cloudSyncReady.current=true; setGuestMode(true); };
  const handleQuickStart = () => {
    cloudSyncReady.current = true;
    setGuestMode(true);
    if (['runsetup', 'roguelikemap', 'roguelikeevent', 'roguelikereward'].includes(currentView)
      || (currentView === 'match' && navigation.route.params?.mode === 'rogue')) return;
    if (shouldStartPrologue({ metaStats, avatarCard, allRuns, stats })) {
      setMetaStats(prev => withOnboarding(prev, { status: 'prologue', step: onboardingState.step }));
      navigation.navigate({ area: 'play', screen: 'prologue' });
      return;
    }
    if (allRuns.solo) {
      openRunCheckpoint('solo', allRuns.solo);
      return;
    }
    navigation.navigate({ area: 'home', screen: 'main' });
  };
  const handleLogout = async ()=>{
    playSound('click');
    if (window.confirm('Ausloggen? Fortschritt ist in der Cloud gespeichert.')) {
      await supabase.auth.signOut(); setGuestMode(false); setSession(null);
    }
  };

  useEffect(() => {
    const handler = () => {
      setRoguelikeRun(null);
      setCurrentView('playhub');
    };
    window.addEventListener('abortRun', handler);
    return () => window.removeEventListener('abortRun', handler);
  }, []);

// --- GLOBALES CLICK-AUDIO ---
  useEffect(() => {
    const handleGlobalClick = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const isButton = e.target.closest('button');
      let hasPointer = false;
      try {
        hasPointer = window.getComputedStyle(e.target).cursor === 'pointer' || 
                     window.getComputedStyle(e.target.parentElement).cursor === 'pointer';
      } catch(err) {}

      if (isButton || hasPointer) {
        playSound('click');
      }
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, []);

  // --- GLOBALES KEY-ROUTING (ESC & LEERTASTE) ---
  useEffect(() => {
    const handleGlobalKeys = (e) => {
      // Ignoriere Tastendrücke in Such- oder Chatfeldern
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      // 1. LEERTASTE = WEITER / ACTION
      if (e.code === 'Space') {
        const actionBtn = document.querySelector('.space-action-btn');
        if (actionBtn) {
          const style = window.getComputedStyle(actionBtn);
          // Nur auslösen, wenn der Button nicht deaktiviert oder ausgegraut ist
          if (!actionBtn.disabled && style.pointerEvents !== 'none' && style.opacity !== '0.3' && style.opacity !== '0.5') {
            e.preventDefault(); // Verhindert das lästige Runterscrollen der Seite
            actionBtn.click();
            return;
          }
        }
      }

      // 2. ESC = ZURÜCK / ABBRECHEN
      if (e.key === 'Escape') {
        // 1. Priorität: Overlays & Modals schließen
        if (confirmDialog) { playSound('click'); setConfirmDialog(null); return; }
        if (showSettings) { playSound('click'); closeSettingsOverlay(); return; }
        if (isSidebarOpen) { playSound('click'); closeNetworkOverlay(); return; }
        if (lexiconInspectCard) { playSound('click'); setLexiconInspectCard(null); return; }
        if (pendingOutgoingInvite) { playSound('click'); disconnectPeer(); setPendingOutgoingInvite(null); return; }

           // 2. Priorität: Sub-Menü im Hauptmenü (Mission Starten) abbrechen
        if (currentView === 'menu' && showDifficultySelect) {
            playSound('click'); 
            setShowDifficultySelect(false); 
            return; 
        }

        // 3. Priorität: lokaler Schritt im geführten Run-Start
        if (currentView === 'runsetup' && runSetupStep > 1) {
          playSound('click');
          navigation.back();
          return;
        }

        if (currentView === 'avatarlab') {
          window.dispatchEvent(new Event('aoc:avatar-back'));
          return;
        }

        // 4. Priorität: zentraler Routen-Controller (identisch zum sichtbaren Zurück)
        if (navigation.back()) {
          playSound('click');
          return;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [currentView, runSetupStep, showDifficultySelect, showSettings, isSidebarOpen, confirmDialog, lexiconInspectCard, pendingOutgoingInvite, conn, navigation, closeSettingsOverlay, closeNetworkOverlay]);

  const updateAvatar = (newAvatar) => { setAvatarCard(newAvatar); };

  const handlePrologueProgress = step => {
    setMetaStats(prev => withOnboarding(prev, { status: 'prologue', step }));
  };

  const handlePrologueComplete = codename => {
    const starterAgent = {
      id: 'avatar',
      name: codename.trim().toUpperCase(),
      faction: 'Tech Cartel',
      type: 'std',
      level: 1,
      sp: 3,
      gti: 51,
      archetype: 'hacker',
      customArt: './photos/avatars/avatar1.jpeg',
      customColor: '#d9493f',
      stats: { tech: 85, capital: 40, influence: 40, intrigue: 40, sabotage: 60, force: 40 },
      balanceVersion: 3,
    };
    const starterChars = defaultStarterChars.slice(0, 5).map(card => ({ ...card, level: 1, isNew: false }));
    const starterEffs = defaultStarterEffs.slice(0, 2).map(card => ({ ...card, level: 1, isNew: false }));
    setAvatarCard(starterAgent);
    setAvatars(previous => {
      const next = Array.isArray(previous) ? [...previous] : [null, null, null, null, null];
      const target = next.findIndex(slot => !slot);
      next[target >= 0 ? target : 0] = starterAgent;
      return next;
    });
    setGhostPresets(previous => [
      ...(previous || []).filter(preset => preset?.id !== 'starter-prologue'),
      {
        id: 'starter-prologue',
        name: 'STARTER SQUAD',
        chars: starterChars.map(card => card.name),
        effs: starterEffs.map(card => card.name),
      },
    ]);
    setRunContext('solo');
    setPendingRunConfig(null);
    setRunSetupSelection({ chars: starterChars, effs: starterEffs });
    setMetaStats(prev => withOnboarding(prev, { status: 'complete', step: 3 }));
    navigation.navigate({ area: 'play', screen: 'solo-setup', params: { step: 1 } }, { replace: true });
  };

  const generateAIDeck = (nodeObj, sector, overrideSquadSize = null, variant = 0) => {
    const isBoss = nodeObj.type === 'boss';
    const isElite = nodeObj.type === 'elite';
    const nodeName = (nodeObj.name || "").toLowerCase();
    const random = createSeededRandom(roguelikeRun?.seed || 0, sector, nodeObj.id || nodeObj.name, 'ai-deck', variant);

    // 1. DYNAMISCHE SCHWIERIGKEIT BERECHNEN
    // KI-Stufe und Kartenlevel der Gegner steigen gleichmäßig mit dem Sektor (roguelikeEngine).
    const enemyProfile = getRogueEnemyProfile({
      sector,
      nodeType: isBoss ? 'boss' : isElite ? 'elite' : 'standard',
      ascension: roguelikeRun?.ascension || 0,
    });
    const diff = enemyProfile.difficulty;

    // 2. V3 HP-KURVE; Co-op skaliert exakt einmal mit 1 + 0,8 je weiterem Spieler.
    const effectiveSquadSize = overrideSquadSize !== null ? overrideSquadSize : squadSize;
    const aHP = getRogueEnemyHP({
      sector,
      nodeType: isBoss ? 'boss' : isElite ? 'elite' : 'standard',
      players: isCoopMode ? effectiveSquadSize : 1,
      ascension: roguelikeRun?.ascension || 0,
    });

    // 3. THEMATISCHES FACTION-MAPPING (Node-Name -> Deck-Strategie)
    const getFactionByNode = (name) => {
      if (name.includes('bank') || name.includes('börse') || name.includes('wall street')) return 'Finance Elite';
      if (name.includes('server') || name.includes('zentrum') || name.includes('labor'))   return 'Tech Cartel';
      if (name.includes('palast') || name.includes('botschaft') || name.includes('amt'))   return 'Hegemony';
      if (name.includes('slum') || name.includes('hinterhof') || name.includes('gasse'))   return 'Shadow Power';
      if (name.includes('tempel') || name.includes('kathedrale') || name.includes('kult')) return 'Fanatics';
      if (name.includes('behörde') || name.includes('ministerium'))                        return 'Bureaucracy Apparatus';
      if (name.includes('abhör') || name.includes('bunker') || name.includes('safehouse')) return 'Intelligence Syndicate';
      if (name.includes('öl') || name.includes('mine') || name.includes('raffinerie'))     return 'Energy Oligarchs';
      return null;
    };

    const forcedFac = getFactionByNode(nodeName);

    // 4. DECK ZUSAMMENSTELLEN (Ghost Node Edition: 6 Chars + 2 Effekte)
    let charPool = [...cardsData.characters];
    let effPool = cardsData.effects || [];
    let pickedChars = [];
    let pickedEffs = [];

    const validFactions = shuffle(allFactions, random).filter(f =>
      charPool.filter(c => (Array.isArray(c.faction) ? c.faction : [c.faction]).includes(f)).length >= 3,
    );
    const synFac = forcedFac || validFactions[0];

    // Gegnerkarten aus dem GTI-Band des Sektors: je Sektor stärker, Bosse am stärksten.
    // Ab Operative bevorzugt die KI Karten der passenden Fraktion.
    const [gtiMin, gtiMax] = getRogueEnemyGtiBand({ sector, nodeType: isBoss ? 'boss' : isElite ? 'elite' : 'standard' });
    const factionsOf = card => (Array.isArray(card.faction) ? card.faction : [card.faction]);
    let bandPool = charPool.filter(card => (card.gti || 0) >= gtiMin && (card.gti || 0) <= gtiMax);
    if (bandPool.length < 6) {
      const middle = (gtiMin + gtiMax) / 2;
      bandPool = [...charPool].sort((a, b) => Math.abs((a.gti || 0) - middle) - Math.abs((b.gti || 0) - middle)).slice(0, 12);
    }
    pickedChars = shuffle(bandPool, random)
      .sort((a, b) => {
        if (diff <= 1) return 0;
        return Number(factionsOf(b).includes(synFac)) - Number(factionsOf(a).includes(synFac));
      })
      .slice(0, 6);

    // Effekte nach KI-Stufe, Level aller Gegnerkarten nach Sektor (enemyProfile.cardLevel)
    if (diff === 1) {
        pickedEffs = shuffle(effPool.filter(e => e.type !== 'apex' && getTacticCost(e) <= 2), random).slice(0, 1);
    } else if (diff === 2) {
        pickedEffs = shuffle(effPool.filter(e => e.type !== 'apex'), random).slice(0, 2);
    } else if (diff === 3) {
        pickedEffs = shuffle(effPool, random).sort((a,b) => (b.bonus||0) - (a.bonus||0)).slice(0, 2);
    } else {
        pickedEffs = shuffle(effPool, random).sort((a) => (a.type==='apex'?-1:1)).slice(0, 2);
    }
    pickedChars = pickedChars.map(c => ({ ...c, level: enemyProfile.cardLevel }));
    pickedEffs = pickedEffs.map(e => ({ ...e, level: enemyProfile.cardLevel }));

    return { 
        aiChars: shuffle(pickedChars, random).map(c => ({ ...c, stats: c.stats ? { ...c.stats } : undefined })),
        aiEffs: pickedEffs, 
        difficulty: diff, 
        initialAHP: aHP, 
        node: nodeObj 
    };
  };

  const beginSoloSetup = (config = null) => {
    setRunContext('solo');
    setIsCoopMode(false);
    setLobbyMode('select');
    setPendingRunConfig(config);
    setRunSetupSelection(getInitialRunSelection(inventory, ghostPresets, avatarCard));
    navigation.navigate({ area: 'play', screen: 'solo-setup', params: { step: 1 } });
  };

  const beginCoopSetup = () => {
    setPendingRunConfig({ mode: 'coop' });
    setRunSetupSelection(getInitialRunSelection(inventory, ghostPresets, avatarCard));
    navigation.navigate({ area: 'play', screen: 'solo-setup', params: { step: 1 } });
  };

  const changeRunSetupStep = nextStep => {
    const next = typeof nextStep === 'function' ? nextStep(runSetupStep) : nextStep;
    const safeNext = Math.max(1, Math.min(3, Number(next) || 1));
    if (safeNext < runSetupStep) {
      navigation.back();
      return;
    }
    navigation.navigate({
      area: 'play',
      screen: 'solo-setup',
      params: { ...navigation.route.params, step: safeNext },
      origin: navigation.route.origin,
    }, { preserveOrigin: true });
  };

  const getPreferredActiveRun = () => {
    const remembered = localStorage.getItem('aoc_last_run_context');
    if (remembered && allRuns[remembered]) return { context: remembered, run: allRuns[remembered] };
    if (allRuns.solo) return { context: 'solo', run: allRuns.solo };
    const entry = Object.entries(allRuns).find(([, run]) => !!run);
    return entry ? { context: entry[0], run: entry[1] } : null;
  };

  const openRunCheckpoint = (context, run) => {
    setRunContext(context);
    if (context === 'solo') {
      setIsCoopMode(false);
      setLobbyMode('select');
    }
    const checkpoint = getRunCheckpoint(run);
    if (context === 'solo' && checkpoint === 'reward') {
      setRewardData(run.pendingReward);
      setCurrentView('roguelikereward');
    } else if (context === 'solo' && checkpoint === 'event') {
      setRoguelikeEventData(run.pendingEvent);
      setCurrentView('roguelikeevent');
    } else {
      setCurrentView('roguelikemap');
    }
  };

  const startRoguelikeRunWithDeck = (selectedChars, selectedEffs) => {
    if (!avatarCard) {
        alert("Fehler: Bitte wähle zuerst einen Avatar im Menü aus!");
        return;
    }

    if (isCoopMode) {
        if (lobbyMode === 'join') {
            // FIX: Wir nutzen unseren sicheren 'broadcast', der nie von Stale Closures betroffen ist!
            broadcast({ type: 'CLIENT_SQUAD_READY', payload: { chars: selectedChars, effs: selectedEffs, avatarCard } });
            setMySquadReady(true);
            return;
        }

        if (lobbyMode === 'host') {
            if (clientSquadReadies.length < squadSize - 1) {
                alert("Warte auf alle Partner, bis sie ihr Squad bestätigt haben!");
                return;
            }
            
            // DEEP CLONE: Trennt die Karten komplett vom permanenten Inventar!
            let hostChars = [{ ...avatarCard }, ...JSON.parse(JSON.stringify(selectedChars))];

            // FIX: Co-Op Base skaliert jetzt mit SquadSize (500 HP pro Agent)
            const teamHP = getRunMaxHP({ players: squadSize, failsafeUnlocked: rogueProgress.level >= 2 });
            const hostRun = createRoguelikeRun({
              chars: hostChars,
              effs: selectedEffs,
              maxHP: teamHP,
              isCoop: true,
            });
            setPendingRunConfig(null);
            setRoguelikeRun(hostRun);
            
            // BULLETPROOF: Jedem Client anhand seiner Peer-ID exakt sein Deck senden!
            hostConnsRef.current.forEach(c => {
                if (c && c.open) {
                    // Hole das Payload spezifisch für diese Verbindung
                    const clientPayload = hostSquadReadiesRef.current[c.peer];
                    if (clientPayload) {
                        const clientChars = [{ ...clientPayload.avatarCard }, ...JSON.parse(JSON.stringify(clientPayload.chars))];
                        const clientRun = {
                          ...hostRun,
                          runDeck: { chars: clientChars, effs: structuredClone(clientPayload.effs) },
                        };
                        sendNetworkMessage(c, { type: 'SYNC_RUN_STATE', run: clientRun }, username);
                    }
                }
            });

            hostSquadReadiesRef.current = {}; // WICHTIG: Dictionary für den nächsten Run leeren!
            setClientSquadReadies([]); // Reset für nächsten Run
            setMySquadReady(false);
            
            broadcast({ type: 'NAV_TO', view: 'roguelikemap' });
            setCurrentView('roguelikemap');
            return;
        }
    }

    // ── STRIKTER SINGLEPLAYER FALL ──
    localStorage.removeItem('aoc_run_setup_draft');
    // DEEP CLONE: Isoliert die Run-Karten strikt vom globalen Inventar!
    let compiledChars = [{ ...avatarCard }, ...JSON.parse(JSON.stringify(selectedChars))];
    
    const newRun = createRoguelikeRun({
      chars: compiledChars,
      effs: selectedEffs,
      maxHP: getRunMaxHP({ failsafeUnlocked: rogueProgress.level >= 2 }),
      isCoop: false,
      seed: pendingRunConfig?.seed,
      mode: pendingRunConfig?.mode || 'standard',
      dailyId: pendingRunConfig?.dailyId || null,
      ascension: pendingRunConfig?.ascension || 0,
    });
    
    // FIX: Explizit auf den Solo-Context umschalten, falls wir aus einer Co-Op Session kommen
    setRunContext('solo');
    setIsCoopMode(false); // FIX: Zwingend den globalen Co-Op Modus beenden, damit Singleplayer nicht blockiert!
    setLobbyMode('select');
    setRoguelikeRun(newRun);
    setPendingRunConfig(null);
    setCurrentView('roguelikemap');
  };

  const startRoguelikeEvent = (nodeObj) => {
    // Falls es ein Safehouse ist
    if (nodeObj.type === 'safehouse') {
      playSound('upgrade');
      setRoguelikeRun(prev => {
        if (!prev) return prev;
        const healAmount = Math.floor(prev.maxHP * 0.20);
        const healedRun = { ...prev, currentHP: Math.min(prev.maxHP, prev.currentHP + healAmount) };
        const { run: nextRun, sectorAdvanced } = advanceRoguelikeRun(healedRun);
        if (sectorAdvanced) playSound('upgrade');
        
        // Cloud Sync direkt triggern, da wir den Event-Screen überspringen!
        saveToCloud({ active_run: { ...allRuns, [runContextRef.current]: nextRun } });
        return nextRun;
      });
      return;
    }

    if (!isCoopMode) setRoguelikeRun(prev => prev ? { ...prev, pendingEvent: nodeObj, pendingEncounter: null } : prev);
    setRoguelikeEventData(nodeObj);
    setCurrentView('roguelikeevent');
    if (conn && isCoopMode) {
      broadcast({ type: 'START_RL_EVENT', nodeObj });
    }
  };

  const startRoguelikeRun = () => {
    if (roguelikeRun) { setCurrentView('roguelikemap'); return; } 
    beginSoloSetup();
  };

  // FIX: Nimmt jetzt das nodeObj von der RoguelikeMap entgegen!
  const startRoguelikeMatch = (nodeObj) => {
    if (!roguelikeRun || !nodeObj) return;

    // Solo-Kämpfe werden bei einer Unterbrechung am Knotenanfang wiederholt.
    if (!isCoopMode) setRoguelikeRun(prev => prev ? { ...prev, pendingEncounter: nodeObj } : prev);

    // NEU: Encrypted Nodes können zu ca. 35% ein Free-Reward sein (deterministisch via Seed)
    const isFreeEncrypted = nodeObj.type === 'encrypted' && (Math.sin(roguelikeRun.seed * 1234 + roguelikeRun.node * 5678) > 0.3);

    if (isFreeEncrypted) {
        playSound('upgrade');
        const fakeMatchData = { node: nodeObj, difficulty: 4, initialAHP: 500 };
        setRoguelikeMatchData(fakeMatchData);
        
        // Co-Op Sync: Alle Clients mitteilen, dass sie ebenfalls den Reward-Screen aufrufen sollen
        if (isCoopMode && lobbyMode === 'host') {
            broadcast({ type: 'TRIGGER_FREE_ENCRYPTED', nodeObj });
        }

        setTimeout(() => {
            handleRoguelikeEndGame({
                isWin: true,
                sarcasmNews: { text: "UNBEKANNTE SIGNATUR ENTSCHLÜSSELT... ES IST EIN VERLASSENER CACHE!" },
                remainingHP: roguelikeRun.currentHP,
                matchData: { dmgDealt: 0, dmgTaken: 0, highestCrit: 0 }
            });
        }, 100);
        return;
    }

    if (isCoopMode && lobbyMode === 'host') {
        const hostAIData = generateAIDeck(nodeObj, roguelikeRun.sector);
        setRoguelikeMatchData(hostAIData);
        setCurrentView('match');
        // 3-PLAYER FIX: Each client receives its own unique AI deck to prevent identical encounters
        hostConnsRef.current.forEach((c, index) => {
            if (c && c.open) {
                const clientAIData = generateAIDeck(nodeObj, roguelikeRun.sector, null, index + 1);
                sendNetworkMessage(c, { type: 'START_RL_MATCH', aiData: clientAIData }, username);
            }
        });
        return;
    }

    // Singleplayer Fall
    const myData = generateAIDeck(nodeObj, roguelikeRun.sector);
    setRoguelikeMatchData(myData);
    navigation.navigate({ area: 'match', screen: 'live', params: { mode: 'rogue' } }, { skipGuard: true });
  };

  // --- DIE REPARIERTE LOOT & DRAFT LOGIK ---
  const handleEndGame = ({ isWin, sarcasmNews, isAbort = false, matchData }) => {
    const isOnlineMatch = !!conn;
    const effectiveDifficulty = isOnlineMatch ? 4 : difficulty;
    const conf = DIFFICULTY_CONFIG[effectiveDifficulty];
    const reward = isWin ? conf.reward : (isAbort ? 0 : conf.loseReward);
    
    setStats(prev => ({ ...prev, wins: prev.wins + (isWin ? 1 : 0), losses: prev.losses + (isWin ? 0 : 1), bossDefeats: (prev.bossDefeats || 0) + (isWin && effectiveDifficulty === 4 ? 1 : 0) }));
    
    // NEU: Achievements und Leaderboard Stats synchronisieren
    setMetaStats(prev => ({
        ...prev,
        total_wins: (prev.total_wins || 0) + (isWin && !isAbort ? 1 : 0),
        total_losses: (prev.total_losses || 0) + (!isWin || isAbort ? 1 : 0),
        classic_wins: (prev.classic_wins || 0) + (isWin && !isAbort ? 1 : 0),
        total_damage_dealt: (prev.total_damage_dealt || 0) + (matchData?.dmgDealt || 0),
        classic_damage_dealt: (prev.classic_damage_dealt || 0) + (matchData?.dmgDealt || 0),
        total_damage_taken: (prev.total_damage_taken || 0) + (matchData?.dmgTaken || 0),
        highest_crit: Math.max(prev.highest_crit || 0, matchData?.highestCrit || 0),
        classic_highest_crit: Math.max(prev.classic_highest_crit || 0, matchData?.highestCrit || 0)
    }));

    if (!isAbort) {
        handleMissionProgress('play', 1);
        if (effectiveDifficulty >= 3) handleMissionProgress('play_hard', 1);
        if (isWin) {
            handleMissionProgress('win', 1);
            if (effectiveDifficulty >= 3) handleMissionProgress('win_hard', 1);
        }
    }

    setCredits(prev => prev + reward);
    setLastMatch({ isWin, news: sarcasmNews.text, reward });
    
    setLobbyClientReady(false); // NEU: Ready-State für die Lobby zurücksetzen
    
    setCurrentView('postmatch'); 
  };

  const handleRoguelikeEndGame = ({ isWin, sarcasmNews, remainingHP, isAbort = false, matchData }) => {
    const node = roguelikeRun?.node || 1;
    const currentSector = roguelikeRun?.sector || 1;
    const isBoss = node >= 7 || roguelikeMatchData?.node?.type === 'boss';
    const nodeType = roguelikeMatchData?.node?.type || (isBoss ? 'boss' : 'standard');
    const isFinalBoss = isBoss && currentSector === 5;
    const currentScore = currentSector * 10 + node;
    const diff = roguelikeMatchData?.difficulty || 1;
    let rogueXpGain = calculateRogueXp({ nodeType, sector: currentSector, won: isWin && !isAbort });
    if ((roguelikeRun?.ascension || 0) > 0) rogueXpGain = Math.floor(rogueXpGain * 1.5);

    // Basis-Missionen für Ghost Node Matches anrechnen
    if (!isAbort) {
        handleMissionProgress('play', 1);
        if (diff >= 3) handleMissionProgress('play_hard', 1);
        if (isWin) {
            handleMissionProgress('win', 1);
            if (diff >= 3) handleMissionProgress('win_hard', 1);
        }
    }

    // NEU: Achievements und Leaderboard Stats synchronisieren (Auch bei Niederlage!)
    setMetaStats(prev => {
        const wonNode = isWin && !isAbort;
        const nextStreak = wonNode ? (prev.current_run_streak || 0) + 1 : 0;
        return {
          ...prev,
          total_wins: (prev.total_wins || 0) + (wonNode ? 1 : 0),
          total_losses: (prev.total_losses || 0) + (!wonNode ? 1 : 0),
          gn_wins: (prev.gn_wins || 0) + (wonNode ? 1 : 0),
          total_damage_dealt: (prev.total_damage_dealt || 0) + (matchData?.dmgDealt || 0),
          gn_damage_dealt: (prev.gn_damage_dealt || 0) + (matchData?.dmgDealt || 0),
          total_damage_taken: (prev.total_damage_taken || 0) + (matchData?.dmgTaken || 0),
          highest_crit: Math.max(prev.highest_crit || 0, matchData?.highestCrit || 0),
          gn_highest_crit: Math.max(prev.gn_highest_crit || 0, matchData?.highestCrit || 0),
          nodes_cleared_total: (prev.nodes_cleared_total || 0) + (wonNode ? 1 : 0),
          bosses_defeated: (prev.bosses_defeated || 0) + (wonNode && isBoss ? 1 : 0),
          furthest_run_score: Math.max(prev.furthest_run_score || 0, currentScore),
          rogue_xp: (prev.rogue_xp || 0) + rogueXpGain,
          current_run_streak: nextStreak,
          best_run_streak: Math.max(prev.best_run_streak || 0, nextStreak),
          rogue_runs_failed: (prev.rogue_runs_failed || 0) + (!wonNode ? 1 : 0),
          rogue_runs_completed: (prev.rogue_runs_completed || 0) + (wonNode && isFinalBoss ? 1 : 0),
        };
    });

    if (!isWin || isAbort) {
      setRunFailure({ sector: currentSector, node, isAbort, xp: rogueXpGain });
      setRoguelikeMatchData(null);
      setRoguelikeRun(null);
      setLobbyClientReady(false); // NEU: Ready-State für die Lobby zurücksetzen
      setCurrentView('roguelikefailed');
      return;
    }

    const isElite = node === 3 || roguelikeMatchData?.node?.type === 'elite';
    
    // PHASE 3 MISSION PROGRESS TRACKING
    handleMissionProgress('gn_node', 1);
    if (isBoss) handleMissionProgress('gn_boss', 1);
    if (isElite) handleMissionProgress('gn_elite', 1);
    handleMissionProgress('gn_sector', currentSector);

    const isSector5Boss = isBoss && currentSector === 5; 
    const isEncrypted = roguelikeMatchData?.node?.type === 'encrypted';
    const sectorFac = getSectorFaction(currentSector, roguelikeRun.seed);

    // Balancing Phase 2: SP-Gewinn stark reduziert
    const spRoll = createSeededRandom(roguelikeRun.seed, currentSector, node, 'sp-reward')();
    const spGain = isBoss ? 2 : ((isElite || isEncrypted) ? 1 : (spRoll > 0.7 ? 1 : 0));
    let earnedCredits = Math.floor((isBoss ? 500 : ((isElite || isEncrypted) ? 200 : 75)) * (1 + currentSector * 0.15));
    
    // Sektor Mutation: Finance Elite gibt +50% Credits!
    if (sectorFac.id === 'FINANCE') earnedCredits = Math.floor(earnedCredits * 1.5);
    
    // GHOST MODULE: DATA SIPHON gibt +20% Bonus-Credits pro Modul
    const siphonCount = (roguelikeRun.augments || []).filter(a => a.type === 'data_siphon').length;
    if (siphonCount > 0) earnedCredits = Math.floor(earnedCredits * (1 + (0.2 * siphonCount)));
    if (rogueProgress.level >= 3) earnedCredits = Math.floor(earnedCredits * 1.1);
    if ((roguelikeRun.ascension || 0) > 0) earnedCredits = Math.floor(earnedCredits * 1.5);

    // Wir halten newNode und newSector hier auf dem aktuellen Stand des besiegten Nodes,
    // damit das Reward-UI die korrekte Nummer anzeigt. 
    // Das Hochzählen erfolgt erst in applyRoguelikeDraft oder onSkip.
    const safeHP = (remainingHP !== undefined && !isNaN(remainingHP)) ? remainingHP : roguelikeRun.currentHP;
    const flawless = (matchData?.dmgTaken || 0) === 0;
    const previousFlawlessStreak = roguelikeRun.stats?.flawlessStreak || 0;
    const flawlessStreak = flawless ? previousFlawlessStreak + 1 : 0;
    const scoreBase = isBoss ? 1000 : (isElite || isEncrypted) ? 450 : 200;
    const hpBonus = 0.5 + (Math.max(0, safeHP) / Math.max(1, roguelikeRun.maxHP));
    const scoreGain = Math.floor(scoreBase * currentSector * hpBonus * (1 + previousFlawlessStreak * 0.15) * ((roguelikeRun.ascension || 0) > 0 ? 1.5 : 1));

    // Sieg-Heilung: +10 % der maximalen HP
    const winHeal = getRogueWinHeal({ currentHP: safeHP, maxHP: roguelikeRun.maxHP });
    const healedHP = Math.max(0, safeHP) + winHeal;

    // Elite-Bonus: Eine zufällige Karte aus der Run-Hand steigt ein Level.
    let eliteUpgrade = null;
    const runDeckAfter = {
      ...roguelikeRun.runDeck,
      chars: [...(roguelikeRun.runDeck?.chars || [])],
      effs: [...(roguelikeRun.runDeck?.effs || [])],
    };
    if (roguelikeMatchData?.node?.type === 'elite') {
      const eliteUpgradeRandom = createSeededRandom(roguelikeRun.seed, currentSector, node, 'elite-upgrade');
      const handTargets = [
        ...runDeckAfter.chars.map((card, index) => ({ slot: 'chars', index, card })),
        ...runDeckAfter.effs.map((card, index) => ({ slot: 'effs', index, card })),
      ];
      const upgradeIdx = getEliteUpgradeIndex(handTargets.map(target => target.card), eliteUpgradeRandom);
      if (upgradeIdx > -1) {
        const target = handTargets[upgradeIdx];
        const { card } = target;
        const level = (card.level || 1) + 1;
        runDeckAfter[target.slot][target.index] = { ...card, level };
        eliteUpgrade = { name: card.name, level, slot: target.slot, index: target.index };
      }
    }

    const updatedRun = { 
      ...roguelikeRun, 
      pendingEncounter: null,
      pendingEvent: null,
      runDeck: runDeckAfter,
      currentHP: healedHP,
      augments: [...(roguelikeRun.augments || [])],
      stats: {
        ...(roguelikeRun.stats || {}),
        nodesCleared: (roguelikeRun.stats?.nodesCleared || 0) + 1,
        elitesCleared: (roguelikeRun.stats?.elitesCleared || 0) + (isElite ? 1 : 0),
        bossesCleared: (roguelikeRun.stats?.bossesCleared || 0) + (isBoss ? 1 : 0),
        damageTaken: (roguelikeRun.stats?.damageTaken || 0) + (matchData?.dmgTaken || 0),
        creditsEarned: (roguelikeRun.stats?.creditsEarned || 0) + earnedCredits,
        flawlessStreak,
        bestFlawlessStreak: Math.max(roguelikeRun.stats?.bestFlawlessStreak || 0, flawlessStreak),
        score: (roguelikeRun.stats?.score || 0) + scoreGain,
      },
    };

    // GHOST MODULE: Drop Logik
    let droppedModule = null;
    if (isEncrypted) {
       const module = pickForRun(GHOST_MODULES, roguelikeRun, 'module-drop');
       droppedModule = { ...module, id: `${module.id}_${roguelikeRun.seed}_${currentSector}_${node}` };
       updatedRun.augments.push(droppedModule);
       // HINWEIS: Wir speichern droppedModule in RewardData, um es gleich im UI anzuzeigen!
    }

    const updatedAvatar = { ...avatarCard, sp: (avatarCard.sp || 0) + spGain };

    // 1. DRAFT GENERIEREN (20% Chance pro Slot auf eine Karte aus dem aktiven Run-Deck beider Spieler)
    const allPool = [...cardsData.characters, ...(cardsData.effects || [])];
    const draftPool = [];
    
    // Sammle alle Karten aus dem eigenen Deck und (im Co-Op) aus dem Deck des Partners
    let activeRunCards = [
      ...(roguelikeRun.runDeck.chars || []),
      ...(roguelikeRun.runDeck.effs || [])
    ];
    
    if (isCoopMode && remoteDeck) {
      activeRunCards = [
        ...activeRunCards,
        ...(remoteDeck.chars || []),
        ...(remoteDeck.effs || [])
      ];
    }
    
    // Avatar herausfiltern und Duplikate (gleiche Karten bei beiden Spielern) zusammenfassen
    activeRunCards = activeRunCards.filter(c => c.id !== 'avatar' && c.name !== avatarCard?.name && c.sp === undefined);
    activeRunCards = Array.from(new Map(activeRunCards.map(c => [c.name, c])).values());

    for (let i = 0; i < 3; i++) {
      let pickedCard;
      
      // 30 % Chance auf Upgrade-Karte UND es gibt wählbare Karten im Run-Deck
      const draftRandom = createSeededRandom(roguelikeRun.seed, currentSector, node, 'draft', i);
      if (draftRandom() < ROGUE_DRAFT_UPGRADE_CHANCE && activeRunCards.length > 0) {
        const availableActive = activeRunCards.filter(runC => !draftPool.some(d => d.name === runC.name));
        const poolToUse = availableActive.length > 0 ? availableActive : activeRunCards;
        pickedCard = poolToUse[Math.floor(draftRandom() * poolToUse.length)];
      } else {
        // ENCRYPTED REWARD: Garantiert ein Apex oder Legacy Asset!
        let poolToUse = allPool;
        if (isEncrypted && i === 0) {
            poolToUse = allPool.filter(c => c.type === 'apex' || c.type === 'legacy');
        } else {
            const availableAll = allPool.filter(c => !draftPool.some(d => d.name === c.name));
            poolToUse = availableAll.length > 0 ? availableAll : allPool;
        }
        pickedCard = poolToUse[Math.floor(draftRandom() * poolToUse.length)];
      }

      // Basis-Karte aus dem allPool laden, damit wir keine manipulierten Level/Stats übernehmen
      const baseCard = allPool.find(c => c.name === pickedCard.name) || pickedCard;
      draftPool.push({ ...baseCard, level: 1 });
    }

    // 2. LOOT FÜR DEN SCHWARZMARKT SAMMELN (Mit exakten Market-Odds!)
    let lootedCards = [];
    if (isElite || isBoss) {
      const count = isBoss ? 5 : 3;
      const lootRandom = createSeededRandom(roguelikeRun.seed, currentSector, node, 'loot-cache');
      for(let i=0; i < count; i++) {
        const roll = lootRandom();
        let cType = 'std';
        
        // NEU: Omniverse Cache Spezial-Quoten für Sektor 5 Boss
        if (isSector5Boss) {
          if (roll < 0.15) cType = 'anomaly';      // 15% Anomaly
          else if (roll < 0.50) cType = 'apex';     // 35% Apex
          else cType = 'legacy';                   // 50% Legacy
        } else if (isBoss) {
          if (roll < 0.004) cType = 'anomaly';
          else if (roll < 0.044) cType = 'apex';
          else if (roll < 0.144) cType = 'legacy';
          else if (roll < 0.394) cType = 'effect';
          else cType = 'std';
        } else {
          if (roll < 0.001) cType = 'anomaly';
          else if (roll < 0.006) cType = 'apex';
          else if (roll < 0.046) cType = 'legacy';
          else if (roll < 0.296) cType = 'effect';
          else cType = 'std';
        }

        let pool = allPool.filter(c => cType === 'effect' ? (c.type === 'effect' || c.buff !== undefined) : c.type === cType);
        if (pool.length === 0) pool = allPool.filter(c => c.type === 'std');
        const picked = pool[Math.floor(lootRandom() * pool.length)];

        lootedCards.push({
          ...picked, 
          level: 1, 
          isNew: !inventory.some(inv => inv.name === picked.name)
        });
      }
    }

    if (lootedCards.length > 0) {
      setRewardPacks(prev => [...prev, {
        id: `reward-${roguelikeRun.seed}-${currentSector}-${node}`,
        name: isSector5Boss ? 'OMNIVERSE CACHE' : (isBoss ? 'SEKTOR-KERN CACHE' : 'GHOST DATA'),
        cards: lootedCards,
        color: isSector5Boss ? 'var(--ep)' : (isBoss ? 'var(--lose)' : '#bc13fe')
      }]);
    }

    // 3. STATES AKTUALISIEREN
    setCredits(prev => prev + earnedCredits);
    setAvatarCard(updatedAvatar);
    setRoguelikeMatchData(null);

    let augmentOptions = null;
    if (isEncrypted) {
      // Encrypted-Loot: Wähle 1 aus 3 GHOST MODULES
      augmentOptions = shuffleForRun(GHOST_MODULES, roguelikeRun, 'augment-options')
        .slice(0, 3)
        .map(module => ({ ...module, id: `${module.id}_${roguelikeRun.seed}_${currentSector}_${node}` }));
    }

    // 4. ZUM DRAFT-SCREEN LEITEN (Inkl. Transcendence Flag)
    const nextReward = {
      draft: draftPool,
      hpUpdate: { next: healedHP, max: roguelikeRun.maxHP, winHeal },
      loot: { sp: spGain || 0, credits: earnedCredits, xp: rogueXpGain, score: scoreGain, flawless, eliteUpgrade },
      isTranscendenceTrigger: isSector5Boss,
      augments: augmentOptions,
      droppedModule: droppedModule // Übergeben wir für den UI-Ausbau im nächsten Schritt
    };
    if (!isCoopMode) updatedRun.pendingReward = nextReward;
    setRoguelikeRun(updatedRun);
    setRewardData(nextReward);
    setCurrentView('roguelikereward');
    
    // KEIN manuelles saveToCloud hier! 
    // Der useEffect bei Zeile 427 kümmert sich automatisch um den Sync, 
    // sobald die States (credits, avatarCard, allRuns) aktualisiert wurden.
    // Das verhindert, dass wir versehentlich alte Decks aus der Closure speichern.
  };

  const applyRoguelikeDraft = (newCard, replaceIndex, replaceIn, isUpgrade = false, sendToBank = false, chosenAugment = null) => {
    if (!roguelikeRun) return;
    
    setRoguelikeRun(prev => {
      if (!prev) return prev;
      const deck = { chars: [...prev.runDeck.chars], effs: [...prev.runDeck.effs] };
      let bank = prev.bank ? [...prev.bank] : [];
      let augments = prev.augments ? [...prev.augments] : [];

      if (chosenAugment) {
        augments.push(chosenAugment);
      }

      if (newCard) {
        if (sendToBank) {
          bank.push({ ...newCard, level: 1 });
        } else if (isUpgrade) {
          if (newCard.type === 'effect' || newCard.buff !== undefined) {
            const idx = deck.effs.findIndex(c => c.name === newCard.name);
            if (idx > -1) deck.effs[idx] = { ...deck.effs[idx], level: (deck.effs[idx].level || 1) + 1 };
          } else {
            const idx = deck.chars.findIndex(c => c.name === newCard.name);
            if (idx > -1) deck.chars[idx] = { ...deck.chars[idx], level: (deck.chars[idx].level || 1) + 1 };
          }
        } else {
          // FIX: Wenn ein Slot zum Ersetzen gewählt wurde (Upgrade/Swap), geht sie ins Team oder den Vault.
          if (replaceIn === 'chars' || replaceIn === 'effs' || replaceIn === 'bank') {
            if (replaceIn === 'chars') deck.chars.splice(replaceIndex, 1);
            else if (replaceIn === 'effs') deck.effs.splice(replaceIndex, 1);
            else if (replaceIn === 'bank') bank.splice(replaceIndex, 1);

            if (replaceIn === 'bank') bank.push({ ...newCard, level: 1 });
            else if (newCard.type === 'effect' || newCard.buff !== undefined) deck.effs.push({ ...newCard, level: 1 });
            else deck.chars.push({ ...newCard, level: 1 });
          } else {
            bank.push({ ...newCard, level: 1 });
          }
        }
      }

      const updatedRun = { ...prev, runDeck: deck, bank, augments };
      
      saveToCloud({ 
        active_run: { ...allRuns, [runContextRef.current]: updatedRun },
        avatar_card: avatarCard 
      });

      return updatedRun;
    });
  };


  const handleMidMatchTrade = (receivedCard, givenCard, bonusCard) => {
      setRoguelikeRun(prev => {
          if (!prev) return prev;
          // Tiefe Kopie des Decks, um Mutationen zu vermeiden
          const deck = { 
            chars: prev.runDeck.chars ? [...prev.runDeck.chars] : [], 
            effs: prev.runDeck.effs ? [...prev.runDeck.effs] : [] 
          };
          const isEff = receivedCard.type === 'effect' || receivedCard.buff !== undefined;
          const givenIsEff = (givenCard.type === 'effect' || givenCard.buff !== undefined);

          // 1. Gegebene Karte aus dem permanenten RunDeck entfernen
          if (givenIsEff) {
              const idx = deck.effs.findIndex(c => c.name === givenCard.name);
              if (idx > -1) deck.effs.splice(idx, 1);
          } else {
              const idx = deck.chars.findIndex(c => c.name === givenCard.name);
              if (idx > -1) deck.chars.splice(idx, 1);
          }

          // 2. Erhaltene Karte einfügen (mit korrektem Level)
          if (isEff) {
              const existingIdx = deck.effs.findIndex(c => c.name === receivedCard.name);
              if (existingIdx > -1) deck.effs[existingIdx] = { ...deck.effs[existingIdx], level: receivedCard.level };
              else deck.effs.push({ ...receivedCard, level: receivedCard.level || 1 });
          } else {
              const existingIdx = deck.chars.findIndex(c => c.name === receivedCard.name);
              if (existingIdx > -1) deck.chars[existingIdx] = { ...deck.chars[existingIdx], level: receivedCard.level };
              else deck.chars.push({ ...receivedCard, level: receivedCard.level || 1 });
          }

          // 3. Bonus-Karte (System Compensator) permanent ins Run-Deck aufnehmen!
          if (bonusCard) {
              if (bonusCard.type === 'effect' || bonusCard.buff !== undefined) deck.effs.push(bonusCard);
              else deck.chars.push(bonusCard);
          }

          return { ...prev, runDeck: deck };
      });
  };

  
  // NEU: Absolut State-sicherer Broadcast über Refs (Verhindert Stale-Closures)
  const broadcast = (data) => {
    if (lobbyModeRef.current === 'host') {
      hostConnsRef.current.forEach(c => sendNetworkMessage(c, data, username));
    } else if (connRef.current && connRef.current.open) {
      sendNetworkMessage(connRef.current, data, username);
    }
  };

  const disconnectPeer = () => {
    if (conn) conn.close();
    hostConnsRef.current.forEach(c => c.close()); // NEU: Alle Clients kicken
    if (peer) peer.destroy();
    setPeer(null);
    setConn(null);
    setHostConnections([]); // NEU: Host Array leeren
    setMyPeerId('');
    setRemotePeerId('');
    setLobbyMode('select');
    setIsCoopMode(false);      // FIX: Beendet den Co-Op Modus auch lokal restlos!
    setSquadSize(2);           // Reset Squad Size
    setMyOnlineDeck(null);
    setMyOnlineDeck(null);
    setRemoteDeck(null);
    setCoopAIDecks(null);
    setLobbyClientReadies(0);
    setClientSquadReadies([]);
    setClientSquadReady(null); 
    setMySquadReady(false);    
    setPendingOutgoingInvite(null); 
    setSentLobbyInvites(new Set()); 
    setLobbyMembers([]); // SQUAD-SIGNATUR: Array leeren
    setRunContext('solo'); // SQUAD-SIGNATUR: Zurück auf Solo-Slot     
  };

  const navTo = (view) => {
    playSound('click');
    // GHOST LINK PROTOCOL: Die Verbindung bleibt im Hintergrund aktiv, 
    // auch wenn wir zwischen Menüs navigieren.
    setCurrentView(view);
  };

  const prepareMyDeck = (fair = fairDuelMode) => {
    const readyDeck = fair
      ? {
          chars: shuffle(cardsData.characters.map(card => ({ ...card, level: 1 }))),
          effs: shuffle(cardsData.effects.map(card => ({ ...card, level: 1 }))),
        }
      : { chars: shuffle(activeDeck.chars.map(card => rehydrateCard(card))), effs: shuffle(activeDeck.effs.map(card => rehydrateCard(card))) };
    setMyOnlineDeck(readyDeck);
    return readyDeck;
  };

  const startHosting = (mode = 'pvp', inviteTargetId = null, targetSquadSize = 2, fair = fairDuelMode) => {
    if (conn) return; // Verbindungsschutz
    if (activeDeck.chars.length !== 12 || activeDeck.effs.length !== 3) {
      alert("Dein aktives Deck ist unvollständig! (12 Chars, 3 Effekte benötigt)");
      return;
    }
    playSound('click');
    setIsCoopMode(mode === 'coop');
    setSquadSize(mode === 'coop' || mode === 'lobby' ? targetSquadSize : 2);
    setLobbyMode('host');
    setLobbyMembers([session?.user?.user_metadata?.username || 'HOST']); // HOST IDENTITÄT: Startwert setzen
    const myDeck = prepareMyDeck(mode === 'pvp' ? fair : false);

    let hostAI, clientAI;
    let targetContext = 'solo';
    
    if (mode === 'coop') {
        hostAI = getAIDeck();
        clientAI = getAIDeck();
        setCoopAIDecks({ myAI: hostAI, partnerAI: clientAI });
        // FIX: Context sofort für den Host setzen
        if (inviteTargetId) {
            targetContext = 'coop_' + inviteTargetId;
            setRunContext(targetContext);
        }
    }
    
    // FIX: Laufenden Run im gewählten Context abfragen, BEVOR die Connection aufbaut
    const activeSavedRun = allRuns[targetContext];

    const newPeer = new Peer();
    newPeer.on('open', async (id) => {
        setMyPeerId(id);

        // PASSIVE HOSTING MODE: Invite via GhostNetwork → Peer ist offen, aber Host bleibt im Menü
        if (inviteTargetId && session?.user) {
            setPendingOutgoingInvite({ mode, targetId: inviteTargetId });
            try {
                await supabase.from('game_invites').insert({
                    sender_id: session.user.id,
                    receiver_id: inviteTargetId,
                    sender_name: session.user.user_metadata?.username || 'AGENT',
                    mode: mode,
                    peer_id: id
                });
            } catch(e) { console.error("Invite send error:", e); }
            // KEIN setCurrentView hier — Host bleibt frei navigierbar
            return;
        }

        // Normales Hosting ohne Invite → direkt zur Lobby
        setCurrentView('multiplayer');
    });

    newPeer.on('connection', (connection) => {
      // PARTNER IST BEIGETRETEN
      setPendingOutgoingInvite(null);
      playSound('upgrade');

      // Neue Verbindung zum Array hinzufügen
      setHostConnections(prev => [...prev, connection]);
      
      // Damit altes Code-Verhalten (1v1) nicht sofort crasht, setzen wir conn auf den ersten Client
      setConn(prev => prev || connection);

      connection.on('open', () => {
         // HOST IDENTITÄT: Sende Namen mit, um die Run-Signatur zu berechnen
         const myName = session?.user?.user_metadata?.username || 'HOST';
         sendNetworkMessage(connection, { type: 'DECK_SYNC', chars: myDeck.chars, effs: myDeck.effs, username: myName }, myName);
         sendNetworkMessage(connection, { type: 'LOBBY_INFO', squadSize: targetSquadSize, fairDuel: mode === 'pvp' && fair }, myName);
         
         // Prüfen, ob unser Squad jetzt voll ist
         const currentClients = hostConnsRef.current.length + 1; // +1 weil State noch asynchron aufholt
         const expectedClients = mode === 'coop' ? targetSquadSize - 1 : 1;
         
         if (currentClients === expectedClients) {
             setIncomingTransmission({ sender: 'SYSTEM', text: `SQUAD KOMPLETT (${targetSquadSize}/${targetSquadSize}). LOBBY BEREIT.` });
         } else {
             setIncomingTransmission({ sender: 'SYSTEM', text: `AGENT VERBUNDEN (${currentClients + 1}/${targetSquadSize}). WARTE...` });
         }
      });
      connection.on('data', (data) => {
        data = validateNetworkMessage(data);
        if (!data || !isClientMessageAllowed(data)) return;
        if (data.type === 'LOBBY_START') {
            setIsCoopMode(data.mode.startsWith('coop'));
            if (data.mode === 'coop') {
                setRoguelikeRun(null);
                beginCoopSetup();
            } else if (data.mode === 'coop_resume') {
                setCurrentView('roguelikemap');
            } else {
                setCurrentView('match');
            }
       } else if (data.type === 'DECK_SYNC') {
          setRemoteDeck({ chars: data.chars, effs: data.effs });
      } else if (data.type === 'LOBBY_MODE_UPDATE') {
          setLobbySelectedMode(data.mode);
          hostLobbyReadiesRef.current = {}; // WICHTIG: Dictionary leeren!
          setLobbyClientReadies(0); 
      } else if (data.type === 'LOBBY_READY') {
          // BULLETPROOF: Status pro Spieler im Dictionary speichern
          hostLobbyReadiesRef.current[connection.peer] = data.ready;
          // Alle validen (true) Einträge zählen
          const readyCount = Object.values(hostLobbyReadiesRef.current).filter(Boolean).length;
          setLobbyClientReadies(readyCount);
          // An alle Clients live weiterleiten
          hostConnsRef.current.forEach(c => { 
              sendNetworkMessage(c, { type: 'LOBBY_READY_COUNT', count: readyCount }, username);
          });
      } else if (data.type === 'START_RL_MATCH') {
            setRoguelikeMatchData(data.aiData);
            setCurrentView('match');
        } else if (data.type === 'START_RL_EVENT') {
            setRoguelikeEventData(data.nodeObj);
            setCurrentView('roguelikeevent');
        } else if (data.type === 'SYNC_RUN_STATE') {
            setRoguelikeRun(data.run);
        } else if (data.type === 'SYNC_RUN_PARAMS') {
            setRoguelikeRun(prev => prev ? { ...prev, currentHP: data.hp, sector: data.sector, node: data.node, seed: data.seed } : prev);
        } else if (data.type === 'NAV_TO') {
            setCurrentView(data.view);
        } else if (data.type === 'CLIENT_SQUAD_READY') {
            // BULLETPROOF HOST: Deck fest an die Peer-ID knüpfen!
            hostSquadReadiesRef.current[connection.peer] = data.payload;
            const validPayloads = Object.values(hostSquadReadiesRef.current).filter(Boolean);
            setClientSquadReadies(validPayloads);
        // ── SQUAD MAP ROUTING (FIX: Alle Map-Nachrichten aller Clients zentralisieren) ──
        } else if (['MAP_VOTE', 'MAP_VOTE_SYNC', 'MAP_VOTE_RESOLVE', 'NODE_READY', 'SAFEHOUSE_FUNDING', 'PATH_SYNC', 'ACTION', 'ACTION_CANCEL', 'CLASH_ACK', 'CLASH_CONFIRM', 'EP_SPENT', 'EP_GAIN', 'HP_LOST', 'COOP_CLASH_DAMAGE', 'COOP_AI_DAMAGE', 'TEAM_WIN', 'TRADE_OFFER', 'TRADE_CANCEL', 'TRADE_ACCEPT', 'DESYNC_FIX', 'COOP_MASTER_SNAPSHOT', 'PVP_MASTER_SNAPSHOT', 'HAND_SYNC', 'BARRIER_READY', 'BARRIER_UNLOCK'].includes(data.type)) {
            // 1. An alle ANDEREN Clients weiterleiten (Sender ausschließen)
            hostConnsRef.current.forEach(c => {
                if (c?.open && c.peer !== connection.peer) sendNetworkMessage(c, { ...data, _peerId: data._peerId || connection.peer }, username);
            });
            // 2. In den zentralen Inbox pushen, damit die Komponenten des Hosts es verarbeiten
            setSquadMsg({ ...data, _ts: Date.now(), _peerId: data._peerId || connection.peer });
        } else if (data.type === 'CHAT_MESSAGE') {
            handleIncomingChat(data.payload);
        } else if (data.type === 'TRIGGER_FREE_ENCRYPTED') {
            playSound('upgrade');
            setRoguelikeMatchData({ node: data.nodeObj, difficulty: 4, initialAHP: 500 });
            setTimeout(() => {
                handleRoguelikeEndGame({
                    isWin: true,
                    sarcasmNews: { text: "UNBEKANNTE SIGNATUR ENTSCHLÜSSELT... ES IST EIN VERLASSENER CACHE!" },
                    remainingHP: roguelikeRun.currentHP,
                    matchData: { dmgDealt: 0, dmgTaken: 0, highestCrit: 0 }
                });
            }, 100);
        }
      });
      connection.on('close', () => { 
        // FIX: Dynamische Squad-Reduktion statt hartem Abbruch
        if (lobbyMode === 'host') {
          setHostConnections(prev => {
            const next = prev.filter(c => c.peer !== connection.peer);
            const newSize = next.length + 1; // +1 für den Host selbst
            setSquadSize(newSize);
            
            // Informiere die verbleibenden Spieler über die neue Squad-Größe
            next.forEach(c => {
              sendNetworkMessage(c, { type: 'SQUAD_SIZE_UPDATE', size: newSize, departedPeer: connection.peer }, username);
            });
            
            setIncomingTransmission({ sender: 'SYSTEM', text: `VERBINDUNG VERLOREN. SQUAD-GRÖSSE REDUZIERT AUF ${newSize}.` });
            return next;
          });
        } else if (currentView !== 'postmatch') {
          disconnectPeer(); 
          setCurrentView('menu');
          setConfirmDialog({ message: "VERBINDUNG ZUM HOST UNTERBROCHEN.", onConfirm: () => {} });
        }
      });
    });
    setPeer(newPeer);
  };

  const startJoining = () => {
    if (conn) {
      setConfirmDialog({ message: "BITTE TRENNER DEN AKTUELLEN LINK, BEVOR DU EINEM NEUEN BEITRITTST.", onConfirm: () => {} });
      return;
    }
    if (activeDeck.chars.length !== 12 || activeDeck.effs.length !== 3) {
      alert("Dein aktives Deck ist unvollständig! (12 Chars, 3 Effekte benötigt)");
      return;
    }
    playSound('click');
    setLobbyMode('join');
    prepareMyDeck();
    setPeer(new Peer());
  };

  const connectToHost = () => {
    playSound('click');
    if (!peer || !remotePeerId.trim()) return alert("Bitte eine ID eingeben!");
    const connection = peer.connect(remotePeerId.trim());
    
    connection.on('open', () => {
    setConn(connection);
    // CLIENT IDENTITÄT: Sende Namen mit, um die Run-Signatur zu berechnen
    const myName = session?.user?.user_metadata?.username || 'GUEST';
    sendNetworkMessage(connection, { type: 'DECK_SYNC', chars: myOnlineDeck.chars, effs: myOnlineDeck.effs, username: myName }, myName);
    setCurrentView('multiplayer');
    setIncomingTransmission({ sender: 'SYSTEM', text: 'VERBINDUNG HERGESTELLT. LOBBY BEREIT.' });
  });
    connection.on('data', (data) => {
      data = validateNetworkMessage(data);
      if (!data) return;
      if (data.type === 'LOBBY_INFO') {
          setSquadSize(data.squadSize);
          if (typeof data.fairDuel === 'boolean') setFairDuelMode(data.fairDuel);
      } else if (data.type === 'SQUAD_SIZE_UPDATE') {
          // FIX: Client passt sich an, wenn jemand den Run verlässt
          setSquadSize(data.size);
          setIncomingTransmission({ sender: 'SYSTEM', text: `AGENT DISCONNECTED. SQUAD JETZT: ${data.size} MITGLIEDER.` });
      } else if (data.type === 'LOBBY_READY_COUNT') {
          setLobbyClientReadies(data.count);
      } else if (data.type === 'LOBBY_START') {
          setIsCoopMode(data.mode.startsWith('coop'));
          if (data.mode === 'coop') {
              setRoguelikeRun(null);
              beginCoopSetup();
          } else if (data.mode === 'coop_resume') {
              setCurrentView('roguelikemap');
          } else {
              setCurrentView('match');
          }
      } else if (data.type === 'COOP_INIT') {
          setIsCoopMode(true);
          setRemoteDeck(data.hostDeck);
          setCoopAIDecks({ myAI: data.clientAI });
          setDifficulty(data.difficulty);
      } else if (data.type === 'PVP_INIT') {
          setIsCoopMode(false);
          setFairDuelMode(data.fairDuel !== false);
          setRemoteDeck({ chars: data.chars, effs: data.effs });
      } else if (data.type === 'DECK_SYNC') {
          setRemoteDeck({ chars: data.chars, effs: data.effs });
      } else if (data.type === 'START_RL_MATCH') {
          setRoguelikeMatchData(data.aiData);
          setCurrentView('match');
      } else if (data.type === 'START_RL_EVENT') {
          setRoguelikeEventData(data.nodeObj);
          setCurrentView('roguelikeevent');
      } else if (data.type === 'SYNC_RUN_STATE') {
          setRoguelikeRun(data.run);
      } else if (data.type === 'SYNC_RUN_PARAMS') {
            // FIX: Nur Map-Werte updaten, das Deck in Ruhe lassen!
            setRoguelikeRun(prev => prev ? { ...prev, currentHP: data.hp, sector: data.sector, node: data.node, seed: data.seed } : prev);
        } else if (data.type === 'NAV_TO') {
            setCurrentView(data.view);
        } else if (data.type === 'CLIENT_SQUAD_READY') {
            // Client ignoriert dieses Signal, da er nicht den Host spielt!
        // ── CLIENT ROUTING (FIX: Nachrichten vom Host in den Inbox pushen) ──
        } else if (['MAP_VOTE', 'MAP_VOTE_SYNC', 'MAP_VOTE_RESOLVE', 'NODE_READY', 'SAFEHOUSE_FUNDING', 'PATH_SYNC', 'ACTION', 'ACTION_CANCEL', 'CLASH_ACK', 'CLASH_CONFIRM', 'EP_SPENT', 'EP_GAIN', 'HP_LOST', 'COOP_CLASH_DAMAGE', 'COOP_AI_DAMAGE', 'TEAM_WIN', 'TRADE_OFFER', 'TRADE_CANCEL', 'TRADE_ACCEPT', 'DESYNC_FIX', 'COOP_MASTER_SNAPSHOT', 'PVP_MASTER_SNAPSHOT', 'HAND_SYNC', 'BARRIER_READY', 'BARRIER_UNLOCK'].includes(data.type)) {
            setSquadMsg({ ...data, _ts: Date.now(), _peerId: data._peerId });
        } else if (data.type === 'LIGHTHOUSE_BEACON') {
            // FIX: Lighthouse-Alignment - Zwingt das Client-UI auf den Stand des Hosts, falls Desyncs existieren
            setRoguelikeRun(prev => {
                if (!prev && data.runState.fullRun) return data.runState.fullRun; // Absoluter Notfall-Fix für "INITIALISIERE THE GRID"
                if (!prev) return prev;
                // Liegt der Client zurück? Zwinge die Parameter des Hosts auf
                if (prev.node !== data.runState.node || prev.sector !== data.runState.sector || prev.currentHP !== data.runState.hp) {
                    return { ...prev, currentHP: data.runState.hp, sector: data.runState.sector, node: data.runState.node, seed: data.runState.seed };
                }
                return prev;
            });

            if (data.runState.pathHistory && data.runState.seed) {
                localStorage.setItem('aoc_path_' + data.runState.seed, JSON.stringify(data.runState.pathHistory));
                setSquadMsg({ type: 'PATH_SYNC', path: data.runState.pathHistory, _ts: Date.now() });
            }
            
            // Force View-Sync: Holt hängende Clients aus der Lobby / toten Modals auf die Karte
            setCurrentView(prevView => {
                if (data.view === 'roguelikemap' && ['roguelikereward', 'roguelikeevent', 'multiplayer', 'roguelikesquad'].includes(prevView)) {
                    return 'roguelikemap';
                }
                return prevView;
            });
        } else if (data.type === 'CHAT_MESSAGE') {
            handleIncomingChat(data.payload);
        } else if (data.type === 'TRIGGER_FREE_ENCRYPTED') {
          playSound('upgrade');
          setRoguelikeMatchData({ node: data.nodeObj, difficulty: 4, initialAHP: 500 });
          setTimeout(() => {
              handleRoguelikeEndGame({
                  isWin: true,
                  sarcasmNews: { text: "UNBEKANNTE SIGNATUR ENTSCHLÜSSELT... ES IST EIN VERLASSENER CACHE!" },
                  remainingHP: roguelikeRun.currentHP,
                  matchData: { dmgDealt: 0, dmgTaken: 0, highestCrit: 0 }
              });
          }, 100);
      }
    });
    connection.on('close', () => { 
        if (currentView !== 'postmatch') { 
          disconnectPeer(); 
          setCurrentView('menu');
          setConfirmDialog({ message: "HOST HAT DIE VERBINDUNG GESCHLOSSEN.", onConfirm: () => {} });
        }
    });
  };

  const handleCreditGain = (x, y, amount) => {
    playSound('win');
    setCredits(c => c + amount);
    const id = Date.now() + Math.random();
    setFloats(prev => [...prev, { id, x, y, text: `+${amount} CR` }]);
    setTimeout(() => setFloats(prev => prev.filter(f => f.id !== id)), 1500); 
  };

  const handleStatUpdate = (key, amount = 1) => {
    setStats(prev => ({ ...prev, [key]: (prev[key] || 0) + amount }));
  };

  const hasNewCards = inventory.some(c => c.isNew);
  const hasClaimableMissions = missions.some(m => !m.claimed && m.progress >= m.target);
  const hasUpgrades = (() => {
    const groupedLevels = {};
    inventory.forEach(c => {
      // Wir zählen ab jetzt exakt, wie viele Kopien pro Level existieren (wie im Inventar)
      const lvl = c.level || 1;
      if (!groupedLevels[c.name]) groupedLevels[c.name] = {};
      groupedLevels[c.name][lvl] = (groupedLevels[c.name][lvl] || 0) + 1;
    });
    // Punkt leuchtet nur, wenn wir wirklich 3x Level 1 ODER 3x Level 2 haben
    return Object.values(groupedLevels).some(levels => (levels[1] >= 3) || (levels[2] >= 3));
  })();

  const clearNewStatus = (cardName) => {
    setInventory(prev => prev.map(c => (c.name === cardName && c.isNew) ? { ...c, isNew: false } : c));
    setDecks(prev => prev.map(d => ({ ...d, chars: d.chars.map(c => (c.name === cardName && c.isNew) ? { ...c, isNew: false } : c), effs: d.effs.map(c => (c.name === cardName && c.isNew) ? { ...c, isNew: false } : c) })));
  };

  const handleMissionProgress = (type, amount = 1) => {
    setMissions(prev => {
      let changed = false;
      const updated = prev.map(m => {
        if (m.type === type && !m.claimed && m.progress < m.target) { changed = true; return { ...m, progress: Math.min(m.progress + amount, m.target) }; }
        return m;
      });
      return changed ? updated : prev;
    });
  };

  const cycleMission = (id) => {
    playSound('click');
    const now = Date.now();
    const isFree = (now - freeCycleUsedAt) >= 3600000; // 3.600.000 ms = 1 Stunde
    const CYCLE_COST = 50; // Kosten für Reroll ohne Free-Cycle

    if (!isFree && credits < CYCLE_COST) {
      setConfirmDialog({ message: `NICHT GENÜGEND CREDITS. (KOSTEN: ${CYCLE_COST} CR)`, onConfirm: () => {} });
      return;
    }

    setConfirmDialog({
      message: `MISSION WIRKLICH ABBRECHEN UND NEU AUSWÜRFELN?\n\n${isFree ? '[ KOSTENLOSER REROLL ]' : `[ KOSTEN: ${CYCLE_COST} CR ]`}`,
      onConfirm: () => {
        if (!isFree) {
          setCredits(prev => prev - CYCLE_COST);
        } else {
          setFreeCycleUsedAt(now);
          localStorage.setItem('aoc_free_cycle_time', now.toString());
        }

        setMissions(prev => {
          const targetMission = prev.find(m => m.id === id);
          if (!targetMission) return prev;

          // Aktuelle Missionen-IDs filtern, um keine Duplikate zu ziehen
          const currentBaseIds = prev.map(m => m.baseId);
          const available = MISSION_POOL.filter(p => !currentBaseIds.includes(p.baseId));
          const nextMissionTemplate = shuffle(available)[0] || MISSION_POOL[0];

          const newMission = {
            ...nextMissionTemplate,
            id: nextMissionTemplate.baseId + '_' + Date.now() + Math.random(),
            progress: 0,
            claimed: false
          };

          return prev.map(m => m.id === id ? newMission : m);
        });
      }
    });
  };

  const claimMission = (id, e) => {
    playSound('win');
    setMissions(prev => {
      // 1. Die Mission finden, die gerade geclaimed wird
      const targetMission = prev.find(m => m.id === id);
      if (!targetMission || targetMission.progress < targetMission.target || targetMission.claimed) return prev;

      // Belohnung auszahlen
      handleCreditGain(e.clientX, e.clientY, targetMission.reward);

      // 2. Alle anderen Missionen behalten, aber die aktuelle durch eine NEUE aus dem Pool ersetzen
      const currentBaseIds = prev.map(m => m.baseId);
      const available = MISSION_POOL.filter(p => !currentBaseIds.includes(p.baseId));
      const nextMissionTemplate = shuffle(available)[0] || MISSION_POOL[0];

      const newMission = {
        ...nextMissionTemplate,
        id: nextMissionTemplate.baseId + '_' + Date.now() + Math.random(),
        progress: 0,
        claimed: false
      };

      // Tausche nur die eine Mission in der Liste aus
      return prev.map(m => m.id === id ? newMission : m);
    });
  };

  const resetGame = () => {
    playSound('click');
    setConfirmDialog({
      message: "ALLE DATEN LÖSCHEN? DIESER VORGANG IST ENDGÜLTIG!",
      onConfirm: () => {
        localStorage.clear();
        window.location.reload();
      }
    });
  }

  // =================================================================
  // PERFORMANCE BOOST: Bilder im Hintergrund vorladen (Pre-Caching)
  // =================================================================
  useEffect(() => {
    if (!session || !inventory || inventory.length === 0) return;
    
    // Warte 3 Sekunden, damit das UI erst flüssig laden kann
    const timer = setTimeout(() => {
      // Filtere doppelte Karten heraus
      const uniqueCards = [...new Map(inventory.map(c => [c.name, c])).values()];
      
      uniqueCards.forEach(card => {
        if (!card.name) return;
        const isEffect = card.type === 'effect' || card.buff !== undefined;
        const fileName = getCardImageName(card);
        const dir = `./photos/${isEffect ? 'effects/' : ''}`; // relativ, sonst bricht es unter leoncordts.de/aoc und in Electron

        // Wir feuern alle 3 möglichen Endungen ab, der Browser cacht den Treffer und verwirft den Rest
        for (const ext of ['.png', '.jpg', '.jpeg']) {
          const img = new Image(); img.src = `${dir}${fileName}${ext}`;
        }
      });
      console.log("🔥 Asset Preloading abgeschlossen: Karten sind im Cache!");
    }, 3000);

    return () => clearTimeout(timer);
  }, [session, inventory]);

  // ── Auth Guard ────────────────────────────────────────────────────────────
  // Nach einem Reload fehlen flüchtige Bildschirmdaten. Der gespeicherte
  // Knoten bleibt die Quelle für die Fortsetzung.
  useEffect(() => {
    if (session === undefined || (!session && !guestMode)) return;
    // View Transitions commit the screen after history has already changed.
    const intendedRoute = window.history.state?.aocRoute;
    if (intendedRoute && routeToLegacyView(intendedRoute) !== currentView) return;
    const checkpoint = getRunCheckpoint(roguelikeRun);
    const replace = (area, screen) => navigation.navigate({ area, screen, origin: { area: 'play', screen: 'hub' } }, { replace: true, skipGuard: true, preserveOrigin: true });
    if (currentView === 'match' && navigation.route.params?.mode === 'rogue' && !roguelikeMatchData) {
      replace('run', checkpoint === 'none' ? 'failed' : 'map');
    } else if (currentView === 'roguelikemap' && !roguelikeRun) {
      replace('play', 'hub');
    } else if (currentView === 'roguelikemap' && runContext === 'solo' && checkpoint === 'reward') {
      setRewardData(roguelikeRun.pendingReward);
      replace('run', 'reward');
    } else if (currentView === 'roguelikemap' && runContext === 'solo' && checkpoint === 'event') {
      setRoguelikeEventData(roguelikeRun.pendingEvent);
      replace('run', 'event');
    } else if (currentView === 'roguelikereward' && !rewardData) {
      if (roguelikeRun?.pendingReward) setRewardData(roguelikeRun.pendingReward);
      else replace('play', 'hub');
    } else if (currentView === 'roguelikeevent' && !roguelikeEventData) {
      if (roguelikeRun?.pendingEvent) setRoguelikeEventData(roguelikeRun.pendingEvent);
      else replace('play', 'hub');
    }
  }, [session, guestMode, currentView, navigation.navigate, navigation.route.params?.mode, roguelikeMatchData, roguelikeRun, roguelikeEventData, rewardData, runContext]);

  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('ui-gallery')) {
    return <UiGallery sampleCard={cardsData.characters[0]} />;
  }

  if (session === undefined) return (
    <div className="editorial-loader">
      <div>Verbindung wird hergestellt…</div>
    </div>
  );
  if (!session && !guestMode) return (
    <Auth
      onGuestLogin={handleGuestLogin}
      onQuickStart={handleQuickStart}
      backgroundImage={menuBackdropSrc}
      onBackgroundError={handleMenuBackdropError}
    />
  );

  // ════════════════════════════════════════════════════════════════════════════
  // ── ROGUELIKE STRICT ROUTING (Jetzt als Render-Funktion) ──
  // ════════════════════════════════════════════════════════════════════════════

  const renderRoguelikeView = () => {
    // Erhöhter Z-Index, um über ALLEM (außer dem Cursor) zu liegen
    if (currentView === 'playhub') return (
      <div className="legacy-route-layer">
        <NavigationHub
          area="play"
          eyebrow="OPERATIONS"
          title="SPIELEN"
          items={[
            {
              id: 'solo',
              label: allRuns.solo ? 'SOLO-RUN FORTSETZEN' : 'ROGUE-LITE SOLO',
              meta: allRuns.solo ? `SEKTOR ${allRuns.solo.sector} · NODE ${allRuns.solo.node}` : 'Neuen Run starten',
              badge: allRuns.solo ? `${allRuns.solo.currentHP}/${allRuns.solo.maxHP} HP` : null,
              primary: true,
              onClick: () => {
                setRunContext('solo');
                if (allRuns.solo) openRunCheckpoint('solo', allRuns.solo);
                else beginSoloSetup();
              },
            },
            {
              id: 'coop',
              label: 'ROGUE-LITE CO-OP',
              meta: conn && isCoopMode ? 'Aktive Gruppe öffnen' : 'Gruppe erstellen oder wiederverbinden',
              badge: Object.keys(allRuns).filter(key => key.startsWith('coop_') && allRuns[key]).length || null,
              onClick: () => {
                const savedCoop = Object.keys(allRuns).find(key => key.startsWith('coop_') && allRuns[key]);
                if (savedCoop && (!conn || !isCoopMode)) setCurrentView('socialhub');
                else setCurrentView('multiplayer');
              },
            },
            {
              id: 'training',
              label: 'SYSTEM TRAINING',
              meta: '1V1 gegen lokale KI',
              onClick: () => setShowDifficultySelect(value => !value),
            },
            {
              id: 'duel',
              label: 'FAIR / CASUAL 1V1',
              meta: 'Direktes Duell',
              onClick: () => setCurrentView('multiplayer'),
            },
          ]}
          aside={(
            <div className="play-hub-aside">
              {showDifficultySelect ? (
                <>
                  <span>KI-STUFE</span>
                  <div className="hub-inline-options">
                    {[1, 2, 3, 4].map(level => (
                      <button key={level} onClick={() => {
                        setDifficulty(level);
                        setShowDifficultySelect(false);
                        if (activeDeck.chars.length !== 12 || activeDeck.effs.length !== 3) {
                          setConfirmDialog({ message: `DEIN AKTIVES DECK BRAUCHT 12 AGENTEN UND 3 TAKTIKEN. DU WIRST ZUM ARSENAL GEFÜHRT.`, onConfirm: () => setCurrentView('inventory') });
                          return;
                        }
                        setCurrentView('match');
                      }}>{DIFFICULTY_CONFIG[level].name}</button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <span>SOLO-PROTOKOLLE</span>
                  <button
                    disabled={rogueProgress.level < 5 || !!allRuns.solo}
                    onClick={() => {
                      const daily = getDailyRunIdentity();
                      beginSoloSetup({ mode: 'daily', dailyId: daily.day, seed: daily.seed });
                    }}
                  >DAILY {rogueProgress.level < 5 ? '· FREI AB LVL 5' : ''}</button>
                  <button
                    disabled={rogueProgress.level < 8 || !!allRuns.solo}
                    onClick={() => beginSoloSetup({ mode: 'ascension', ascension: 1 })}
                  >ASCENSION {rogueProgress.level < 8 ? '· FREI AB LVL 8' : ''}</button>
                  {nextRogueUnlock && <small>NÄCHSTES: {nextRogueUnlock.name} · LVL {nextRogueUnlock.level}</small>}
                </>
              )}
            </div>
          )}
        />
      </div>
    );

    if (currentView === 'runsetup') return (
      <div className="legacy-route-layer">
        <RunSetupFlow
          step={runSetupStep}
          setStep={changeRunSetupStep}
          avatarCard={avatarCard}
          avatars={avatars}
          onSelectAvatar={updateAvatar}
          onCreateAvatar={() => setCurrentView('avatarlab')}
          inventory={inventory}
          ghostPresets={ghostPresets}
          setGhostPresets={setGhostPresets}
          selection={runSetupSelection}
          onSelectionChange={setRunSetupSelection}
          onStart={startRoguelikeRunWithDeck}
          onBack={() => {
            if (currentView === 'runsetup' && runSetupStep > 1) changeRunSetupStep(step => step - 1);
            else navigation.back();
          }}
          maxHP={getRunMaxHP({ players: isCoopMode ? squadSize : 1, failsafeUnlocked: rogueProgress.level >= 2 })}
          modeLabel={isCoopMode ? `CO-OP · ${squadSize} SPIELER` : pendingRunConfig?.mode === 'daily' ? 'DAILY BREACH' : pendingRunConfig?.mode === 'ascension' ? 'ASCENSION I' : 'STANDARD RUN'}
          isCoop={isCoopMode}
          isHost={lobbyMode === 'host'}
          partnerReady={clientSquadReadies.length >= (squadSize - 1)}
          mySquadReady={mySquadReady}
        />
      </div>
    );

    if (currentView === 'avatarlab') return (
      <div className="legacy-route-layer avatar-route-layer">
        <AvatarLab 
          startInCreate={navigation.route.origin?.screen === 'solo-setup'}
          avatarCard={avatarCard} 
          updateAvatar={updateAvatar} 
          avatars={avatars}
          onUpdateAvatars={setAvatars}
          credits={credits}
          username={username}
          onOpenShop={() => navigation.navigate({ area: 'arsenal', screen: 'market' })}
          onDirtyChange={handleAvatarDirtyChange}
          onCreated={navigation.route.origin?.screen === 'solo-setup' ? () => navigation.back() : undefined}
          onBack={() => navigation.back()}
          onGoToMission={() => { if (roguelikeRun) setCurrentView('roguelikemap'); else beginSoloSetup(); }}
          allFactions={allFactions} 
        />
      </div>
    );

    if (currentView === 'roguelikesquad') return (
      <div className="legacy-route-layer">
        <RoguelikeSquad 
          avatarCard={avatarCard} 
          avatars={avatars}
          onChangeAvatar={updateAvatar}
          inventory={inventory} 
          setInventory={setInventory}
          ghostPresets={ghostPresets}
          setGhostPresets={setGhostPresets}
          onClearNew={clearNewStatus}
          onConfirm={startRoguelikeRunWithDeck} 
          onBack={() => navigation.back()}
          isCoop={isCoopMode} 
          isHost={lobbyMode === 'host'} 
          partnerReady={clientSquadReadies.length >= (squadSize - 1)} 
          mySquadReady={mySquadReady} 
        />
      </div>
    );
    
    if (currentView === 'roguelikemap') {
      if (!roguelikeRun) return <div className="screen active" style={{ justifyContent: 'center', alignItems: 'center' }}><div className="mono" style={{ color: 'var(--ep)', fontSize: '1.2rem', animation: 'pulse 1s infinite' }}>INITIALISIERE THE GRID...</div></div>;
      return <RoguelikeMap 
        baseHp={baseHp} 
        avatarCard={avatarCard} 
        roguelikeRun={roguelikeRun} 
        credits={credits}
        onSpendCredits={(amount) => setCredits(c => Math.max(0, c - amount))}
        onStartRun={startRoguelikeRun} 
        onStartBattle={startRoguelikeMatch} 
        onStartEvent={startRoguelikeEvent} 
        onInstantHeal={(percent) => {
          playSound('upgrade');
          setRoguelikeRun(prev => {
            if (!prev) return prev;
            
            // FIX: Desync Protection. Der Client berechnet Map-Updates nicht selbst.
            if (isCoopMode && lobbyMode !== 'host') return prev;

            const healAmount = Math.floor(prev.maxHP * (percent / 100));
            const healedRun = { ...prev, currentHP: Math.min(prev.maxHP, prev.currentHP + healAmount) };
            const { run: nextRun, sectorAdvanced } = advanceRoguelikeRun(healedRun);
            if (sectorAdvanced) playSound('upgrade');
            saveToCloud({ active_run: { ...allRuns, [runContextRef.current]: nextRun } });
            return nextRun;
          });
        }}
        onUpdateRun={(updatedRun) => {
          playSound('upgrade');
          setRoguelikeRun(updatedRun);
          saveToCloud({ active_run: { ...allRuns, [runContextRef.current]: updatedRun } });
        }}
        onBack={() => {
          saveToCloud({ active_run: allRuns });
          setCurrentView('playhub');
        }}
        onGoToLab={() => setCurrentView('avatarlab')} 
        isCoop={isCoopMode} 
        conn={conn} 
        isHost={lobbyMode === 'host'} 
        squadSize={squadSize}
        broadcast={broadcast}
        username={session?.user?.user_metadata?.username || 'AGENT'}
        inboxMessage={squadMsg}
      />;
    }

    if (currentView === 'roguelikeevent' && roguelikeEventData) return (
      <RoguelikeEventScreen 
        nodeObj={roguelikeEventData} 
        roguelikeRun={roguelikeRun} 
        avatarCard={avatarCard} 
        cardsData={cardsData} 
        onComplete={(nextRun, nextAvatar) => {
          playSound('click');
          const completedRun = { ...nextRun, pendingEvent: null };
          setRoguelikeRun(completedRun);
          setAvatarCard(nextAvatar);
          setRoguelikeEventData(null);
          saveToCloud({ active_run: { ...allRuns, [runContextRef.current]: completedRun }, avatar_card: nextAvatar });
          setCurrentView('roguelikemap');
        }} 
      />
    );

    if (currentView === 'roguelikereward' && rewardData && roguelikeRun) return (
      <RoguelikeReward 
        rewardData={rewardData} 
        roguelikeRun={roguelikeRun} 
        squadSize={squadSize}
        broadcast={broadcast}
        onViewRunMap={() => {
          setRewardMapPreview(true);
        }}
        onCloseRunMap={() => setRewardMapPreview(false)}
        runMapPreview={rewardMapPreview ? (
          <RoguelikeMap
            roguelikeRun={roguelikeRun}
            baseHp={baseHp}
            avatarCard={avatarCard}
            isCoop={false}
            isHost={false}
            credits={credits}
            squadSize={squadSize}
            username={session?.user?.user_metadata?.username || 'AGENT'}
            readOnly
            onUpdateRun={() => {}}
            onSpendCredits={() => {}}
            onInstantHeal={() => {}}
            onStartBattle={() => {}}
            onStartEvent={() => {}}
            onBack={() => setRewardMapPreview(false)}
          />
        ) : null}
        onApplyDraft={(card, idx, inList, isUpgrade, sendToBank, chosenAugment) => {
            applyRoguelikeDraft(card, idx, inList, isUpgrade, sendToBank, chosenAugment);
        }}
        onStageChange={stage => {
          if (!isCoopMode) setRoguelikeRun(prev => prev?.pendingReward
            ? { ...prev, pendingReward: { ...prev.pendingReward, stage } } : prev);
        }}
        onSkip={() => { 
            setRoguelikeRun(prev => {
              if (!prev) return prev;
              // Desync Protection: Nur der Host berechnet Map-Fortschritt
              if (isCoopMode && lobbyMode !== 'host') return prev;

              const { run: nextRun, sectorAdvanced } = advanceRoguelikeRun(prev);
              if (sectorAdvanced) playSound('upgrade');
              return { ...nextRun, pendingReward: null };
            });
            setRewardData(null); 
            setRewardMapPreview(false);
            setCurrentView('roguelikemap'); 
        }} 
        onFinishRun={() => { 
            setAllRuns(prev => ({ ...prev, [runContextRef.current]: null }));
            setRoguelikeRun(null); 
            setRewardMapPreview(false);
            setLobbyClientReady(false); // NEU: Ready-State für die Lobby zurücksetzen
            setCurrentView(conn ? 'multiplayer' : 'playhub');
        }}
        onContinueEndless={() => {
          setRoguelikeRun(prev => {
            if (!prev) return prev;
            const { run } = advanceRoguelikeRun(prev, { continueEndless: true });
            return { ...run, pendingReward: null };
          });
          setRewardData(null);
          setRewardMapPreview(false);
          setCurrentView('roguelikemap');
        }}
        isCoop={isCoopMode} 
        conn={conn}
      />
    );

    if (currentView === 'roguelikefailed') return (
      <div className="screen active" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="glass-panel" style={{ width: '100%', maxWidth: '520px', padding: '50px 40px', textAlign: 'center', borderColor: 'var(--lose)' }}>
          <div style={{ fontSize: '3rem', marginBottom: '16px' }}>💀</div>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '2.5rem', fontWeight: 900, letterSpacing: '6px', color: 'var(--lose)', textShadow: '0 0 30px rgba(255,0,50,0.5)', marginBottom: '8px' }}>RUN FAILED</div>
          <div role="status" style={{ marginBottom: '26px' }}>
            <p>{runFailure?.isAbort ? 'Du hast den Run beendet.' : 'Deine Integrität ist aufgebraucht. Der Run ist beendet.'}</p>
            {runFailure && <p>Sektor {runFailure.sector} · Node {runFailure.node} · +{runFailure.xp} Ghost XP</p>}
            <p>Dein Agent und dein Inventar bleiben erhalten. Für einen neuen Run kannst du dein Team anpassen.</p>
          </div>
          {!conn && <button className="menu-btn btn-play modern-btn" onClick={() => beginSoloSetup()}>NEUEN RUN VORBEREITEN</button>}
          <button className="menu-btn" onClick={() => { setAllRuns(prev => ({ ...prev, [runContextRef.current]: null })); if (conn) setCurrentView('multiplayer'); else setCurrentView('playhub'); }}>ZURÜCK ZUR ÜBERSICHT</button>
        </div>
      </div>
    );

    return null;
  };

  // ════════════════════════════════════════════════════════════════════════════

  // KI-Decks: Trainee bis Strategist spielen ein Zufallsdeck auf Level 1 (dein Niveau);
  // der Architect ein eingespieltes Deck mit zwei Fraktionen auf Level 2.
  const getAIDeck = () => {
    const lvl = DIFFICULTY_CONFIG[difficulty].lvl;
    let baseChars, baseEffs;

    if (difficulty < 4) {
      baseChars = shuffle(cardsData.characters).slice(0, 12);
      baseEffs = shuffle(cardsData.effects).slice(0, 3);
    } else {
      const f1 = shuffle(allFactions).find(f => cardsData.characters.filter(c => cardHasFaction(c, f)).length >= 3) || allFactions[0];
      const f2 = shuffle(allFactions).find(f => f !== f1 && cardsData.characters.filter(c => cardHasFaction(c, f)).length >= 3) || allFactions[1];
      const syn1 = cardsData.characters.filter(c => cardHasFaction(c, f1)).slice(0, 3);
      const syn2 = cardsData.characters.filter(c => cardHasFaction(c, f2)).slice(0, 3);
      const other = shuffle(cardsData.characters.filter(c => !cardHasFaction(c, f1) && !cardHasFaction(c, f2))).slice(0, 6);
      baseChars = shuffle([...syn1, ...syn2, ...other]);
      baseEffs = [...cardsData.effects].sort((a,b) => (b.bonus||0) - (a.bonus||0)).slice(0, 3);
    }

    return {
      chars: baseChars.map(c => ({...c, level: lvl})),
      effs: baseEffs.map(e => ({...e, level: lvl})),
    };
  };

  const aiDeck = getAIDeck();

  // Globale Theme-Farbe für den Matrix-Hintergrund bestimmen
  const getThemeColor = () => '#d9493f';

  const shellMode = getShellMode(navigation.route);
  const preferredRun = getPreferredActiveRun();
  const preferredIsCoop = preferredRun?.context?.startsWith('coop_');
  const mainActionLabel = !preferredRun
    ? (onboardingState.status !== 'complete' ? 'SOFORT SPIELEN' : 'RUN STARTEN')
    : preferredIsCoop && (!conn || !isCoopMode)
      ? 'CO-OP VERBINDEN'
      : 'RUN FORTSETZEN';

  const handleMainAction = () => {
    if (onboardingState.status !== 'complete') {
      setMetaStats(prev => withOnboarding(prev, { status: 'prologue', step: onboardingState.step }));
      navigation.navigate({ area: 'play', screen: 'prologue' });
      return;
    }
    if (!preferredRun) {
      beginSoloSetup();
      return;
    }
    if (preferredIsCoop && (!conn || !isCoopMode)) {
      setRunContext(preferredRun.context);
      setCurrentView('socialhub');
      return;
    }
    openRunCheckpoint(preferredRun.context, preferredRun.run);
  };

  return (
    <div className={`aoc-editorial view-${prologueInMatch ? 'match' : currentView} shell-${shellMode} ${shellMode === 'app' ? 'has-game-shell' : ''}`} style={{ '--matrix-col': getThemeColor(currentView) }}>
      <Suspense fallback={<ScreenLoader />}>

      {shellMode !== 'immersive' && (
        <GameShell
          variant={shellMode}
          activeArea={navigation.route.area === 'home' ? null : navigation.route.area}
          activeScreen={navigation.route.screen}
          credits={credits}
          username={session?.user?.user_metadata?.username || 'UNKNOWN'}
          canGoBack={currentView !== 'menu'}
          onBack={() => {
            if (currentView === 'runsetup' && runSetupStep > 1) navigation.back();
            else if (currentView === 'avatarlab') window.dispatchEvent(new Event('aoc:avatar-back'));
            else navigation.back();
          }}
          onHome={() => navigation.navigate({ area: 'home', screen: 'main' })}
          onArea={area => {
            if (navigation.route.area === area && navigation.route.screen === 'hub') return;
            navigation.navigate({ area, screen: 'hub', origin: { area: 'home', screen: 'main' } });
          }}
          onMarket={() => navigation.navigate({ area: 'arsenal', screen: 'market' })}
          onProfile={() => setCurrentView('socialhub')}
          onSettings={openSettingsOverlay}
          onHelp={() => openGameHelp()}
          runActionLabel={currentView === 'runsetup' || (currentView === 'avatarlab' && navigation.route.origin?.screen === 'solo-setup') ? null : mainActionLabel}
          runActionMeta={preferredRun ? `SEKTOR ${preferredRun.run?.sector ?? 1}` : null}
          onRunAction={handleMainAction}
          actionable={{
            arsenal: hasNewCards || rewardPacks?.length > 0,
            career: hasClaimableMissions || hasClaimableOverrides,
            social: !!incomingInvite,
          }}
        />
      )}

      {shellMode === 'app' && <div className="editorial-world-bg" aria-hidden="true" />}
      
      {/* GLOBALE SCANLINES (Sicherheits-Check: Klicks durchlassen) */}
      <div className="rl-scanline-overlay" style={{ pointerEvents: 'none', zIndex: 5 }} />

      {/* HIER WERDEN DIE ROGUELIKE-VIEWS JETZT GELADEN */}
      {renderRoguelikeView()}

      {currentView === 'prologue' && (prologueInMatch ? (prologueStart === null ? null : (
        /* Prolog = der echte Kampfbildschirm, drei Clashes mit Hinweisen */
        <MatchEngine
          key="prologue"
          playerChars={[
            {
              id: 'avatar', name: 'Ghost Agent', faction: 'Tech Cartel', type: 'std', level: 1, gti: 51,
              customArt: './photos/avatars/avatar1.jpeg',
              stats: { tech: 85, capital: 40, influence: 40, intrigue: 40, sabotage: 60, force: 40 },
              balanceVersion: 3,
            },
            ...defaultStarterChars.slice(0, 2),
          ]}
          playerEffs={defaultStarterEffs.slice(0, 2)}
          aiChars={defaultStarterChars.slice(3, 6)}
          aiEffs={[]}
          difficulty={1}
          initialPHP={120}
          initialAHP={120}
          matchSeed="prologue"
          crisisChance={0}
          username={session?.user?.user_metadata?.username || 'AGENT'}
          tutorialClashes={Math.max(1, 3 - prologueStart)}
          tutorialOffset={prologueStart}
          onTutorialProgress={handlePrologueProgress}
          onTutorialComplete={() => handlePrologueProgress(3)}
          onEndGame={() => handlePrologueProgress(3)}
          onPause={() => navigation.navigate({ area: 'home', screen: 'main' }, { skipGuard: true })}
          onShowRules={() => { playSound('click'); openGameHelp({ section: 'Kampf' }); }}
          onShowSettings={() => { playSound('click'); openSettingsOverlay(); }}
          onConfirmAction={setConfirmDialog}
        />
      )) : (
        <FirstRunPrologue onComplete={handlePrologueComplete} />
      ))}

      {currentView === 'arsenalhub' && (
        <NavigationHub
          area="arsenal"
          eyebrow="LOADOUT"
          title="ARSENAL"
          items={[
            { id: 'decks', label: 'DECKS & UPGRADES', meta: 'Sammlung und aktive Decks', badge: hasNewCards ? 'NEU' : null, primary: true, onClick: () => setCurrentView('inventory') },
            { id: 'agent', label: 'GHOST AGENT', meta: avatarCard ? avatarCard.name : 'Agent erstellen', onClick: () => setCurrentView('avatarlab') },
            { id: 'archive', label: 'KARTENARCHIV', meta: 'Vollständige Datenbank', onClick: () => setCurrentView('lexicon') },
            { id: 'market', label: 'MARKT', meta: 'Packs und Assets', badge: rewardPacks?.length ? `${rewardPacks.length} OFFEN` : null, onClick: () => setCurrentView('market') },
          ]}
          aside={avatarCard ? <div className="hub-signal"><span>AKTIVER AGENT</span><strong>{avatarCard.name}</strong><small>{avatarCard.faction}</small></div> : null}
          onBack={() => navigation.back()}
        />
      )}

      {currentView === 'careerhub' && (
        <NavigationHub
          area="career"
          eyebrow="PROGRESS"
          title="KARRIERE"
          items={[
            { id: 'missions', label: 'MISSIONEN', meta: 'Aktive Aufträge', badge: hasClaimableMissions ? 'ABHOLEN' : null, primary: true, onClick: () => setCurrentView('missions') },
            { id: 'achievements', label: 'ERFOLGE', meta: 'System Overrides', badge: hasClaimableOverrides ? 'ABHOLEN' : null, onClick: () => setCurrentView('overrides') },
            { id: 'ranking', label: 'RANGLISTE', meta: 'Globale Platzierung', onClick: () => setCurrentView('leaderboard') },
            { id: 'summary', label: 'ÜBERSICHT', meta: 'Kompakte Einsatzdaten', onClick: () => setCurrentView('stats') },
          ]}
          aside={<div className="hub-signal"><span>ROGUE LEVEL</span><strong>{rogueProgress.level}</strong><small>{metaStats.rogue_xp || 0} XP</small></div>}
          onBack={() => navigation.back()}
        />
      )}

      {currentView === 'socialhub' && (
        <NavigationHub
          area="social"
          eyebrow="NETWORK"
          title="SOCIAL"
          items={[
            { id: 'network', label: 'FREUNDE & CHAT', meta: `${friends.length} Kontakte`, badge: incomingInvite ? 'EINLADUNG' : null, primary: true, onClick: openNetworkOverlay },
            { id: 'lobby', label: conn ? 'AKTIVE LOBBY' : 'NEUE LOBBY', meta: conn ? 'Verbindung steht' : 'Co-op oder 1V1', onClick: () => setCurrentView('multiplayer') },
          ]}
          aside={(
            <div className="reconnect-list">
              <span>GESPEICHERTE CO-OP-RUNS</span>
              {Object.entries(allRuns).filter(([key, run]) => key.startsWith('coop_') && run).length === 0 && <small>Keine getrennten Runs.</small>}
              {Object.entries(allRuns).filter(([key, run]) => key.startsWith('coop_') && run).map(([key, run]) => {
                const targetId = key.slice(5);
                return (
                  <button key={key} onClick={() => {
                    setRunContext(key);
                    if (conn && isCoopMode) setCurrentView('roguelikemap');
                    else startHosting('coop', targetId, 2, false);
                  }}>
                    <strong>WIEDERVERBINDEN</strong>
                    <small>SEKTOR {run.sector} · NODE {run.node}</small>
                  </button>
                );
              })}
            </div>
          )}
          onBack={() => navigation.back()}
        />
      )}

      {floats.map(ft => (
         <div key={ft.id} className={`money-popup ${ft.isAch ? 'ach-popup' : ''}`} style={ft.isAch ? {} : { left: ft.x, top: ft.y }}>{ft.text}</div>
      ))}

      <HelpCenter />

      {currentView === 'match' && (
        roguelikeMatchData ? (
          /* ── ROGUELIKE MATCH ─── */
          <MatchEngine
                    playerChars={roguelikeRun.runDeck.chars}
                    playerEffs={roguelikeRun.runDeck.effs}
                    aiChars={roguelikeMatchData.aiChars}
                    aiEffs={roguelikeMatchData.aiEffs}
                    
                    /* NEU: CO-OP PROPS FÜR DEN GHOST NODE RUN */
                    partnerChars={conn && isCoopMode ? (remoteDeck?.chars || []) : null}
                    partnerEffs={conn && isCoopMode ? (remoteDeck?.effs || []) : null}
                    isOnline={!!conn}
                    isCoop={roguelikeRun.isCoop} /* FIX: Nutzt zwingend den Run-State, ignoriert veraltete globale Flags! */
                    conn={conn}
                    isHost={lobbyMode === 'host'}
                    squadSize={squadSize}
                    broadcast={broadcast}
                    inboxMessage={squadMsg}
                    username={session?.user?.user_metadata?.username || 'AGENT'}
                    difficulty={roguelikeMatchData.difficulty}
                    isRoguelike={true}
                    matchSeed={`${roguelikeRun.seed}:${roguelikeRun.sector}:${roguelikeRun.node}`}
                    crisisChance={roguelikeMatchData.node?.type === 'boss' ? 0.5 : roguelikeMatchData.node?.type === 'elite' ? 0.35 : 0.25}
                    contextLabel={`SEKTOR ${roguelikeRun.sector} // NODE ${roguelikeRun.node}`}
                    augments={roguelikeRun.augments || []}
                    sectorFaction={getSectorFaction(roguelikeRun.sector, roguelikeRun.seed)}
            initialPHP={roguelikeRun.currentHP}
            initialAHP={roguelikeMatchData.initialAHP}
            onEndGame={handleRoguelikeEndGame}
            onPause={!isCoopMode ? () => {
              setRoguelikeMatchData(null);
              setCurrentView('playhub');
            } : undefined}
            onShowRules={() => { playSound('click'); openGameHelp({ section: 'Kampf' }); }}
            onShowSettings={() => { playSound('click'); openSettingsOverlay(); }}
            onConfirmAction={setConfirmDialog}
            onTrade={handleMidMatchTrade} // NEU: RunDeck bei Tausch anpassen
          />
        ) : (
          /* ── MULTIPLAYER & SOLO MATCH ENGINE ─── */
          <MatchEngine
            playerChars={conn && !isCoopMode && fairDuelMode ? cardsData.characters.map(card => ({ ...card, level: 1 })) : conn ? (myOnlineDeck?.chars || []) : shuffle(activeDeck.chars)}
            playerEffs={conn && !isCoopMode && fairDuelMode ? cardsData.effects.map(card => ({ ...card, level: 1 })) : conn ? (myOnlineDeck?.effs || []) : shuffle(activeDeck.effs)}
            aiChars={conn && !isCoopMode && fairDuelMode ? cardsData.characters.map(card => ({ ...card, level: 1 })) : conn ? (isCoopMode ? (coopAIDecks?.myAI?.chars || []) : (remoteDeck?.chars || [])) : (aiDeck?.chars || [])}
            aiEffs={conn && !isCoopMode && fairDuelMode ? cardsData.effects.map(card => ({ ...card, level: 1 })) : conn ? (isCoopMode ? (coopAIDecks?.myAI?.effs || []) : (remoteDeck?.effs || [])) : (aiDeck?.effs || [])}
            partnerChars={conn && isCoopMode ? (remoteDeck?.chars || []) : []}
            partnerEffs={conn && isCoopMode ? (remoteDeck?.effs || []) : []}
            difficulty={difficulty}
            initialPHP={conn && !isCoopMode && fairDuelMode ? 120 : normalPlayerHp}
            initialAHP={conn && !isCoopMode && fairDuelMode ? 120 : normalEnemyHp}
            fairDuel={!!conn && !isCoopMode && fairDuelMode}
            isOnline={!!conn}
            isCoop={!!conn && isCoopMode} /* FIX: Ist nur Co-Op, wenn auch wirklich eine P2P Verbindung besteht */
            isHost={lobbyMode === 'host'}
            conn={conn}
            squadSize={squadSize}
            broadcast={broadcast}
            inboxMessage={squadMsg}
            username={session?.user?.user_metadata?.username || 'AGENT'}
            onEndGame={handleEndGame}
            onShowRules={() => { playSound('click'); openGameHelp({ section: 'Kampf' }); }}
            onShowSettings={() => { playSound('click'); openSettingsOverlay(); }}
            onConfirmAction={setConfirmDialog}
          />
        )
      )}

      {/* Alter Admin-Slider wurde entfernt und in das DEV.MODE Panel integriert */}

      {currentView === 'multiplayer' && (
        <div className="screen active" style={{ display: 'flex', flexDirection: 'column', padding: '0', background: 'radial-gradient(circle at 50% 50%, rgba(5,5,15,0.95) 0%, #000 100%)', overflow: 'hidden' }}>
          {/* Top Bar - Clean */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 30px', borderBottom: '1px solid rgba(255,255,255,0.05)', background: 'rgba(0,0,0,0.5)', zIndex: 10 }}>
             <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: 'var(--win)', animation: 'pulse 1.5s infinite', boxShadow: '0 0 15px var(--win)' }} />
                <div>
                   <div className="game-title-small" style={{ color: 'var(--win)', margin: 0, letterSpacing: '4px' }}>NEURAL BRIDGE ACTIVE</div>
                   <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)', letterSpacing: '2px' }}>
                      MODE: {lobbySelectedMode === 'pvp' ? (fairDuelMode ? 'FAIR 1V1' : 'CASUAL 1V1') : (squadSize === 3 ? '3P APEX COMMAND' : '2P SQUAD INFILTRATION')}
                   </div>
                </div>
             </div>
             <button className="btn-back" onClick={disconnectPeer}>TERMINATE LINK ✕</button>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', overflowY: 'auto', padding: '40px 0' }}>
             {/* Center Glow */}
             <div style={{ position: 'absolute', top: '40%', left: '50%', transform: 'translate(-50%, -50%)', width: '500px', height: '500px', background: lobbySelectedMode === 'pvp' ? 'radial-gradient(circle, rgba(0,229,255,0.08) 0%, transparent 70%)' : 'radial-gradient(circle, rgba(188,19,254,0.08) 0%, transparent 70%)', pointerEvents: 'none', zIndex: 0 }} />

             {lobbyMode === 'host' && (
                 <div className="mono" style={{ position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.8)', border: '1px solid #333', padding: '8px 20px', borderRadius: '20px', color: '#888', fontSize: '0.75rem', zIndex: 10, display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 0 20px rgba(0,0,0,0.8)' }}>
                    <span>HOST_ID:</span>
                    <span style={{ color: '#fff', fontWeight: 'bold', letterSpacing: '2px', cursor: 'pointer' }} onClick={(e)=>{navigator.clipboard.writeText(myPeerId); e.target.style.color='#00ff44'; setTimeout(()=>e.target.style.color='#fff',1000);}} title="Klick zum Kopieren">{myPeerId || 'GENERIEREN...'}</span>
                 </div>
             )}

             <div style={{ display: 'flex', gap: squadSize === 3 ? '4vw' : '8vw', alignItems: 'center', zIndex: 1, width: '100%', maxWidth: '1200px', justifyContent: 'center', marginTop: lobbyMode === 'host' ? '40px' : '0' }}>
                 
                 {/* SLOT 1: HOST */}
                 <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                    <div style={{ position: 'relative' }}>
                        <div style={{ position: 'absolute', inset: -10, border: '1px dashed rgba(255,255,255,0.2)', borderRadius: '50%', animation: 'spin-slow 15s linear infinite' }} />
                        <CyberAvatar username={lobbyMode === 'host' ? session?.user?.user_metadata?.username : 'HOST'} size={120} />
                        {lobbyMode === 'host' && <div style={{ position: 'absolute', bottom: -5, right: -5, background: '#00ff44', color: '#000', fontSize: '0.75rem', fontWeight: 'bold', padding: '2px 6px', borderRadius: '4px', boxShadow: '0 0 10px #00ff44' }}>READY</div>}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--win)', letterSpacing: '2px' }}>SLOT 1 // HOST</div>
                        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: '#fff' }}>
                            {lobbyMode === 'host' ? session?.user?.user_metadata?.username : 'HOST SYSTEM'}
                        </div>
                    </div>
                 </div>

                 {/* CONNECTOR LINE */}
                 <div style={{ flex: 1, height: '2px', background: 'rgba(255,255,255,0.1)', position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', maxWidth: '200px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#000', border: `2px solid ${lobbySelectedMode === 'pvp' ? 'var(--win)' : '#bc13fe'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', boxShadow: `0 0 20px ${lobbySelectedMode === 'pvp' ? 'rgba(0,229,255,0.4)' : 'rgba(188,19,254,0.4)'}`, zIndex: 2 }}>
                        {lobbySelectedMode === 'pvp' ? '⚔️' : '🔗'}
                    </div>
                    {/* Animated Data Flow */}
                    <div style={{ position: 'absolute', top: -1, left: 0, height: '4px', width: '20px', background: 'var(--win)', filter: 'blur(2px)', animation: 'slideInRight 2s infinite linear' }} />
                 </div>

                 {/* SLOT 2: GUEST 1 */}
                 <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                    <div style={{ position: 'relative' }}>
                        <div style={{ position: 'absolute', inset: -10, border: `1px dashed ${(hostConnsRef.current.length >= 1 || lobbyMode === 'join') ? 'rgba(0,255,68,0.4)' : 'rgba(255,255,255,0.1)'}`, borderRadius: '50%', animation: 'spin-slow 15s linear infinite reverse' }} />
                        {(hostConnsRef.current.length >= 1 || lobbyMode === 'join') ? (
                           <CyberAvatar username={lobbyMode === 'join' ? session?.user?.user_metadata?.username : 'GUEST'} size={120} />
                        ) : (
                           <div style={{ width: 120, height: 120, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', border: '1px solid #333', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', color: '#333' }}>?</div>
                        )}
                        
                        {/* Ready Badge Logic for Slot 2 */}
                        {((lobbyMode === 'host' && lobbyClientReadies >= 1) || (lobbyMode === 'join' && lobbyClientReady)) && (
                            <div style={{ position: 'absolute', bottom: -5, right: -5, background: '#00ff44', color: '#000', fontSize: '0.75rem', fontWeight: 'bold', padding: '2px 6px', borderRadius: '4px', boxShadow: '0 0 10px #00ff44' }}>READY</div>
                        )}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div className="mono" style={{ fontSize: '0.75rem', color: '#888', letterSpacing: '2px' }}>SLOT 2 // GUEST</div>
                        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: (hostConnsRef.current.length >= 1 || lobbyMode === 'join') ? '#fff' : '#444' }}>
                            {lobbyMode === 'join' ? session?.user?.user_metadata?.username : (hostConnsRef.current.length >= 1 ? 'AGENT CONNECTED' : 'AWAITING LINK...')}
                        </div>
                    </div>
                 </div>

                 {/* SLOT 3: GUEST 2 (If 3P) */}
                 {squadSize === 3 && (
                   <>
                     {/* CONNECTOR LINE 2 */}
                     <div style={{ flex: 1, height: '2px', background: 'rgba(255,255,255,0.1)', position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', maxWidth: '200px' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#000', border: '2px solid var(--apex-pink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem', boxShadow: '0 0 20px rgba(255,0,127,0.4)', zIndex: 2 }}>
                            🔥
                        </div>
                        <div style={{ position: 'absolute', top: -1, left: 0, height: '4px', width: '20px', background: 'var(--apex-pink)', filter: 'blur(2px)', animation: 'slideInRight 2.5s infinite linear' }} />
                     </div>

                     <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                        <div style={{ position: 'relative' }}>
                            <div style={{ position: 'absolute', inset: -10, border: `1px dashed ${hostConnsRef.current.length >= 2 ? 'rgba(0,255,68,0.4)' : 'rgba(255,255,255,0.1)'}`, borderRadius: '50%', animation: 'spin-slow 15s linear infinite' }} />
                            {hostConnsRef.current.length >= 2 ? (
                               <CyberAvatar username="GUEST 2" size={120} />
                            ) : (
                               <div style={{ width: 120, height: 120, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', border: '1px solid #333', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2rem', color: '#333' }}>?</div>
                            )}
                            
                            {/* Ready Badge Logic for Slot 3 */}
                            {lobbyMode === 'host' && lobbyClientReadies >= 2 && (
                                <div style={{ position: 'absolute', bottom: -5, right: -5, background: '#00ff44', color: '#000', fontSize: '0.75rem', fontWeight: 'bold', padding: '2px 6px', borderRadius: '4px', boxShadow: '0 0 10px #00ff44' }}>READY</div>
                            )}
                        </div>
                        <div style={{ textAlign: 'center' }}>
                            <div className="mono" style={{ fontSize: '0.75rem', color: '#888', letterSpacing: '2px' }}>SLOT 3 // GUEST</div>
                            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.8rem', fontWeight: 900, color: hostConnsRef.current.length >= 2 ? '#fff' : '#444' }}>
                                {hostConnsRef.current.length >= 2 ? 'AGENT CONNECTED' : 'AWAITING LINK...'}
                            </div>
                        </div>
                     </div>
                   </>
                 )}
             </div>

             {/* SYNC STATUS & CONTROLS */}
             <div style={{ marginTop: '80px', display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', maxWidth: '600px', zIndex: 10 }}>
                 {!remoteDeck && lobbyMode === 'join' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                       <div className="mono" style={{ color: 'var(--win)', fontSize: '1rem', letterSpacing: '4px', animation: 'pulse 1s infinite' }}>SYNCING NEURAL ASSETS...</div>
                       <div style={{ width: '300px', height: '2px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
                          <div style={{ width: '50%', height: '100%', background: 'var(--win)', animation: 'slideInRight 1s infinite linear' }} />
                       </div>
                    </div>
                 ) : (
                    <>
                       {/* Control Buttons */}
                       {lobbyMode === 'host' ? (
                           <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                               {lobbySelectedMode === 'coop' && roguelikeRun && (
                                   <button className="menu-btn" style={{ borderColor: '#bc13fe', color: '#bc13fe', width: '100%', padding: '15px', background: 'rgba(188,19,254,0.05)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }} onClick={() => {
                                       playSound('click');
                                       // SOUVERÄNER HOST: Zwingt seinen Spielstand und Map-Pfad auf alle Clients vor dem Start
                                       const currentPath = JSON.parse(localStorage.getItem('aoc_path_' + roguelikeRun.seed) || '[]');
                                       broadcast({ type: 'SYNC_RUN_STATE', run: roguelikeRun, pathHistory: currentPath });
                                       broadcast({ type: 'LOBBY_START', mode: 'coop_resume' });
                                       setCurrentView('roguelikemap');
                                   }}>
                                       <span style={{ fontSize: '1.1rem', fontWeight: 'bold', letterSpacing: '2px' }}>▸ SQUAD RUN FORTSETZEN (SEKTOR {roguelikeRun.sector})</span>
                                       <span className="mono" style={{ fontSize: '0.75rem', color: '#888' }}>SIGNATUR: {lobbyMembers.join(' + ').toUpperCase()}</span>
                                   </button>
                               )}

                               {/* NEU: DIRECT SQUAD INVITES */}
                               <div style={{ width: '100%', background: 'rgba(0,0,0,0.6)', border: '1px solid #333', borderRadius: '8px', padding: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  <div className="mono" style={{ fontSize: '0.75rem', color: '#888', letterSpacing: '2px', textAlign: 'left' }}>▸ QUICK INVITE SQUAD</div>
                                  
                                  <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '5px' }}>
                                     {friends.length === 0 ? (
                                        <div className="mono" style={{ color: '#555', fontSize: '0.75rem', padding: '10px 0' }}>KEINE AGENTEN IN DEINER KONTAKTLISTE.</div>
                                     ) : (
                                        [...friends].sort((a, b) => (onlineUsers[a.id] ? -1 : 1)).map(f => {
                                           const isOnline = onlineUsers[f.id] === 'menu' || onlineUsers[f.id] === 'ingame';
                                           const isSent = sentLobbyInvites.has(f.id);
                                           
                                           return (
                                              <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255,255,255,0.03)', padding: '8px 15px', borderRadius: '6px', border: `1px solid ${isSent ? 'var(--win)' : '#333'}`, flexShrink: 0 }}>
                                                 <CyberAvatar username={f.username} size={30} />
                                                 <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left', minWidth: '90px' }}>
                                                    <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.1rem', color: isOnline ? '#fff' : '#888', fontWeight: 'bold' }}>{f.username}</span>
                                                    <span className="mono" style={{ fontSize: '0.75rem', color: isOnline ? '#00ff44' : '#555' }}>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                                                 </div>
                                                 <button 
                                                    onClick={async () => {
                                                       if (isSent) return;
                                                       playSound('click');
                                                       setSentLobbyInvites(prev => new Set(prev).add(f.id));
                                                       try {
                                                          await supabase.from('game_invites').insert({
                                                             sender_id: session.user.id,
                                                             receiver_id: f.id,
                                                             sender_name: session.user.user_metadata?.username || 'AGENT',
                                                             mode: lobbySelectedMode,
                                                             peer_id: myPeerId
                                                          });
                                                       } catch(e) {}
                                                    }}
                                                    style={{ 
                                                        marginLeft: '5px', 
                                                        background: isSent ? 'rgba(0,229,255,0.1)' : 'rgba(255,255,255,0.1)', 
                                                        border: `1px solid ${isSent ? 'var(--win)' : '#555'}`, 
                                                        color: isSent ? 'var(--win)' : '#ccc', 
                                                        padding: '4px 10px', fontSize: '0.75rem', 
                                                        fontFamily: "'IBM Plex Mono', monospace", 
                                                        cursor: isSent ? 'default' : 'pointer',
                                                        borderRadius: '4px', transition: '0.2s'
                                                    }}
                                                    onMouseEnter={e => { if(!isSent) { e.currentTarget.style.background = 'var(--win)'; e.currentTarget.style.color = '#000'; } }}
                                                    onMouseLeave={e => { if(!isSent) { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = '#ccc'; } }}
                                                 >
                                                    {isSent ? 'GESENDET ✓' : '+ INVITE'}
                                                 </button>
                                              </div>
                                           );
                                        })
                                     )}
                                  </div>
                               </div>

                               <button 
                                  className="space-action-btn" 
                                  disabled={lobbyClientReadies < (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1)} 
                                  onClick={() => {
                                      playSound('upgrade');
                                      setIsCoopMode(lobbySelectedMode === 'coop');
                                      if (lobbySelectedMode === 'coop') {
                                          if (roguelikeRun && !window.confirm('Einen neuen Run starten? Der aktuelle Fortschritt wird überschrieben.')) return;
                                          setRoguelikeRun(null);
                                          const hostAI = getAIDeck();
                                          const clientAI = getAIDeck();
                                          setCoopAIDecks({ myAI: hostAI, partnerAI: clientAI });
                                          broadcast({ type: 'COOP_INIT', hostDeck: prepareMyDeck(false), clientAI: clientAI, difficulty: difficulty });
                                          broadcast({ type: 'LOBBY_START', mode: 'coop' });
                                          beginCoopSetup();
                                      } else {
                                          const myDeck = prepareMyDeck(fairDuelMode);
                                          broadcast({ type: 'PVP_INIT', chars: myDeck.chars, effs: myDeck.effs, fairDuel: fairDuelMode });
                                          broadcast({ type: 'LOBBY_START', mode: 'pvp' });
                                          setCurrentView('match');
                                      }
                                  }} 
                                  style={{ 
                                      width: '100%', padding: '24px',
                                      opacity: lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? 1 : 0.4, 
                                      cursor: lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? 'pointer' : 'not-allowed',
                                      background: lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? 'rgba(0,255,68,0.15)' : 'rgba(0,0,0,0.5)',
                                      border: `2px solid ${lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? '#00ff44' : '#333'}`,
                                      color: lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? '#00ff44' : '#666',
                                      fontFamily: "'IBM Plex Mono', monospace", fontSize: '1.4rem', fontWeight: 900, letterSpacing: '4px',
                                      boxShadow: lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? '0 0 30px rgba(0,255,68,0.3)' : 'none',
                                      transition: 'all 0.3s'
                                  }}>
                                   {lobbyClientReadies >= (lobbySelectedMode === 'pvp' ? 1 : squadSize - 1) ? 'ENGAGE PROTOCOL ▸' : `AWAITING SQUAD (${lobbyClientReadies}/${lobbySelectedMode === 'pvp' ? 1 : squadSize - 1})`}
                               </button>
                           </div>
                       ) : (
                           <button 
                              className="space-action-btn" 
                              style={{ 
                                  width: '100%', padding: '24px',
                                  background: lobbyClientReady ? 'rgba(0,255,68,0.15)' : 'rgba(0,0,0,0.5)', 
                                  border: `2px solid ${lobbyClientReady ? '#00ff44' : '#888'}`, 
                                  color: lobbyClientReady ? '#00ff44' : '#ccc', 
                                  fontFamily: "'IBM Plex Mono', monospace", fontSize: '1.4rem', fontWeight: 900, letterSpacing: '4px',
                                  boxShadow: lobbyClientReady ? '0 0 30px rgba(0,255,68,0.3)' : 'none',
                                  transition: 'all 0.3s', cursor: 'pointer'
                              }} 
                              onClick={() => {
                                  playSound('click');
                                  const newReady = !lobbyClientReady;
                                  setLobbyClientReady(newReady);
                                  sendNetworkMessage(conn, { type: 'LOBBY_READY', ready: newReady }, username);
                                  if (newReady) {
                                      const freshDeck = prepareMyDeck();
                                      sendNetworkMessage(conn, { type: 'DECK_SYNC', chars: freshDeck.chars, effs: freshDeck.effs }, username);
                                  }
                              }}>
                               {lobbyClientReady ? '✓ BEREITSCHAFT BESTÄTIGT' : 'BEREIT MELDEN ▸'}
                           </button>
                       )}
                    </>
                 )}
             </div>
          </div>
        </div>
      )}

      {currentView === 'postmatch' && lastMatch && (
        <div className="screen active" style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '600px', padding: '50px', textAlign: 'center', borderColor: lastMatch.isWin ? 'var(--win)' : 'var(--lose)' }}>
            <h1 style={{ fontSize: '3rem', color: lastMatch.isWin ? 'var(--win)' : 'var(--lose)', letterSpacing: '4px' }}>
              {lastMatch.isWin ? 'MISSION ERFOLGREICH' : 'SYSTEMVERSAGEN'}
            </h1>
            <p style={{ fontSize: '1.2rem', color: '#ccc', margin: '30px 0' }}>"{lastMatch.news}"</p>
            <div className="mono" style={{ fontSize: '2.5rem', color: 'var(--ep)', fontWeight: 'bold', margin: '40px 0' }}>
              +{lastMatch.reward} CR
            </div>
            <button className="menu-btn btn-play modern-btn" onClick={() => conn ? setCurrentView('multiplayer') : setCurrentView('playhub')}>ZURÜCK ZUR ÜBERSICHT</button>
          </div>
        </div>
      )}

      {currentView === 'missions' && (() => {
        const isFreeCycleAvailable = (Date.now() - freeCycleUsedAt) >= 3600000;
        return (
        <div className="screen active" style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div className="game-title-small" style={{ fontSize: '2rem', marginBottom: '30px' }}>MISSIONEN</div>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '540px', padding: '30px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '30px' }}>
              {missions.map(m => (
                <div key={m.id} className="mission-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.5)', padding: '18px 20px', borderRadius: '6px', borderLeft: m.claimed ? '3px solid #555' : (m.progress >= m.target ? '3px solid var(--win)' : '3px solid var(--r-epi)') }}>
                   <div style={{ opacity: m.claimed ? 0.5 : 1, textAlign: 'left', flex: 1, minWidth: 0, paddingRight: '15px' }}>
                      <div style={{ fontSize: '1.05rem', color: '#fff', fontWeight: 'bold' }}>{m.desc}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginTop: '10px' }}>
                         <div className="mono" style={{ fontSize: '0.85rem', color: '#aaa', background: 'rgba(255,255,255,0.05)', padding: '3px 8px', borderRadius: '4px' }}>
                           {m.progress} / {m.target}
                         </div>
                         {!m.claimed && m.progress < m.target && (
                            <button 
                              onClick={() => cycleMission(m.id)}
                              style={{
                                background: 'transparent', 
                                border: `1px solid ${isFreeCycleAvailable ? 'rgba(0, 229, 255, 0.4)' : '#333'}`, 
                                borderRadius: '4px',
                                color: isFreeCycleAvailable ? 'var(--win)' : '#777',
                                padding: '4px 10px', 
                                fontSize: '0.75rem', 
                                cursor: 'pointer',
                                fontFamily: "'IBM Plex Mono', monospace", 
                                transition: 'all 0.2s',
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '6px',
                                boxShadow: isFreeCycleAvailable ? '0 0 10px rgba(0, 229, 255, 0.1)' : 'none'
                              }}
                              onMouseEnter={(e) => { 
                                  e.currentTarget.style.background = isFreeCycleAvailable ? 'rgba(0, 229, 255, 0.1)' : 'rgba(255, 255, 255, 0.05)'; 
                                  e.currentTarget.style.color = '#fff'; 
                                  e.currentTarget.style.borderColor = isFreeCycleAvailable ? 'var(--win)' : '#666'; 
                              }}
                              onMouseLeave={(e) => { 
                                  e.currentTarget.style.background = 'transparent'; 
                                  e.currentTarget.style.color = isFreeCycleAvailable ? 'var(--win)' : '#777'; 
                                  e.currentTarget.style.borderColor = isFreeCycleAvailable ? 'rgba(0, 229, 255, 0.4)' : '#333'; 
                              }}
                            >
                              <span style={{ fontSize: '0.8rem' }}>↻</span> {isFreeCycleAvailable ? 'FREE REROLL' : 'REROLL (50 CR)'}
                            </button>
                         )}
                      </div>
                   </div>
                   <div style={{ flexShrink: 0, whiteSpace: 'nowrap', textAlign: 'right' }}>
                     {!m.claimed && m.progress >= m.target ? (
                        <button className="btn-info" style={{ borderColor: 'var(--win)', color: 'var(--win)', padding: '10px 18px', fontSize: '0.85rem', background: 'rgba(0,229,255,0.1)' }} onClick={(e) => claimMission(m.id, e)}>CLAIM +{m.reward}</button>
                     ) : (
                        <div className="mono" style={{ color: m.claimed ? '#555' : 'var(--ep)', fontSize: '1.2rem', fontWeight: 'bold' }}>{m.claimed ? 'CLAIMED' : `+${m.reward} CR`}</div>
                     )}
                   </div>
                </div>
              ))}
            </div>
            <button className="menu-btn" style={{ borderColor: '#444', color: '#888' }} onClick={() => navigation.back()}>ZURÜCK</button>
          </div>
        </div>
        );
      })()}

      {currentView === 'stats' && (
        <div className="screen active" style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div className="game-title-small" style={{ fontSize: '2rem', marginBottom: '30px' }}>STATISTIK</div>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '600px', padding: '40px' }}>
             <div className="stats-dashboard-grid">
                <div className="stat-pod" style={{ '--pod-color': 'var(--win)' }}>
                  <div className="stat-pod-title">ERFOLGREICHE MISSIONEN</div>
                  <div className="stat-pod-val">{stats.wins}</div>
                </div>
                <div className="stat-pod" style={{ '--pod-color': 'var(--lose)' }}>
                  <div className="stat-pod-title">SYSTEMVERSAGEN</div>
                  <div className="stat-pod-val">{stats.losses}</div>
                </div>
                <div className="stat-pod stat-pod-wide" style={{ '--pod-color': 'var(--ep)' }}>
                  <div className="stat-pod-title">GLOBALE SIEGRATE</div>
                  <div className="stat-pod-val">{stats.wins + stats.losses > 0 ? Math.round((stats.wins / (stats.wins + stats.losses))*100) : 0}%</div>
                  <div className="stat-progress-bg">
                    <div className="stat-progress-fill" style={{ width: `${stats.wins + stats.losses > 0 ? Math.round((stats.wins / (stats.wins + stats.losses))*100) : 0}%`, background: 'var(--ep)' }}></div>
                  </div>
                </div>
                <div className="stat-pod" style={{ '--pod-color': 'var(--apex-pink)' }}>
                  <div className="stat-pod-title">ARCHITECTS ELIMINIERT</div>
                  <div className="stat-pod-val">{stats.bossDefeats || 0}</div>
                </div>
                <div className="stat-pod" style={{ '--pod-color': '#fff' }}>
                  <div className="stat-pod-title">DATACACHES DECRYPTED</div>
                  <div className="stat-pod-val">{stats.packsOpened || 0}</div>
                </div>
             </div>
             <button className="menu-btn" style={{ borderColor: '#444', color: '#888' }} onClick={() => navigation.back()}>ZURÜCK</button>
          </div>
        </div>
      )}
      {currentView === 'leaderboard' && (
        <div style={{ width: '100%', height: '100%' }}>
           <Leaderboard credits={credits} username={session?.user?.user_metadata?.username} onOpenShop={() => setCurrentView('market')} onBack={() => navigation.back()} />
        </div>
      )}
      {currentView === 'lexicon' && (
        <div className="screen active lex-screen" style={{ display: 'block', padding: '0 30px 30px 30px', overflowY: 'auto' }}>

          {/* Sticky Top-Bar mit integriertem HUD */}
          <div className="top-bar" style={{ position: 'sticky', top: 0, zIndex: 100, background: 'rgba(5, 5, 8, 0.95)', padding: '20px 0 20px 0', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            
            {/* LINKE SEITE: Archiv-Tabs & Suche */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', gap: '30px', alignItems: 'center' }}>
                <div 
                  className="game-title-small" 
                  style={{ cursor: 'pointer', opacity: lexFaction !== 'EFFECTS' ? 1 : 0.4, transition: '0.2s', margin: 0 }}
                  onClick={(e) => { e.nativeEvent.stopImmediatePropagation(); playSound('click'); setLexFaction('ALL'); }}
                >
                  AGENTEN
                </div>
                <div 
                  className="game-title-small" 
                  style={{ cursor: 'pointer', opacity: lexFaction === 'EFFECTS' ? 1 : 0.4, transition: '0.2s', color: 'var(--eff-col)', textShadow: lexFaction === 'EFFECTS' ? '0 0 10px var(--eff-col)' : 'none', margin: 0 }}
                  onClick={(e) => { e.nativeEvent.stopImmediatePropagation(); playSound('click'); setLexFaction('EFFECTS'); }}
                >
                  TAKTIKEN
                </div>
              </div>
              
              <div className="lex-top-controls" style={{ display: 'flex', gap: '15px' }}>
                <input type="text" placeholder="Suche..." value={lexSearch} onChange={e => setLexSearch(e.target.value)} className="mono" style={{ padding: '8px', background: '#000', border: '1px solid #444', color: '#fff' }} />
                
                {lexFaction !== 'EFFECTS' && (
                  <select value={lexFaction} onChange={e => setLexFaction(e.target.value)} className="mono" style={{ padding: '8px', background: '#000', border: '1px solid #444', color: '#fff' }}>
                    <option value="ALL">ALLE</option>
                    <option value="OWNED">IN BESITZ</option>
                    <option value="UNOWNED">NICHT IN BESITZ</option>
                    <option disabled>──────────────</option>
                    {allFactions.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                )}
              </div>
            </div>

            {/* RECHTE SEITE: Das globale HUD */}
            <div style={{ display: 'flex', filter: 'drop-shadow(0 0 10px rgba(0,0,0,0.5))', marginTop: '5px' }}>
              <div className="hud-status-module funds" onClick={() => { playSound('click'); setCurrentView('market'); }} title="Shop öffnen" style={{ cursor: 'pointer', transition: '0.3s' }}>
                <span className="hud-label">CREDITS</span>
                <span className="hud-value">{credits ?? 0}</span>
              </div>
              <div className="hud-status-module agent" style={{ borderColor: 'rgba(0, 229, 255, 0.2)', color: 'var(--win)', marginLeft: '-5px', clipPath: 'none' }}>
                <span className="hud-label" style={{ color: 'var(--win)' }}>SYS.ID</span>
                <span className="hud-value" style={{ fontSize: '1.1rem', textTransform: 'uppercase' }}>{session?.user?.user_metadata?.username || 'UNKNOWN'}</span>
              </div>
              <div className="hud-status-module agent" onClick={() => { playSound('click'); navigation.back(); }} style={{ borderColor: 'var(--lose)', color: 'var(--lose)', borderRight: 'none', clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', paddingRight: '20px', marginLeft: '-5px', cursor: 'pointer' }}>
                <span className="hud-label" style={{ color: 'var(--lose)' }}>STATUS</span>
                <span className="hud-value" style={{ fontSize: '0.9rem' }}>EXIT</span>
              </div>
            </div>

          </div>
          <div className="card-grid" style={{ paddingBottom: '120px' }}>
            {[...cardsData.characters, ...(cardsData.effects || [])]
              .filter(c => {
                 const matchSearch = (c.name || '').toLowerCase().includes(lexSearch.toLowerCase());
                 const isEffect = c.type === 'effect' || c.buff !== undefined;
                 const isOwned = inventory.some(inv => inv.name === c.name);
                 
                 let matchFaction = false;
                 // Trennt Agenten und Effekte strikt voneinander
                 if (lexFaction === 'EFFECTS') matchFaction = isEffect;
                 else if (lexFaction === 'ALL') matchFaction = !isEffect;
                 else if (lexFaction === 'OWNED') matchFaction = !isEffect && isOwned;
                 else if (lexFaction === 'UNOWNED') matchFaction = !isEffect && !isOwned;
                 else {
                     // FIX: Array-sicherer Filter für Dual-Fraktionskarten
                     const cardFacs = Array.isArray(c.faction) ? c.faction : (c.faction ? [c.faction] : []);
                     matchFaction = cardFacs.includes(lexFaction) && !isEffect;
                 }
                 
                 return matchSearch && matchFaction;
              })
              .sort((a,b) => (b.gti || 0) - (a.gti || 0))
              .map((c, i) => {
                const isOwned = inventory.some(inv => inv.name === c.name);
                return (
                  <div key={i} className={`card-grid-cell ${!isOwned ? 'card-unowned' : ''}`}>
                    <Card card={c} context="lexicon" />
                  </div>
                );
              })
            }
          </div>
        </div>
      )}

      {/* --- DER MARKET MIT DEM REWARD_PACKS UPDATE --- */}
      {currentView === 'market' && ( 
        <Market 
          credits={credits} 
          username={session?.user?.user_metadata?.username}
          setCredits={setCredits} 
          inventory={inventory} 
          setInventory={setInventory} 
          onBack={() => navigation.back()}
          onShowRules={() => { playSound('click'); openGameHelp({ section: 'Kampf' }); }} 
          onPackBought={() => { handleMissionProgress('buy_pack', 1); handleStatUpdate('packsOpened', 1); }} 
          onCreditGain={handleCreditGain} 
          rewardPacks={rewardPacks}
          setRewardPacks={setRewardPacks}
        /> 
      )}
      
      {currentView === 'inventory' && ( <Inventory credits={credits} username={session?.user?.user_metadata?.username} inventory={inventory} setInventory={setInventory} decks={decks} setDecks={setDecks} allFactions={allFactions} onBack={() => navigation.back()} onOpenShop={() => setCurrentView('market')} onClearNew={clearNewStatus} onCreditGain={handleCreditGain} onMissionAction={(type, amount) => { handleMissionProgress(type, amount); if (type === 'upgrade') handleStatUpdate('upgradesDone', amount); }} /> )}

      {currentView === 'menu' && (
        <div className="command-center-layout spotlight-menu">
          <div className="version-tag">
            BUILD_REV: {APP_VERSION}
          </div>
          
          {/* VIEWPORT FRAMING (Die Fadenkreuze in den Ecken) */}
          {!isMobile && (
            <>
              <div className="hud-bracket tl"></div>
              <div className="hud-bracket bl"></div>
              <div className="hud-bracket br"></div>
            </>
          )}
          
          {/* UPLINK INDICATOR (Oben Links) */}
          {!isMobile && (
            <div className="rec-indicator">
              <div className="rec-dot"></div>
              <span>REC // UPLINK SECURE</span>
            </div>
          )}



          {/* DEV MODE TRIGGER (Versteckt Unten Links) */}

          
          <div className="dev-mode-trigger" onClick={() => setShowDevMode(!showDevMode)}>
            <div 
              className="mono" 
              style={{
                color: 'var(--text-dim, #888)', 
                fontSize: '0.75rem', 
                letterSpacing: '2px', 
                marginBottom: '6px', 
                opacity: 0.6,
                textShadow: '0 0 5px rgba(255,255,255,0.2)'
              }}
            >
                SYS.VER // {APP_VERSION}
              </div>
            &gt;_ DEV.MODE
          </div>

          {/* DAS VERSTECKTE ADMIN PANEL */}
          {showDevMode && isAdmin && (
            <div className="dev-panel" style={{ width: '320px' }}>
              <div className="dev-panel-header">
                <span>SYSTEM_OVERRIDE // DEV</span>
                <button className="dev-panel-close" onClick={() => setShowDevMode(false)}>[ X ]</button>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                 <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                       <span className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)' }}>PLAYER HP ({normalPlayerHp})</span>
                       <button onClick={() => setNormalPlayerHp(120)} style={{ background: 'transparent', border: '1px solid #555', color: '#888', fontSize: '0.75rem', padding: '2px 6px', cursor: 'pointer' }}>RESET</button>
                    </div>
                     <input type="range" min="60" max="500" step="10" value={normalPlayerHp} onChange={(e) => setNormalPlayerHp(parseInt(e.target.value))} style={{ width: '100%', accentColor: '#ff0055' }} />
                 </div>

                 <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                       <span className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)' }}>ENEMY HP ({normalEnemyHp})</span>
                       <button onClick={() => setNormalEnemyHp(120)} style={{ background: 'transparent', border: '1px solid #555', color: '#888', fontSize: '0.75rem', padding: '2px 6px', cursor: 'pointer' }}>RESET</button>
                    </div>
                     <input type="range" min="60" max="500" step="10" value={normalEnemyHp} onChange={(e) => setNormalEnemyHp(parseInt(e.target.value))} style={{ width: '100%', accentColor: '#ff0055' }} />
                 </div>
              </div>
            </div>
          )}

          {/* HEADER: HUD STATUS BAR (Das neue cleane Top-Right) */}
          <div className="hud-status-container" style={isMobile ? { position: 'relative', top: '0', right: '0', width: '100%', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '20px', gap: '5px' } : {}}>
            <div className="hud-status-module funds" onClick={() => { playSound('click'); setCurrentView('market'); }} title="Shop öffnen">
              <span className="hud-label">CREDITS</span>
              <span className="hud-value">{credits}</span>
            </div>

            {/* NEU: INCOMING NEURAL LINK (GAME INVITE) INLINE IM HUD */}
            {incomingInvite && (
              <div 
                className="hud-status-module" 
                style={{ 
                  borderColor: 'var(--win)', 
                  background: 'rgba(0,0,0,0.9)', 
                  padding: '0 10px 0 15px', 
                  marginLeft: '-5px', 
                  clipPath: 'none', 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '12px',
                  boxShadow: `0 0 15px rgba(0,229,255,0.4)`
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span className="hud-label" style={{ color: 'var(--win)', animation: 'pulse 1s infinite' }}>
                    LINK INVITE
                  </span>
                  <span className="hud-value mono" style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>{incomingInvite.sender_name}</span>
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button onClick={async () => {
                      playSound('click');
                      const inv = incomingInvite;
                      setIncomingInvite(null);
                      await supabase.from('game_invites').update({ status: 'declined' }).eq('id', inv.id);
                  }} style={{ background: 'transparent', border: '1px solid var(--lose)', color: 'var(--lose)', padding: '2px 6px', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace", fontSize: '0.75rem', transition: '0.2s' }} onMouseEnter={e=>e.currentTarget.style.background='rgba(255,0,50,0.2)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>✕</button>
                  
                  <button onClick={async () => {
                      playSound('upgrade');
                      const inv = incomingInvite;
                      setIncomingInvite(null);
                      await supabase.from('game_invites').update({ status: 'accepted' }).eq('id', inv.id);
                      
                      setLobbyMode('join');
                      setRemotePeerId(inv.peer_id);
                      setLobbyClientReady(false); // NEU: Reset ready state
                      const readyDeck = prepareMyDeck();
                      
                      // FIX: Automatischer Sprung in die Lobby
                      setCurrentView('multiplayer');
                      setIncomingTransmission({ sender: 'SYSTEM', text: 'VERBINDUNG HERGESTELLT. LOBBY BEREIT.' });
                      
                      const newPeer = new Peer();
                      setPeer(newPeer);
                      newPeer.on('open', () => {
                          const connection = newPeer.connect(inv.peer_id);
                          connection.on('open', () => {
                              setConn(connection);
                              sendNetworkMessage(connection, { type: 'DECK_SYNC', chars: readyDeck.chars, effs: readyDeck.effs }, username);
                          });
                          connection.on('data', (data) => {
                               data = validateNetworkMessage(data);
                               if (!data) return;
                              if (data.type === 'LOBBY_START') {
                                  setIsCoopMode(data.mode.startsWith('coop'));
                                  if (data.mode === 'coop') {
                                      setRoguelikeRun(null);
                                      beginCoopSetup();
                                  } else if (data.mode === 'coop_resume') {
                                      setCurrentView('roguelikemap');
                                  } else {
                                      setCurrentView('match');
                                  }
                              } else if (data.type === 'COOP_INIT') {
                                  setIsCoopMode(true);
                                  setRemoteDeck(data.hostDeck);
                                  setCoopAIDecks({ myAI: data.clientAI });
                                  setDifficulty(data.difficulty);
                              } else if (data.type === 'PVP_INIT') {
                                  setIsCoopMode(false);
                                  setFairDuelMode(data.fairDuel !== false);
                                  setRemoteDeck({ chars: data.chars, effs: data.effs });
                              } else if (data.type === 'DECK_SYNC') {
                                  setRemoteDeck({ chars: data.chars, effs: data.effs });
                                  if (data.username) {
                                      setLobbyMembers(prev => {
                                          const next = [...new Set([...prev, data.username])];
                                          updateRunContextForSquad(next);
                                          // Der Host verteilt die komplette Squad-Liste an alle Clients, damit jeder dieselbe Signatur berechnet!
                                          if (lobbyModeRef.current === 'host') {
                                              hostConnsRef.current.forEach(c => sendNetworkMessage(c, { type: 'SQUAD_MEMBERS_SYNC', members: next }, username));
                                          }
                                          return next;
                                      });
                                  }
                              } else if (data.type === 'SQUAD_MEMBERS_SYNC') {
                                  setLobbyMembers(data.members);
                                  updateRunContextForSquad(data.members);
                              } else if (data.type === 'LOBBY_MODE_UPDATE') {
                                  // 100% Bulletproof: Speichere Status pro eindeutiger Peer-ID
                                  hostLobbyReadiesRef.current[connection.peer] = data.ready;
                                  const readyCount = Object.values(hostLobbyReadiesRef.current).filter(Boolean).length;
                                  setLobbyClientReadies(readyCount);
                                  
                                  // Sende den exakten Count direkt an ALLE Clients
                                  hostConnsRef.current.forEach(c => { 
                                      sendNetworkMessage(c, { type: 'LOBBY_READY_COUNT', count: readyCount }, username);
                                  });
                              } else if (data.type === 'START_RL_MATCH') {
                                  setRoguelikeMatchData(data.aiData);
                                  setCurrentView('match');
                              } else if (data.type === 'START_RL_EVENT') {
                                  setRoguelikeEventData(data.nodeObj);
                                  setCurrentView('roguelikeevent');
                              } else if (data.type === 'SYNC_RUN_STATE') {
                                  // FIX: Übernehme den Master-Run UND den abgelaufenen Pfad auf der Karte
                                  setRoguelikeRun(data.run);
                                  if (data.pathHistory && data.run.seed) {
                                      localStorage.setItem('aoc_path_' + data.run.seed, JSON.stringify(data.pathHistory));
                                      setSquadMsg({ type: 'PATH_SYNC', path: data.pathHistory, _ts: Date.now() });
                                  }
                              } else if (data.type === 'SYNC_RUN_PARAMS') {
                                  setRoguelikeRun(prev => prev ? { ...prev, currentHP: data.hp, sector: data.sector, node: data.node, seed: data.seed } : prev);
                              } else if (data.type === 'NAV_TO') {
                                  setCurrentView(data.view);
                              } else if (data.type === 'CLIENT_SQUAD_READY') {
                                  // BULLETPROOF: Deck fest an die Peer-ID knüpfen!
                                  hostSquadReadiesRef.current[connection.peer] = data.payload;
                                  setClientSquadReadies(Object.values(hostSquadReadiesRef.current));
                              } else if (data.type === 'CHAT_MESSAGE') {
                                  handleIncomingChat(data.payload);
                              } else if (data.type === 'TRIGGER_FREE_ENCRYPTED') {
                                  playSound('upgrade');
                                  setRoguelikeMatchData({ node: data.nodeObj, difficulty: 4, initialAHP: 500 });
                                  setTimeout(() => {
                                      handleRoguelikeEndGame({
                                          isWin: true,
                                          sarcasmNews: { text: "UNBEKANNTE SIGNATUR ENTSCHLÜSSELT... ES IST EIN VERLASSENER CACHE!" },
                                          remainingHP: roguelikeRun.currentHP,
                                          matchData: { dmgDealt: 0, dmgTaken: 0, highestCrit: 0 }
                                      });
                                  }, 100);
                              }
                          });
                          connection.on('close', () => { 
                              if (currentView !== 'postmatch') { 
                                disconnectPeer(); 
                                setCurrentView('menu');
                                setConfirmDialog({ message: "VERBINDUNG GETRENNT.", onConfirm: () => {} });
                              }
                          });
                      });
                  }} style={{ background: 'transparent', border: '1px solid #00ff44', color: '#00ff44', padding: '2px 6px', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace", fontSize: '0.75rem', transition: '0.2s' }} onMouseEnter={e=>e.currentTarget.style.background='rgba(0,255,100,0.2)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>✓</button>
                </div>
              </div>
            )}
            
            {/* INCOMING TRANSMISSION */}
            {incomingTransmission && !isSidebarOpen && (
              <div 
                className="hud-status-module" 
                onClick={() => { playSound('click'); setIncomingTransmission(null); openNetworkOverlay(); }}
                style={{ borderColor: 'var(--win)', background: 'rgba(0,229,255,0.15)', padding: '0 15px', marginLeft: '-5px', clipPath: 'none', cursor: 'pointer', boxShadow: '0 0 15px rgba(0,229,255,0.4)' }}
              >
                <span className="hud-label" style={{ color: 'var(--win)', animation: 'pulse 0.8s infinite' }}>INCOMING</span>
                <span className="hud-value mono" style={{ fontSize: '0.75rem' }}>{incomingTransmission.sender.toUpperCase()}: {incomingTransmission.text.substring(0, 15)}...</span>
              </div>
            )}

            {/* NEURAL LINK STATUS (INTERAKTIV) */}
            {conn && (
              <div 
                className="hud-status-module" 
                onClick={() => {
                  playSound('click');
                  setCurrentView('multiplayer');
                }}
                style={{ 
                  borderColor: lobbySelectedMode === 'coop' ? '#bc13fe' : 'var(--win)', 
                  background: 'rgba(0,0,0,0.8)', 
                  padding: '0 15px', 
                  marginLeft: '-5px', 
                  clipPath: 'none',
                  cursor: 'pointer' 
                }}
              >
                <span className="hud-label" style={{ color: lobbySelectedMode === 'coop' ? '#bc13fe' : 'var(--win)' }}>LINK</span>
                <span className="hud-value" style={{ fontSize: '0.75rem', animation: 'pulse 1.5s infinite' }}>LOBBY</span>
              </div>
            )}

            {/* AGENT MODULE */}
            <div className="hud-status-module agent" onClick={() => { playSound('click'); openNetworkOverlay(); }} title="Ghost Network" style={{ paddingRight: isCoopMode ? '10px' : '20px', clipPath: 'none', marginLeft: '-5px' }}>
              <span className="hud-label">SYS.ID</span>
              <span className="hud-value">{session?.user?.user_metadata?.username || 'UNKNOWN'}</span>
            </div>
            
            {/* NEUES SETTINGS MODUL (Nahtlos ins HUD integriert) */}
            <div className="hud-status-module" onClick={() => { playSound('click'); openSettingsOverlay(); }} title="System Settings"
              style={{ borderLeft: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', transition: '0.2s', clipPath: 'polygon(0 0, 100% 0, calc(100% - 15px) 100%, 0 100%)', paddingRight: '30px', paddingLeft: '15px', marginLeft: '-5px', color: 'rgba(255,255,255,0.4)' }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--win)'; e.currentTarget.style.background = 'rgba(0,229,255,0.1)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; e.currentTarget.style.background = 'rgba(10, 10, 15, 0.85)'; }}
            >
              <Settings size={18} />
            </div>
          </div>

          <div className="spotlight-art" aria-hidden="true">
            <img
              src={menuBackdropSrc}
              alt=""
              onError={handleMenuBackdropError}
            />
          </div>
          <div className="spotlight-scrim" aria-hidden="true" />

          <div className="spotlight-brand" aria-label="Architects of Chaos">
            <span>AOC</span>
            <strong>ARCHITECTS OF CHAOS</strong>
          </div>

          <main className="spotlight-copy">
            <div className="spotlight-kicker">{preferredRun ? 'RUN AKTIV' : 'ROGUE-LITE'}</div>
            <h1>GHOST <span>NODE</span></h1>
            <button className="spotlight-primary" onClick={handleMainAction}>
              {mainActionLabel} <span aria-hidden="true">→</span>
            </button>
            <button className="spotlight-all-modes" onClick={() => setCurrentView('playhub')}>ALLE MODI</button>
          </main>
        </div>
      )}

      {/* SYSTEM OVERRIDES SCREEN */}
      {currentView === 'overrides' && (
         <div style={{ width: '100%', height: '100%' }}>
            <SystemOverrides credits={credits} username={session?.user?.user_metadata?.username} onOpenShop={() => setCurrentView('market')} metaStats={metaStats} onBack={() => navigation.back()} onClaim={claimOverride} />
         </div>
      )}

      {/* GHOST NETWORK SIDEBAR (Phase 4) */}
      <GhostNetwork 
         session={session} 
         isOpen={isSidebarOpen}
         onClose={closeNetworkOverlay}
         conn={conn}
         chatMessages={chatMessages}
         onSendMessage={sendChatMessage}
         onInvite={(targetId, mode) => { 
           if (conn) {
             closeNetworkOverlay();
             setConfirmDialog({ 
               message: "ABBRUCH: EIN AKTIVER NEURAL LINK IST BEREITS ETABLIERT.", 
               onConfirm: () => {} 
             });
             return;
           }
           closeNetworkOverlay();
           startHosting(mode, targetId); 
         }}
         onLogout={handleLogout}
         metaStats={metaStats}
         onlineUsers={onlineUsers}
         onDisconnect={disconnectPeer}
      />

      {/* SIGNAL INTERCEPT TOAST (Friend Requests) */}
      {toastRequest && (
        <div style={{ position: 'fixed', bottom: '24px', right: '24px', zIndex: 99999, display: 'flex', alignItems: 'center', gap: '15px', padding: '15px 20px', background: 'rgba(5, 5, 8, 0.95)', border: '1px solid #00ff88', borderLeft: '4px solid #00ff88', boxShadow: '0 0 20px rgba(0,255,136,0.2)', pointerEvents: 'all', animation: 'slideInRight 0.3s ease-out' }}>
           <div>
              <div className="mono" style={{ fontSize: '0.75rem', color: '#00ff88', letterSpacing: '2px', marginBottom: '4px' }}>[SIGNAL INTERCEPTED]</div>
              <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '1.1rem', color: '#fff' }}>Agent <b style={{color: '#00ff88'}}>{toastRequest.username}</b> sucht Kontakt.</div>
           </div>
           <div style={{ display: 'flex', gap: '5px' }}>
              <button onClick={async () => { playSound('upgrade'); await supabase.from('friendships').update({ status: 'accepted' }).eq('id', toastRequest.id); setToastRequest(null); }} style={{ background: 'rgba(0,255,136,0.1)', border: '1px solid #00ff88', color: '#00ff88', padding: '6px 12px', fontSize: '0.75rem', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace" }}>ACCEPT</button>
              <button onClick={() => { playSound('click'); setToastRequest(null); }} style={{ background: 'transparent', border: '1px solid #555', color: '#888', padding: '6px 12px', fontSize: '0.75rem', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace" }}>IGNORE</button>
           </div>
        </div>
      )}

      {/* PASSIVE HOSTING STATUS INDICATOR — dezenter Floating Button, kein blockierendes Fenster */}
      {pendingOutgoingInvite && (
        <div style={{
          position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
          zIndex: 99998, display: 'flex', alignItems: 'center', gap: '12px',
          padding: '12px 20px',
          background: 'rgba(4, 2, 14, 0.92)',
          border: `1px solid ${pendingOutgoingInvite.mode === 'coop' ? 'var(--apex-pink)' : 'var(--win)'}`,
          borderLeft: `3px solid ${pendingOutgoingInvite.mode === 'coop' ? 'var(--apex-pink)' : 'var(--win)'}`,
          backdropFilter: 'blur(12px)',
          boxShadow: `0 0 24px ${pendingOutgoingInvite.mode === 'coop' ? 'rgba(255,0,127,0.2)' : 'rgba(0,229,255,0.2)'}`,
          pointerEvents: 'all',
        }}>
          <span style={{ fontSize: '1.1rem', animation: 'pulse 1.2s infinite' }}>📡</span>
          <span className="mono" style={{
            fontSize: '0.75rem', letterSpacing: '2px',
            color: pendingOutgoingInvite.mode === 'coop' ? 'var(--apex-pink)' : 'var(--win)',
          }}>
            WARTE AUF PARTNER...
          </span>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', letterSpacing: '1px' }}>
            {pendingOutgoingInvite.mode === 'coop' ? 'CO-OP' : '1V1'}
          </span>
          <button
            onClick={() => { disconnectPeer(); setPendingOutgoingInvite(null); playSound('click'); }}
            style={{
              marginLeft: '8px', padding: '4px 10px',
              background: 'rgba(255,0,50,0.1)', border: '1px solid var(--lose)',
              color: 'var(--lose)', fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '0.75rem', letterSpacing: '2px', cursor: 'pointer',
            }}
          >
            ✕ ABBRECHEN
          </button>
        </div>
      )}

      

      {/* Das alte Fullscreen Invite Modal wurde ins HUD-Top-Menu verschoben */}

      {/* GLOBAL SETTINGS MODAL */}
      {showSettings && (
        <Dialog title="Einstellungen" ariaLabel="Einstellungen" onClose={closeSettingsOverlay}>
          <div className="editorial-settings">
            <label>
              <span><b>Soundeffekte</b><strong>{volSFX}%</strong></span>
              <input type="range" min="0" max="100" value={volSFX} onChange={(event) => setSFXVol(parseInt(event.target.value))} />
            </label>
            <label>
              <span><b>Musik</b><strong>{volMusic}%</strong></span>
              <input type="range" min="0" max="100" value={volMusic} onChange={(event) => setMusicVol(parseInt(event.target.value))} />
            </label>
            <div className="editorial-settings__actions">
              <Button onClick={() => { resetGameHints(); playSound('click'); }}>Hinweise zurücksetzen</Button>
              <Button onClick={() => {
                setMetaStats(prev => withOnboarding(prev, { status: 'prologue', step: 0 }));
                closeSettingsOverlay();
                navigation.navigate({ area: 'play', screen: 'prologue' });
              }}>Prolog erneut spielen</Button>
              <Button onClick={() => {
                playSound('click');
                closeSettingsOverlay();
                setConfirmDialog({ message: 'Möchtest du dich abmelden?', onConfirm: () => { supabase.auth.signOut(); closeSettingsOverlay(); } });
              }}>Abmelden</Button>
              <Button variant="danger" onClick={() => {
                playSound('click');
                closeSettingsOverlay();
                setConfirmDialog({ message: 'Möchtest du das Spiel beenden?', onConfirm: () => window.close() });
              }}>Spiel beenden</Button>
            </div>
          </div>
        </Dialog>
      )}

      {/* NATIVE SYSTEM WARNING DIALOG */}
      {confirmDialog && (
        <Dialog
          title="Bitte bestätigen"
          ariaLabel="Bestätigung"
          onClose={closeConfirmDialog}
          actions={(
            <>
              <Button onClick={() => { playSound('click'); setConfirmDialog(null); }}>Abbrechen</Button>
              <Button variant="danger" onClick={() => { playSound('upgrade'); confirmDialog.onConfirm(); setConfirmDialog(null); }}>Bestätigen</Button>
            </>
          )}
        >
          <p>{confirmDialog.message}</p>
        </Dialog>
      )}

      {/* GLOBALES NEWS TICKER (Sichtbar und durchlaufend in allen Hub-Menüs) */}
      {['inventory', 'market', 'missions', 'lexicon', 'overrides', 'leaderboard', 'stats'].includes(currentView) && (
        <NewsTicker characters={cardsData.characters} />
      )}

      </Suspense>
    </div>
  );
}
