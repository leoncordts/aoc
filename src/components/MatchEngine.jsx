// src/components/MatchEngine.jsx
import React, { useState, useEffect, useMemo } from 'react';
import ClashRecap from './ClashRecap';
import Card, { CAT_CONFIG, getRarityClass, getFactionIcon } from './Card';
import cardsData from '../data/cards.json'; // NEU: Import für den Random-Pool
import {
  ACTION_COSTS,
  advanceCrisisState,
  MAX_ENERGY,
  RECOVER_TOTAL_ENERGY,
  STARTING_ENERGY,
  TACTIC_RECYCLE_COST,
  calculateCombatValue,
  collectPassiveBuffs,
  createCrisisPlan,
  getActionCost,
  getAIBestMove,
  getSarcasticNews,
  getAIDefenseAction,
  getAIDefenseCardIndex,
  getAIAttackAction,
  getEnergyAfterPhase,
  getTacticBonus,
  getTacticStat,
  isCrisisVolatile,
  resolveClashDamage,
} from '../logic/gameLogic';
import { createSeededRandom } from '../logic/random';
import { explainClashDamage, getClashDamageBreakdown, getClashDamageSteps } from '../logic/combatEngine';
import { playSound } from '../logic/audio';
import { sendNetworkMessage } from '../logic/networkProtocol';
import { Settings, Shield, Sword } from 'lucide-react';
import { getTermDefinition, STAT_META } from '../logic/gameTerms';
import { getCrisisActionCost, getCrisisAdjustedValue, getCrisisEventForStat, isCrisisStatLocked } from '../logic/crisisEngine.js';
import RichGameText from '../ui/RichGameText';
import PhoneBattleCard, { PhoneHand } from './PhoneBattleCards';
import { cardArtUrl, prepareArt } from '../logic/cardArt';
import './MatchEngineEditorial.css';
import './PhoneRun.css';


function shuffle(array, random) {
  if (typeof random !== 'function') throw new Error('Combat shuffle requires a seeded random source.');
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getActiveFactionIds(deck) {
  const counts = {};
  (deck || []).forEach(card => {
    if (!card?.faction || card.type === 'effect') return;
    const factions = Array.isArray(card.faction)
      ? card.faction
      : (typeof card.faction === 'string' ? card.faction.split(',').map(faction => faction.trim()) : [card.faction]);
    factions.forEach(faction => {
      const factionId = String(faction).trim().toUpperCase();
      counts[factionId] = (counts[factionId] || 0) + 1;
    });
  });
  return Object.keys(counts).filter(faction => counts[faction] >= 3);
}

// Maps a card to its thematic rarity color
function getRarityColor(card) {
  if (card?.type === 'apex')   return 'var(--apex-pink)';
  if (card?.type === 'legacy') return '#b8860b';
  const cls = getRarityClass(card?.gti ?? 0);
  if (cls === 'rarity-legendary') return 'var(--r-leg)';
  if (cls === 'rarity-epic')      return 'var(--r-epi)';
  if (cls === 'rarity-rare')      return 'var(--r-rar)';
  return '#2a2a3a';
}

const getMatchActionCost = (options, crisis) => getCrisisActionCost({
  activeCrisis: crisis,
  category: options.category,
  effect: options.effect,
  baseCost: getActionCost(options),
});

const getMatchCombatValue = (options, crisis, isAttacker = false) => {
  const value = calculateCombatValue(options);
  return getCrisisAdjustedValue({ value, category: options.category, effect: options.effect,
    card: options.card, isAttacker, activeCrisis: crisis });
};

const formatActionName = (act) => {
  if (!act) return '';
  if (act === 'std') return 'ANGREIFEN';
  if (act === 'allin') return 'ALL-IN';
  return act.toUpperCase();
};

// ── Nachziehstapel (Draw Pile) ────────────────────────────────────────────
function DrawPile({ charCount, effCount }) {
  const chars = Math.min(5, Math.max(1, charCount));
  const effs  = Math.min(3, effCount);
  return (
    <div className="draw-pile-panel">
      <div className="mono draw-pile-heading">▸ NACHZIEHSTAPEL</div>
      {/* Character deck */}
      <div className="draw-pile-group">
        <div className="draw-pile-stack" style={{height: 156 + chars*4}}>
          {Array.from({length: charCount > 0 ? chars : 1}).map((_, i) => (
            <div key={i} className={`dp-card dp-char ${charCount === 0 ? 'dp-empty' : ''}`}
              style={{bottom: i*4, left: i*3, zIndex: i,
                      opacity: charCount === 0 ? 0.2 : (0.5 + i*0.12)}}/>
          ))}
        </div>
        <div className="mono draw-pile-count" style={{color: charCount > 0 ? 'var(--win)' : '#444'}}>
          {charCount}
        </div>
        <div className="mono draw-pile-sub">CHARAKTERE</div>
      </div>
      {/* Effect deck */}
      <div className="draw-pile-group" style={{marginTop:20}}>
        <div className="draw-pile-stack" style={{height: 156 + Math.min(2,effs)*4}}>
          {Array.from({length: effCount > 0 ? Math.min(2,effs) : 1}).map((_, i) => (
            <div key={i} className={`dp-card dp-eff ${effCount === 0 ? 'dp-empty' : ''}`}
              style={{bottom: i*4, left: i*3, zIndex: i,
                      opacity: effCount === 0 ? 0.2 : (0.5 + i*0.25)}}/>
          ))}
        </div>
        <div className="mono draw-pile-count" style={{color: effCount > 0 ? 'var(--eff-col)' : '#444'}}>
          {effCount}
        </div>
        <div className="mono draw-pile-sub">TAKTIKEN</div>
      </div>
    </div>
  );
}

// ── Tooltip-Helper ────────────────────────────────────────────────────────
/* MOBILE OPTIMIZATION START */
function TT({ lines, mousePos, isMobile, onClose }) {
  if (isMobile) {
    // Tooltips auf Mobile komplett deaktiviert zugunsten der globalen Long-Press Mechanik
    return null;
  }

  // Desktop: original Tooltip-Verhalten
  if (!mousePos) return null;
  return (
    <div className="combat-tooltip" style={{
      '--tooltip-x': `${mousePos.x > window.innerWidth / 2 ? mousePos.x - 260 : mousePos.x + 20}px`,
      '--tooltip-y': `${mousePos.y + 15}px`,
    }}>
      {lines.map((l, i) => (
        <div key={i}><RichGameText>{l}</RichGameText></div>
      ))}
    </div>
  );
}

function CombatActionHint({ id, rows = [], note = '' }) {
  return (
    <span id={id} className="combat-action-hint" role="tooltip">
      {rows.length > 0 && (
        <span className="combat-action-hint__rows">
          {rows.map(([label, value]) => (
            <span className="combat-action-hint__row" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </span>
          ))}
        </span>
      )}
      {note && <span className="combat-action-hint__note">{note}</span>}
    </span>
  );
}
const termLines = id => {
  const term = getTermDefinition(id);
  return term ? [term.label.toUpperCase(), term.summary, term.mechanic].filter(Boolean) : [];
};
/* MOBILE OPTIMIZATION END */

export default function MatchEngine({ playerChars = [], playerEffs = [], partnerChars = [], partnerEffs = [], aiChars = [], aiEffs = [], difficulty = 1, isOnline = false, isCoop = false, isHost = false, conn = null, onEndGame, onPause, onShowRules, onShowSettings, onConfirmAction, initialPHP = 120, initialAHP = 120, isRoguelike = false, fairDuel = false, crisisChance = 0, matchSeed = null, contextLabel = '', onTrade, augments = [], sectorFaction = null, squadSize = 2, broadcast = null, inboxMessage = null, username = 'AGENT', tutorialClashes = 0, tutorialOffset = 0, onTutorialProgress, onTutorialComplete }) {
  const netSend = (data) => {
      if (typeof broadcast === 'function') broadcast(data);
      else sendNetworkMessage(conn, data, username);
  };

  const [resolvedMatchSeed] = useState(() => matchSeed ?? `${Date.now()}-${username}`);
  // Prolog: der echte Kampf, nach `tutorialClashes` Clashes ist Schluss.
  const isTutorial = tutorialClashes > 0;
  const [tutorialDone, setTutorialDone] = useState(0);
  // Kurze Einblendung nach Erholen (kein Clash, aber sichtbares Feedback)
  const [recoverNotice, setRecoverNotice] = useState(null);
  useEffect(() => {
    if (!recoverNotice) return undefined;
    const timer = setTimeout(() => setRecoverNotice(null), 2400);
    return () => clearTimeout(timer);
  }, [recoverNotice]);
  // Shuffle ONCE, then split — avoids duplicates across hand/deck (Bug #011)
  const [_sc] = useState(() => shuffle([...(Array.isArray(playerChars) ? playerChars : [])], createSeededRandom(resolvedMatchSeed, 'player-cards')));
  const [_se] = useState(() => shuffle([...(Array.isArray(playerEffs) ? playerEffs : [])], createSeededRandom(resolvedMatchSeed, 'player-tactics')));

  const [lastAttackStat, setLastAttackStat] = useState(null);
  const [lastAIAttackStat, setLastAIAttackStat] = useState(null);
  const [pHP, setPHP] = useState(initialPHP);
  const [aHP, setAHP] = useState(initialAHP);
  
  // FIX (Bug #2 & #3): "Latest Ref"-Pattern – verhindert TDZ durch Forward-Reference
  // UND Stale-Closure, wenn der Effect vor der Funktionsdefinition feuert.
  const resolveClashRef   = React.useRef(null);
  const applyClashAckRef  = React.useRef(null);

  // FIX: Verhindert Stale-Closures während der 500ms Pause
  const hpRefs = React.useRef({ p: initialPHP, a: initialAHP });
  useEffect(() => { hpRefs.current = { p: pHP, a: aHP }; }, [pHP, aHP]);
  
  // FIX: Fängt Schaden auf, der über das Netzwerk ankommt, bevor der Screen offen ist
  const [coopDmgBuffer, setCoopDmgBuffer] = useState({ p: 0, a: 0 });
  
  // NEU: Lokale Kampf-Stats
  const [matchStats, setMatchStats] = useState({
    dmgDealt: 0,
    dmgTaken: 0,
    turns: 0,
    energySpent: 0,
    highestCrit: 0
  });
  const matchStatsRef = React.useRef(matchStats);
  useEffect(() => { matchStatsRef.current = matchStats; }, [matchStats]);
  const [combatLog, setCombatLog] = useState([]);
  const [combatLogOpen, setCombatLogOpen] = useState(false);

  const startEpBonus = fairDuel ? 0 : augments.filter(a => a.type === 'ep_start').reduce((sum, a) => sum + a.val, 0);
  const sectorEpBonus = !fairDuel && sectorFaction?.id === 'SHADOW' ? 2 : 0;
  const [pEP, setPEP] = useState(Math.min(MAX_ENERGY, STARTING_ENERGY + startEpBonus + sectorEpBonus));
  const [aEP, setAEP] = useState(STARTING_ENERGY);
  
  const [crisisRisk, setCrisisRisk] = useState(0);
  const [crisisTriggered, setCrisisTriggered] = useState(false);

  // NEU: Garantiert synchrone Werte für den Host DESYNC_FIX (muss NACH pEP und crisisRisk stehen!)
  const syncRefs = React.useRef({ pEP, crisisRisk });
  useEffect(() => { syncRefs.current = { pEP, crisisRisk }; }, [pEP, crisisRisk]);

  const [hoveredEl, setHoveredEl] = useState(null);
  const [isSquadOpen, setIsSquadOpen] = useState(false); // NEU: Squad-Monitor ist standardmäßig eingeklappt für mehr Übersicht
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 }); // NEU: Maus-Tracking

  /* MOBILE OPTIMIZATION START */
  // isMobile: true wenn Touchscreen oder Viewport <= 768px
  const [isMobile, setIsMobile] = useState(() => matchMedia('(max-width: 768px), (pointer: coarse)').matches);
  const phoneFaceRef = React.useRef(null);
  const phoneRun = isMobile && !isOnline && (isRoguelike || isTutorial);
  // Mobile Sidebar States
  const [isSquadMobileOpen, setIsSquadMobileOpen] = useState(false);
  const [isWarRoomMobileOpen, setIsWarRoomMobileOpen] = useState(false);
  useEffect(() => {
    const checkMobile = () => {
      const mobileQuery = window.matchMedia('(max-width: 768px)');
      const touchQuery  = window.matchMedia('(pointer: coarse)');
      setIsMobile(mobileQuery.matches || touchQuery.matches);
    };
    checkMobile();
    const mq1 = window.matchMedia('(max-width: 768px)');
    const mq2 = window.matchMedia('(pointer: coarse)');
    const handler = () => checkMobile();
    if (mq1.addEventListener) {
      mq1.addEventListener('change', handler);
      mq2.addEventListener('change', handler);
    }
    return () => {
      if (mq1.removeEventListener) {
        mq1.removeEventListener('change', handler);
        mq2.removeEventListener('change', handler);
      }
    };
  }, []);
  // Tooltip-Handler: Auf Mobile per onClick; auf Desktop via onMouseEnter/Leave
  const handleTTEnter = (elName) => { if (!isMobile) setHoveredEl(elName); };
  const handleTTLeave = ()        => { if (!isMobile) setHoveredEl(null); };
  const handleTTTap   = (elName) => {
    if (!isMobile) return;
    setHoveredEl(prev => prev === elName ? null : elName);
  };
  const closeMobileTooltip = () => { if (isMobile) setHoveredEl(null); };
  /* MOBILE OPTIMIZATION END */

  const [activeCrisis, setActiveCrisis] = useState(null);
  const crisisPlan = useMemo(() => {
    const plan = createCrisisPlan({ seed: resolvedMatchSeed, chance: crisisChance, enabled: isRoguelike && !fairDuel });
  return { ...plan, event: getCrisisEventForStat(plan.stat) };
  }, [resolvedMatchSeed, isRoguelike, fairDuel, crisisChance]);
  
  // FIX: Wenn es Co-Op ist, starten BEIDE Spieler in ihrem eigenen "Turn" gegen die KI!
  const [pTurn, setPTurn] = useState(() => {
    if (isOnline && isCoop) return true; // Im Co-Op starten immer beide im Angriff gegen die KI
    if (isOnline && !isCoop) return isHost; // Im PvP bestimmt der Host-Status den ersten Zug
    return true; // Solo-Standard
  });
  // FIX (Stale-Closure): pTurnRef spiegelt immer den aktuellen pTurn-Wert wider,
  // ohne dass der Online-Handler bei jedem Turn neu registriert werden muss.
  const pTurnRef = React.useRef((isOnline && !isCoop) ? isHost : true);
  useEffect(() => { pTurnRef.current = pTurn; }, [pTurn]);
    
  const [pHand, setPHand] = useState(_sc.slice(0, 3));
  const [pDeck, setPDeck] = useState(_sc.slice(3));
  const [aHand, setAHand] = useState([...(aiChars || [])].slice(0, 3));
  const [aDeck, setADeck] = useState([...(aiChars || [])].slice(3));
  
  const [aiMemory, setAiMemory] = useState({ factions: [], apexSeen: false, highestGTI: 0 }); // Level 3 & 4 KI Gedächtnis
  const [aActiveIdx, setAActiveIdx] = useState(0); // KI Auswahl-Index
  const aiMovePlannedRef = React.useRef(false);
  
  const [pEffHand, setPEffHand] = useState(_se.slice(0, 1));
  const [pEffDeck, setPEffDeck] = useState(_se.slice(1));
  const [pEffDiscard, setPEffDiscard] = useState([]);
  const [aEffHand, setAEffHand] = useState([...(aiEffs || [])].slice(0, 1));
  const [aEffDeck, setAEffDeck] = useState([...(aiEffs || [])].slice(1));
  const [aEffDiscard, setAEffDiscard] = useState([]);
  
  // NEU: Partner State für den War Room (Neural Link)
  const [partnerHand, setPartnerHand] = useState((partnerChars || []).slice(0, 3));
  const [partnerEffHand, setPartnerEffHand] = useState((partnerEffs || []).slice(0, 1));
  
  // NEU: Tausch-Feld (Trade System)
  const [myTradeOffer, setMyTradeOffer] = useState(null);
  const [remoteTradeOffer, setRemoteTradeOffer] = useState(null);
  const [myTradeReady, setMyTradeReady] = useState(false);
  const [remoteTradeReady, setRemoteTradeReady] = useState(false);
  const [tradeAnimPhase, setTradeAnimPhase] = useState(null); // NEU: Steuert die Flug-Animationen
  const [tradeCooldown, setTradeCooldown] = useState(0); // NEU: 5 Runden Cooldown
  const [tradeLevelUpData, setTradeLevelUpData] = useState(null); // NEU: Level-Up Animation
  const [tradeBonusCard, setTradeBonusCard] = useState(null);     // NEU: Bonus-Karte bei Merge
  const [hasTradedThisNode, setHasTradedThisNode] = useState(false); // NEU: 1 Tausch pro Node Limit
  
  const [activeIdx, setActiveIdx] = useState(0);
  const [activeEffObj, setActiveEffObj] = useState(null);
  const [curK, setCurK] = useState('');
  
  const [clashData, setClashData] = useState(null);
  const clashDataOpenRef = React.useRef(false);
  useEffect(() => { clashDataOpenRef.current = !!clashData; }, [clashData]);
  // SYS_SCANNER: Die Rundenzahl ist die stabile Quelle für "erster Clash".
  const [clashAnim, setClashAnim] = useState(false);
  const [clashPhase, setClashPhase] = useState('idle');
  const [clashFloaters, setClashFloaters] = useState([]);
  const clashStageRef = React.useRef(null);
  const [showCrisisIntro, setShowCrisisIntro] = useState(null);
  const [justDrawnIdx, setJustDrawnIdx] = useState(null);
  const [showEnemyDeck, setShowEnemyDeck] = useState(false); // NEU: Gegner Deck Modal

  // --- MISSING STATES RESTORED ---
  const [waiting, setWaiting] = useState(false);
  const [syncBarrier, setSyncBarrier] = useState(false); // NEU: Input Lock Barrier
  const [matchEpoch, setMatchEpoch] = useState(1); // NEU: Runden-ID zur Validierung
  const epochRef = React.useRef(1);
  useEffect(() => { epochRef.current = matchEpoch; }, [matchEpoch]);
  const [barrierReadies, setBarrierReadies] = useState(0);

  const [myLockedAction, setMyLockedAction] = useState(null);
  const myLockedActionRef = React.useRef(null);
  useEffect(() => { myLockedActionRef.current = myLockedAction; }, [myLockedAction]);
  const lockedRef = React.useRef(false);
  useEffect(() => { lockedRef.current = !!myLockedAction; }, [myLockedAction]);
  const [remoteActionData, setRemoteActionData] = useState(null); // Für 1v1 PvP
  const [partnerActions, setPartnerActions] = useState([]); // NEU: Array für alle Co-Op Partner!
  const [localAIActionData, setLocalAIActionData] = useState(null); // Speicher für Boss-Aktion im Co-Op
  
  const [myClashConfirmed, setMyClashConfirmed] = useState(false);
  const [remoteClashAck, setRemoteClashAck] = useState(null);
  const [clashReadyCount, setClashReadyCount] = useState(0); // NEU: Synced Ready-Counter
  const [showMatchIntro, setShowMatchIntro] = useState(true);
  const [introPhase, setIntroPhase] = useState(0); 
  const [cannonAnimData, setCannonAnimData] = useState(null);         // Sender: Karte fliegt raus
  const [incomingCannonData, setIncomingCannonData] = useState(null); // Empfänger: Karte fliegt rein
  const [inspectedPartnerCard, setInspectedPartnerCard] = useState(null); // War Room Inspektor

  // Stable faction lists prevent effects from firing again just because this component rendered.
  const pActiveFactions = useMemo(() => {
    const activeFactions = getActiveFactionIds(playerChars);
    augments.forEach(augment => {
      const factionId = augment?.faction?.toUpperCase();
      if (augment?.type === 'synergy' && factionId && !activeFactions.includes(factionId)) {
        activeFactions.push(factionId);
      }
    });
    return activeFactions;
  }, [playerChars, augments]);
  const aActiveFactions = useMemo(() => getActiveFactionIds(aiChars), [aiChars]);

  // --- HOST DESYNC PROTECTION (SHARED POOL VERSION) ---
  // Sobald der Clash-Screen schließt (!clashData), sendet der Host die echten Werte.
  // Wir nutzen matchStats.turns als zusätzlichen Trigger für den Rundenstart.
  useEffect(() => {
    if (isOnline && isCoop && isHost && !clashData && !waiting) {
        if (conn || broadcast) netSend({
            type: 'DESYNC_FIX',
            pHP: hpRefs.current.p,
            aHP: hpRefs.current.a,
            pEP: syncRefs.current.pEP,
            crisisRisk: syncRefs.current.crisisRisk
        });
    }
  }, [clashData, waiting, matchStats.turns, isHost, isOnline, isCoop, conn, broadcast]);

  useEffect(() => {
    if (!phoneRun) return;
    let active = true;
    const visible = [...pHand, pEffHand[0], ...aHand].filter(Boolean);
    Promise.all(visible.map(card => prepareArt(cardArtUrl(card)))).then(() => {
      if (active) for (const card of [pDeck[0], pEffDeck[0]]) prepareArt(cardArtUrl(card));
    });
    return () => { active = false; };
  }, [phoneRun, pHand, pEffHand, aHand, pDeck, pEffDeck]);

  const activeCard = pHand[activeIdx];
  // Im Co-Op bekämpft jeder seine eigene KI-Instanz, im PvP ist der Gegner der Partner (remoteActionData)
  const isPvPDefense = isOnline && !isCoop && !pTurn;
  const aiCard = (isPvPDefense && remoteActionData) ? remoteActionData.card : aHand[aActiveIdx];

  const findCardById = (pool, id, fallbackPool) => {
    const match = [...(pool || []), ...(fallbackPool || [])].find(card => String(card?.id ?? card?.name) === String(id));
    return match ? { ...match, stats: match.stats ? { ...match.stats } : undefined } : null;
  };
  const hydrateWireAction = (data) => {
    const remoteCards = isCoop ? partnerChars : aiChars;
    const remoteEffects = isCoop ? partnerEffs : aiEffs;
    const remoteCard = findCardById(remoteCards, data.cardId, cardsData.characters);
    const remoteEffect = data.tacticId === null || data.tacticId === undefined
      ? null
      : findCardById(remoteEffects, data.tacticId, cardsData.effects);
    const hydrated = {
      ...data,
      card: remoteCard,
      effObj: remoteEffect,
      activeFactions: getActiveFactionIds(remoteCards),
      apexBuffs: collectPassiveBuffs(partnerHand),
    };
    if (data.localAI) {
      const localAICard = findCardById(aiChars, data.localAI.cardId, cardsData.characters);
      const localAIEffect = data.localAI.tacticId === null || data.localAI.tacticId === undefined
        ? null
        : findCardById(aiEffs, data.localAI.tacticId, cardsData.effects);
      hydrated.localAI = {
        ...data.localAI,
        card: localAICard,
        effObj: localAIEffect,
        activeFactions: aActiveFactions,
        apexBuffs: collectPassiveBuffs(aHand),
      };
    }
    return hydrated;
  };
  const toWireAction = action => ({
    action: action.action,
    category: action.category,
    cardId: action.cardId,
    tacticId: action.tacticId,
    username: action.username,
    epoch: action.epoch,
  });

   useEffect(() => {
    playSound('matchIntro');
    const t1 = setTimeout(() => setIntroPhase(1), 400);
    const t2 = setTimeout(() => setIntroPhase(2), 1900);
    const t3 = setTimeout(() => setShowMatchIntro(false), 2400);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  useEffect(() => {
      if (!isOnline || !inboxMessage) return;
      const handleData = (data) => {
          // EPOCH VALIDATION: Verhindert, dass alte Pakete den neuen Zug korrumpieren
          if (['ACTION', 'ACTION_CANCEL', 'EP_SPENT', 'EP_GAIN', 'RECOVERY'].includes(data.type) && data.epoch && data.epoch !== epochRef.current) {
              console.warn(`[EPOCH MISMATCH] Ignoriere Paket ${data.type} (Local: ${epochRef.current}, Paket: ${data.epoch})`);
              return;
          }

          if (data.type === 'BARRIER_READY') {
              if (isHost && data.epoch === epochRef.current) {
                  setBarrierReadies(prev => {
                      const next = prev + 1;
                      if (next >= squadSize) {
                          setTimeout(() => {
                              if (broadcast) broadcast({ type: 'BARRIER_UNLOCK', epoch: data.epoch });
                              setSyncBarrier(false);
                          }, 50);
                          return 0;
                      }
                      return next;
                  });
              }
          } else if (data.type === 'BARRIER_UNLOCK') {
              if (!isHost && data.epoch === epochRef.current) setSyncBarrier(false);
          } else if (data.type === 'ACTION') {
              const hydratedAction = hydrateWireAction(data);
              if (!hydratedAction.card) return;
              if (!pTurnRef.current && !isCoop) setCurK(hydratedAction.category);
              
              if (isCoop) {
                  // Füge die Aktion zum Partner-Array hinzu (verhindert Duplikate und lässt Host beide Clients aufnehmen)
                  setPartnerActions(prev => {
                      const pId = hydratedAction._peerId || hydratedAction.username;
                      const existing = prev.findIndex(a => (a._peerId || a.username) === pId);
                      if (existing > -1) {
                          const next = [...prev];
                          next[existing] = hydratedAction;
                          return next;
                      }
                      return [...prev, hydratedAction];
                  });
              } else {
                  setRemoteActionData(hydratedAction);
              }
          } else if (data.type === 'RECOVERY') {
              if (!isCoop && !pTurnRef.current) {
                  setAEP(data.energy);
                  setPEP(previous => getEnergyAfterPhase({ energy: previous }));
                  setPTurn(true);
                  setMatchEpoch(data.nextEpoch);
                  setCurK('');
                  setRemoteActionData(null);
                  setWaiting(false);
                  playSound('upgrade');
              }
          } else if (data.type === 'ACTION_CANCEL') {
              if (isCoop) {
                  setPartnerActions([]); // Quickfix: Wenn einer abbricht, leeren wir die Queue
              } else {
                  setRemoteActionData(null);
                  if (!pTurnRef.current) setCurK('');
              }
          } else if (data.type === 'CLASH_ACK') {
              // Client empfängt die echten Krisen-Daten vom Host
              setRemoteClashAck(data);
          } else if (data.type === 'CLASH_CONFIRM') {
              if (isHost) {
                  setClashReadyCount(prev => {
                      const next = prev + 1;
                      if (broadcast) broadcast({ type: 'CLASH_READY_SYNC', count: next });
                      return next;
                  });
              }
          } else if (data.type === 'CLASH_READY_SYNC') {
              setClashReadyCount(data.count);
          } else if (data.type === 'HAND_SYNC') {
              setPartnerHand(data.hand);
              setPartnerEffHand(data.effHand);
          } else if (data.type === 'EP_SPENT') {
              if (isCoop) setPEP(prev => Math.max(0, prev - data.amount));
              else setAEP(prev => Math.max(0, prev - data.amount));
          } else if (data.type === 'EP_GAIN') {
              if (isCoop) setPEP(prev => Math.min(MAX_ENERGY, prev + data.amount));
              else setAEP(prev => Math.min(MAX_ENERGY, prev + data.amount));
          } else if (data.type === 'HP_LOST') {
              setPHP(prev => {
                  const nextHP = Math.max(0, prev - data.amount);
                  hpRefs.current.p = nextHP; 
                  if (nextHP <= 0 && isCoop) {
                      setTimeout(() => onEndGame({ isWin: false, sarcasmNews: { text: "NEURAL LINK SEVERED: Dein Partner hat das System kollabieren lassen." }, remainingHP: 0, matchData: { ...matchStatsRef.current, finalPHP: 0, finalAHP: hpRefs.current.a, difficulty } }), 100);
                  }
                  return nextHP;
              });
          } else if (data.type === 'COOP_CLASH_DAMAGE') {
              setPHP(prev => {
                  const nextHP = Math.max(0, prev - data.amount);
                  hpRefs.current.p = nextHP; 
                  if (nextHP <= 0 && isCoop) {
                      setTimeout(() => onEndGame({ isWin: false, sarcasmNews: { text: "NEURAL LINK SEVERED: Dein Partner hat das System kollabieren lassen." }, remainingHP: 0, matchData: { ...matchStatsRef.current, finalPHP: 0, finalAHP: hpRefs.current.a, difficulty } }), 100);
                  }
                  return nextHP;
              });
              // Puffer füllen, solange das Fenster noch nicht offen ist
              if (!clashDataOpenRef.current) {
                  setCoopDmgBuffer(prev => ({ ...prev, p: prev.p + data.amount }));
              }
              setClashData(prev => prev ? { ...prev, newPHP: Math.max(0, prev.newPHP - data.amount), partnerDmgP: (prev.partnerDmgP || 0) + data.amount } : prev);
          } else if (data.type === 'COOP_AI_DAMAGE') {
              setAHP(prev => {
                  const nextHP = Math.max(0, prev - data.amount);
                  hpRefs.current.a = nextHP; 
                  return nextHP;
              });
              // Puffer füllen, solange das Fenster noch nicht offen ist
              if (!clashDataOpenRef.current) {
                  setCoopDmgBuffer(prev => ({ ...prev, a: prev.a + data.amount }));
              }
              setClashData(prev => prev ? { ...prev, newAHP: Math.max(0, prev.newAHP - data.amount), partnerDmgA: (prev.partnerDmgA || 0) + data.amount } : prev);
          } else if (data.type === 'TEAM_WIN') {
              // THE LIFE LINK: Partner hat seinen KI-Boss eliminiert!
              // FIX: hpRefs.current.p übergibt jetzt die korrekten verbleibenden HP an den Sieg-Screen!
              setTimeout(() => onEndGame({ isWin: true, sarcasmNews: { text: "CO-OP STRIKE: Dein Partner hat den gegnerischen Node gecrackt!" }, remainingHP: hpRefs.current.p, matchData: { ...matchStatsRef.current, finalPHP: hpRefs.current.p, finalAHP: 0, difficulty } }), 100);
          } else if (data.type === 'TRADE_OFFER') {
              setRemoteTradeOffer(data.card);
              setRemoteTradeReady(false);
              setMyTradeReady(false);
              setTradeAnimPhase('receiving_offer');
              setTimeout(() => setTradeAnimPhase(null), 400); // Kürzere In-Animation
          } else if (data.type === 'TRADE_CANCEL') {
              setRemoteTradeOffer(null);
              setRemoteTradeReady(false);
              setMyTradeReady(false);
          } else if (data.type === 'TRADE_ACCEPT') {
              setRemoteTradeReady(true);
          } else if (data.type === 'DESYNC_FIX') {
              // FIX: Client erzwingt die Werte des Hosts UND killt eventuelle Stale-Damage-Puffer
              setPHP(data.pHP);
              setAHP(data.aHP);
              setPEP(data.pEP);
              setCrisisRisk(data.crisisRisk);
              hpRefs.current = { p: data.pHP, a: data.aHP };
              setCoopDmgBuffer({ p: 0, a: 0 }); // Hard-Reset
          } else if (data.type === 'COOP_MASTER_SNAPSHOT') {
          // CLIENT: Empfängt die absolute Wahrheit vom Host
          hpRefs.current.p = data.snapshot.newPHP;
          hpRefs.current.a = data.snapshot.newAHP;
          
          // Finde die Daten des lokalen Clients im partners-Array des Hosts (via Ref, um Stale Closures zu verhindern)
          const latestAction = myLockedActionRef.current;
          const myDataIdx = data.snapshot.partners.findIndex(p => p.card?.name === latestAction?.card?.name && p.act === formatActionName(latestAction?.action));
              
              let swappedSnapshot = { ...data.snapshot };
              
              if (myDataIdx > -1) {
                  const myData = data.snapshot.partners[myDataIdx];
                  // Alle ANDEREN Partner (inklusive dem Host) kommen ins neue partners-Array
                  const otherPartners = data.snapshot.partners.filter((_, i) => i !== myDataIdx);
                  
                  // Der Host selbst wird als erster Partner hinzugefügt
                  otherPartners.unshift({
                      card: data.snapshot.pc, effObj: data.snapshot.pEffObj, act: data.snapshot.pAct,
                      aiCard: data.snapshot.ac, aiEffObj: data.snapshot.aEffObj, aiAct: data.snapshot.aAct,
                      k: data.snapshot.categoryKey, v: data.snapshot.pV, aiV: data.snapshot.aV, 
                      dmgP: data.snapshot.dmgP, dmgA: data.snapshot.dmgA,
                      activeFactions: data.snapshot.pActiveFactions, apexBuffs: data.snapshot.pApexBuffs,
                      aiActiveFactions: data.snapshot.aActiveFactions, aiApexBuffs: data.snapshot.aApexBuffs,
                      username: data.snapshot.hostUsername || 'HOST'
                  });
                  
                  swappedSnapshot = {
                      ...data.snapshot,
                      // Ich bin jetzt links
                      pc: myData.card, ac: myData.aiCard, categoryKey: myData.k,
                      pV: myData.v, aV: myData.aiV, pEffObj: myData.effObj, aEffObj: myData.aiEffObj,
                      pActiveFactions: myData.activeFactions, pApexBuffs: myData.apexBuffs,
                      aActiveFactions: myData.aiActiveFactions, aApexBuffs: myData.aiApexBuffs,
                      pAct: myData.act, aAct: myData.aiAct,
                      dmgP: myData.dmgP, dmgA: myData.dmgA,
                      // Restliche Spieler rechts
                      partners: otherPartners
                  };
              }
              
              setClashData(swappedSnapshot);
              setMyLockedAction(null); setRemoteActionData(null); setPartnerActions([]); setLocalAIActionData(null); setActiveEffObj(null); setWaiting(false);
          } else if (data.type === 'PVP_MASTER_SNAPSHOT') {
              // CLIENT: Empfängt die absolute PvP-Wahrheit vom Host und spiegelt sie für das eigene UI
              hpRefs.current.p = data.snapshot.newAHP; 
              hpRefs.current.a = data.snapshot.newPHP; 
              
              const swappedSnapshot = {
                  ...data.snapshot,
                  pc: data.snapshot.ac,
                  ac: data.snapshot.pc,
                  pV: data.snapshot.aV,
                  aV: data.snapshot.pV,
                  pEffObj: data.snapshot.aEffObj,
                  aEffObj: data.snapshot.pEffObj,
                  pActiveFactions: data.snapshot.aActiveFactions,
                  aActiveFactions: data.snapshot.pActiveFactions,
                  pApexBuffs: data.snapshot.aApexBuffs,
                  aApexBuffs: data.snapshot.pApexBuffs,
                  pAct: data.snapshot.aAct,
                  aAct: data.snapshot.pAct,
                  dmgP: data.snapshot.dmgA,
                  dmgA: data.snapshot.dmgP,
                  oldPHP: data.snapshot.oldAHP,
                  oldAHP: data.snapshot.oldPHP,
                  newPHP: data.snapshot.newAHP,
                  newAHP: data.snapshot.newPHP,
                  newPEP: data.snapshot.newAEP,
                  newAEP: data.snapshot.newPEP
              };
              
              setClashData(swappedSnapshot);
              setMyLockedAction(null);
              setRemoteActionData(null);
              setLocalAIActionData(null);
              setActiveEffObj(null);
              setWaiting(false);
          }
      };
      handleData(inboxMessage);
  }, [inboxMessage, pTurn, isOnline, isCoop]);

  // NEU: Trade Execution Logik (Führt den Tausch lokal aus, wenn beide zugestimmt haben)
  useEffect(() => {
      if (myTradeReady && remoteTradeReady && myTradeOffer && remoteTradeOffer) {
          playSound('upgrade');
          const receivedCard = remoteTradeOffer;
          const givenCard = myTradeOffer;

          const isEff = receivedCard.type === 'effect' || receivedCard.buff !== undefined;
          let didMerge = false;
          let newLvl = 1;
          
          if (isEff) {
              const inHand = pEffHand.findIndex(c => c?.name === receivedCard.name);
              const inDeck = pEffDeck.findIndex(c => c?.name === receivedCard.name);
              if (inHand > -1) {
                  const newHand = [...pEffHand]; 
                  newLvl = parseInt(newHand[inHand].level || 1) + parseInt(receivedCard.level || 1);
                  newHand[inHand] = { ...newHand[inHand], level: newLvl }; 
                  setPEffHand(newHand);
                  didMerge = true;
              } else if (inDeck > -1) {
                  const newDeck = [...pEffDeck]; 
                  newLvl = parseInt(newDeck[inDeck].level || 1) + parseInt(receivedCard.level || 1);
                  newDeck[inDeck] = { ...newDeck[inDeck], level: newLvl }; 
                  setPEffDeck(newDeck);
                  didMerge = true;
              } else {
                  setPEffHand(prev => [...prev, receivedCard]); 
              }
          } else {
              const inHand = pHand.findIndex(c => c?.name === receivedCard.name);
              const inDeck = pDeck.findIndex(c => c?.name === receivedCard.name);
              if (inHand > -1) {
                  const newHand = [...pHand]; 
                  newLvl = parseInt(newHand[inHand].level || 1) + parseInt(receivedCard.level || 1);
                  newHand[inHand] = { ...newHand[inHand], level: newLvl }; 
                  setPHand(newHand);
                  didMerge = true;
              } else if (inDeck > -1) {
                  const newDeck = [...pDeck]; 
                  newLvl = parseInt(newDeck[inDeck].level || 1) + parseInt(receivedCard.level || 1);
                  newDeck[inDeck] = { ...newDeck[inDeck], level: newLvl }; 
                  setPDeck(newDeck);
                  didMerge = true;
              } else {
                  setPHand(prev => [...prev, receivedCard]); 
              }
          }

          let bonusCard = null;
          // Wenn die Karte gemerged wurde -> Level Up Animation + Random Bonus Karte (Max Epic)
          if (didMerge) {
              setTradeLevelUpData({ card: { ...receivedCard, level: newLvl } });
              setTimeout(() => setTradeLevelUpData(null), 2500);

              // Bonus-Karte generieren (Maximal Epic)
              const pool = cardsData.characters.filter(c => {
                  if (c.type === 'apex' || c.type === 'legacy') return false;
                  const rarity = getRarityClass(c.gti);
                  return rarity !== 'rarity-legendary'; 
              });
              const tradeRandom = createSeededRandom(resolvedMatchSeed, 'trade-bonus', matchStatsRef.current.turns, receivedCard.name);
              bonusCard = { ...pool[Math.floor(tradeRandom() * pool.length)], level: 1 };
              
              // FIX: Erst 2.2s warten, damit die Level-Up Animation fast weg ist (keine Überlagerung)
              setTimeout(() => {
                  playSound('win');
                  setTradeBonusCard(bonusCard);
                  setPDeck(prev => shuffle([...prev, bonusCard], createSeededRandom(resolvedMatchSeed, 'trade-bonus-deck', matchStatsRef.current.turns)));
                  setTimeout(() => setTradeBonusCard(null), 3500);
              }, 2200); 
          }

          // WICHTIG: bonusCard an App.jsx funken für permanentes Speichern im Run
          if (typeof onTrade === 'function') {
              onTrade({ ...receivedCard, level: didMerge ? newLvl : (receivedCard.level || 1) }, givenCard, bonusCard);
          }

          setMyTradeOffer(null);
          setRemoteTradeOffer(null);
          setMyTradeReady(false);
          setRemoteTradeReady(false);
          setHasTradedThisNode(true); // Sperrt den Tausch für den Rest dieses Kampfes
      }
  }, [myTradeReady, remoteTradeReady, myTradeOffer, remoteTradeOffer, pHand, pDeck, pEffHand, pEffDeck, onTrade, resolvedMatchSeed]);
  useEffect(() => {
      if (isOnline && conn) {
          netSend({ type: 'HAND_SYNC', hand: pHand, effHand: pEffHand });
      }
  }, [pHand, pEffHand, isOnline, conn]);

  // FIX: Master-Timeout für den Clash. Zwingt das Spiel weiter, wenn ein Partner AFK geht.
  useEffect(() => {
      if (!isOnline) {
          if (myLockedAction && remoteActionData) {
              const t = setTimeout(() => resolveClashRef.current?.(), 400);
              return () => clearTimeout(t);
          }
          return;
      }

      if (!myLockedAction) return;

      const enemyReady = isCoop 
          ? (!!localAIActionData && partnerActions.length >= squadSize - 1) 
          : !!remoteActionData;

      // Wenn alle bereit sind, greift das 500ms Timeout für ALLE
      if (enemyReady) {
          const t = setTimeout(() => {
              if (resolveClashRef.current) resolveClashRef.current();
          }, 500);
          return () => clearTimeout(t);
      }
      
      // Fallback für den Host, falls ein Partner AFK ist (wartet strenge 15s)
      if (isCoop && isHost && !enemyReady) {
          const t = setTimeout(() => {
              if (resolveClashRef.current) resolveClashRef.current();
          }, 15000);
          return () => clearTimeout(t);
      }
  }, [myLockedAction, remoteActionData, partnerActions, localAIActionData, isCoop, squadSize, isOnline, isHost]);

  // FIX: Turn-Barrier mit Fallback-Timeout. Der Host zwingt den Phasenwechsel, wenn jemand feststeckt.
  useEffect(() => {
      if (!isOnline || !myClashConfirmed || !clashData) return;

      if (isHost) {
          const allReady = clashReadyCount >= squadSize;
          const delay = allReady ? 100 : 10000; // 10 Sekunden Gnadenfrist für Lagger

          const timer = setTimeout(() => {
              // SOUVERÄNER STATE: Host diktiert die nächste Runde und Epoch!
              const nextEpoch = epochRef.current + 1;
              const ackData = { 
                  type: 'CLASH_ACK', 
                  nextTurn: !pTurnRef.current,
                  epoch: nextEpoch
              };

              if (conn || broadcast) netSend(ackData);

              applyClashAckRef.current?.(ackData, clashData.ac.name);
              setClashData(null);
              setMyClashConfirmed(false);
              setRemoteClashAck(null);
              setClashReadyCount(0);
          }, delay);

          return () => clearTimeout(timer);
      } else if (remoteClashAck?.type === 'CLASH_ACK') {
          applyClashAckRef.current?.(remoteClashAck, clashData.ac.name);
          setClashData(null);
          setMyClashConfirmed(false);
          setRemoteClashAck(null);
          setClashReadyCount(0);
      }
  }, [myClashConfirmed, remoteClashAck, clashReadyCount, isOnline, clashData, isHost, conn, squadSize, broadcast]);

  useEffect(() => {
    // FIX: Im Co-Op Modus muss die KI ihren Zug lokal berechnen, da man gegen die KI spielt!
    const isLocalAITurn = (!isOnline || isCoop) && !pTurn && aHand.length > 0;
    if (!isLocalAITurn) {
      aiMovePlannedRef.current = false;
      return;
    }

    // A move is chosen exactly once per enemy phase. Re-renders must never reveal
    // several possible stats by cycling the highlight.
    if (aiMovePlannedRef.current) return;
      
    // Leerer Taktikstapel: Ablage für 5 EP neu mischen. Erst mit dem aktualisierten
    // Taktikblatt planen, damit der sichtbare Stat danach nicht noch einmal wechselt.
    if (aEffHand.length === 0 && aEffDeck.length === 0 && aEffDiscard.length > 0 && aEP >= TACTIC_RECYCLE_COST) {
      setAEP(prev => prev - TACTIC_RECYCLE_COST);
      const freshEffs = shuffle(aEffDiscard, createSeededRandom(resolvedMatchSeed, 'ai-tactic-recycle', matchStatsRef.current.turns));
      setAEffHand(freshEffs.slice(0, 1));
      setAEffDeck(freshEffs.slice(1));
      setAEffDiscard([]);
      playSound('upgrade');
      return;
    }

    // KI bewertet ihre 3 Handkarten und wählt reproduzierbar genau eine Aktion.
    const maxAHP = initialAHP;
    const moveRandom = createSeededRandom(
      resolvedMatchSeed,
      'ai-move',
      matchStatsRef.current.turns,
      lastAIAttackStat || 'none',
    );
    const move = getAIBestMove(
      aHand,
      aEffHand,
      activeCrisis,
      difficulty,
      aiMemory,
      aEP,
      lastAIAttackStat,
      aActiveFactions,
      pHP,
      aHP,
      maxAHP,
      moveRandom,
    );

    aiMovePlannedRef.current = true;
    setAActiveIdx(move.cardIndex);
    setCurK(move.category);
  }, [pTurn, aHand, aEffHand, aEffDeck, aEffDiscard, activeCrisis, difficulty, aiMemory, isOnline, isCoop, aEP, lastAIAttackStat, aActiveFactions, pHP, aHP, initialAHP, resolvedMatchSeed]);

  useEffect(() => {
    if (clashData && !showCrisisIntro) {
      setClashAnim(false);
      setClashFloaters([]);

      const maxDmg = Math.max(clashData.dmgP, clashData.dmgA);
      const playClashImpact = () => {
        if (clashData.dmgP > clashData.dmgA) {
          playSound(maxDmg > 100 ? 'heavy_impact' : 'roundLose');
        } else if (clashData.dmgA > clashData.dmgP) {
          playSound(maxDmg > 100 ? 'heavy_impact' : 'win');
        } else {
          playSound('patt');
        }
      };

      if (isCoop) {
        setClashPhase('resolved');
        const timer = setTimeout(() => {
          setClashAnim(true);
          playClashImpact();
        }, 150);
        return () => clearTimeout(timer);
      }

      setClashPhase('launch');
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        const timer = setTimeout(() => {
          setClashPhase('resolved');
          setClashAnim(true);
          playClashImpact();
        }, 160);
        return () => clearTimeout(timer);
      }

      const breakdown = clashData.damageBreakdown;
      const modifiers = [];
      if (breakdown?.damage && breakdown.afterAllIn !== breakdown.baseDamage) modifiers.push('modifier-allin');
      if (breakdown?.damage && breakdown.afterCrisis !== breakdown.afterAllIn) modifiers.push('modifier-crisis');
      const phases = [
        ['impact', 400],
        ['difference', 250],
        ['base', 820],
        ...modifiers.map(phase => [phase, 740]),
        ...(breakdown?.margin > 0 ? [['defense', 740]] : []),
      ];
      const timers = [];
      let delay = 0;
      phases.forEach(([phase, duration]) => {
        delay += duration;
        timers.push(setTimeout(() => {
          setClashPhase(phase);
          if (phase === 'impact') playClashImpact();
        }, delay));
      });
      timers.push(setTimeout(() => {
        setClashPhase('resolved');
        setClashAnim(true);
      }, delay + 780));

      return () => timers.forEach(clearTimeout);
    } else {
      setClashAnim(false);
      setClashPhase('idle');
      setClashFloaters([]);
    }
  }, [clashData, showCrisisIntro, isCoop]);

  useEffect(() => {
    if (clashPhase !== 'launch' || isCoop) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const stage = clashStageRef.current;
      if (!stage) return;
      const stageRect = stage.getBoundingClientRect();
      const impactOffset = stageRect.width >= 700 ? 20 : 10;
      const targetY = stageRect.height / 2;
      const next = ['player', 'enemy'].flatMap(side => {
        const value = stage.querySelector(`[data-clash-side="${side}"] [data-clash-value]`);
        if (!value) return [];
        const rect = value.getBoundingClientRect();
        const x = rect.left + rect.width / 2 - stageRect.left;
        const y = rect.top + rect.height / 2 - stageRect.top;
        const targetX = (stageRect.width / 2) + (side === 'player' ? -impactOffset : impactOffset);
        return [{ side, x, y, dx: targetX - x, dy: targetY - y }];
      });
      setClashFloaters(next);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [clashPhase, clashData, isCoop]);
  const handleStatClick = (statKey) => {
    if (!pTurn || waiting) return; // SPERRE: Nichts ändern, während man wartet!
    if (statKey === lastAttackStat || isCrisisStatLocked(activeCrisis, statKey)) return;
    
    playSound('click');
    setCurK(statKey);
  };

  const handleCancelAction = () => {
      if (!myLockedAction) return;
      playSound('click');
      
      const totalCost = myLockedAction.energyCost ?? getMatchActionCost({
        action: myLockedAction.action,
        category: myLockedAction.category,
        effect: myLockedAction.effObj,
        sectorFaction,
      }, activeCrisis);
      
      setPEP(prev => Math.min(MAX_ENERGY, prev + totalCost));
      
      // Rückerstattung & Storno ans Netzwerk funken
      if (isOnline && conn) {
          netSend({ type: 'EP_GAIN', amount: totalCost, epoch: epochRef.current });
          netSend({ type: 'ACTION_CANCEL', epoch: epochRef.current });
      }
      
      // UI wieder freigeben
      setMyLockedAction(null);
      setLocalAIActionData(null);
      setWaiting(false);
  };

  const handleOfferCard = () => {
    if (!activeCard || myTradeOffer || hasTradedThisNode || waiting) return; // SPERRE
    playSound('click');
    const offeredCard = { ...activeCard }; // FIX: Team Asset Badge wird nicht mehr erzwungen
    setMyTradeOffer(offeredCard);
    
    // Karte verlässt die Hand ins Tauschfeld
    const nextHand = [...pHand];
    nextHand.splice(activeIdx, 1);
    setPHand(nextHand);
    setActiveIdx(0);
    
    setTradeAnimPhase('offering');
    setTimeout(() => setTradeAnimPhase(null), 400);

    if (conn || broadcast) netSend({ type: 'TRADE_OFFER', card: offeredCard });
  };

  const handleCancelOffer = () => {
    if (!myTradeOffer || waiting) return; // SPERRE
    playSound('click');
    
    // Karte wandert zurück in die Hand
    setPHand(prev => [...prev, { ...myTradeOffer, isTeamAsset: false }]);
    setMyTradeOffer(null);
    setMyTradeReady(false);
    
    if (conn || broadcast) netSend({ type: 'TRADE_CANCEL' });
  };

  const handleAcceptTrade = () => {
    if (!myTradeOffer || !remoteTradeOffer || waiting) return; // SPERRE
    playSound('click');
    setMyTradeReady(true);
    if (conn || broadcast) netSend({ type: 'TRADE_ACCEPT' });
  };

  const handleToggleEffect = () => {
    if (!pEffHand[0] || waiting) return; // SPERRE
    playSound('click');
    setActiveEffObj(prev => prev ? null : pEffHand[0]);
  };

  const handleAbort = () => {
    playSound('click');
    onConfirmAction({
      message: isTutorial ? "PROLOG ÜBERSPRINGEN?" : "SPIELABBRUCH BESTÄTIGEN? DAS GILT ALS NIEDERLAGE!",
      onConfirm: () => {
        onEndGame({ 
          isWin: false, 
          sarcasmNews: { text: "FEIGER RÜCKZUG: Das System verzeiht keine Schwäche." }, 
          isAbort: true, 
          matchData: matchStatsRef.current 
        });
      }
    });
  };

  const getApexBuffs = (hand, isPlayer) => {
    const extras = isPlayer && !fairDuel ? augments : [];
    const buffs = collectPassiveBuffs(hand, extras);
    if (!fairDuel && sectorFaction?.id === 'HEGEMONY') {
      const current = buffs.influence?.val || 0;
      buffs.influence = {
        val: Math.max(current, 5),
        sources: [{ val: Math.max(current, 5), name: 'Sektor-Regel' }],
      };
    }
    return buffs;
  };

  const pApexBuffs = getApexBuffs(pHand, true);
  // FIX: Im 1v1 PvP ist der lokale Gegner der echte Spieler (partnerHand via Sync).
  // Im Co-Op ist der direkte lokale Gegner die KI (aHand).
  const aApexBuffs = getApexBuffs((isOnline && !isCoop) ? partnerHand : aHand, false);

  const resolveClash = () => {
      setWaiting(false);
      const isAttacker = pTurn;
      
      // NEU: NEURAL RESONANCE CHECK
      // Wenn beide Spieler dieselbe Kategorie wählen, vibriert die Neural Bridge!
      const isResonance = isOnline && isCoop && remoteActionData && myLockedAction && (myLockedAction.category === remoteActionData.category);
      if (isResonance) playSound('upgrade');

      // STRENGER FIX: Im Offline-Modus (isOnline=false) nutzen wir IMMER remoteActionData,
      // da die lokale KI-Berechnung ihre Daten dort ablegt.
      const enemyAction = (isCoop && isOnline) ? localAIActionData : remoteActionData;
      
      if (!enemyAction || !myLockedAction) {
          console.warn("Clash aborted: Missing Action Data", { enemyAction, myLockedAction, isOnline, isCoop });
          return; 
      }

      const pCard = myLockedAction.card;
      const aCard = enemyAction.card;
      const k = isAttacker ? myLockedAction.category : enemyAction.category;

      // Stats für Cooldown speichern
      if (isAttacker) setLastAttackStat(k);
      else setLastAIAttackStat(k);

      const remotePassiveBuffs = (isOnline && !isCoop)
        ? (enemyAction.apexBuffs || {})
        : aApexBuffs;
      const remoteActiveFactions = (isOnline && !isCoop)
        ? (enemyAction.activeFactions || [])
        : aActiveFactions;

      const pV = getMatchCombatValue({
        card: pCard,
        category: k,
        effect: myLockedAction.effObj,
        activeFactions: pActiveFactions,
        passiveBuffs: pApexBuffs,
      }, activeCrisis, isAttacker);
      const aV = getMatchCombatValue({
        card: aCard,
        category: k,
        effect: enemyAction.effObj,
        activeFactions: remoteActiveFactions,
        passiveBuffs: remotePassiveBuffs,
      }, activeCrisis, !isAttacker);

      const atkVal = isAttacker ? pV : aV;
      const defVal = isAttacker ? aV : pV;

      const atkAct = isAttacker ? myLockedAction.action : enemyAction.action;
      const defAct = isAttacker ? enemyAction.action : myLockedAction.action;
      const damage = resolveClashDamage({
        attackerValue: atkVal,
        defenderValue: defVal,
        attackerAction: atkAct,
        defenderAction: defAct,
        damageMultiplier: isCrisisVolatile(activeCrisis, k) ? 1.5 : 1,
      });
      const damageBreakdown = getClashDamageBreakdown({
        attackerValue: atkVal,
        defenderValue: defVal,
        attackerAction: atkAct,
        defenderAction: defAct,
        damageMultiplier: isCrisisVolatile(activeCrisis, k) ? 1.5 : 1,
      });
      const damageSteps = getClashDamageSteps({
        attackerValue: atkVal,
        defenderValue: defVal,
        attackerAction: atkAct,
        defenderAction: defAct,
        damageMultiplier: isCrisisVolatile(activeCrisis, k) ? 1.5 : 1,
      });
      const damageExplain = explainClashDamage({
        attackerValue: atkVal,
        defenderValue: defVal,
        attackerAction: atkAct,
        defenderAction: defAct,
        damageMultiplier: isCrisisVolatile(activeCrisis, k) ? 1.5 : 1,
      });

      // Rollen-Zuweisung: Wer ist P (Player) und wer ist A (AI/Partner)? 
      const dmgP = isAttacker ? damage.damageToAttacker : damage.damageToDefender;
      const dmgA = isAttacker ? damage.damageToDefender : damage.damageToAttacker;
      const totalMyDmg = dmgP;
      const totalAiDmg = dmgA;
      const pSpent = myLockedAction.energyCost ?? getMatchActionCost({
        action: myLockedAction.action,
        category: k,
        effect: myLockedAction.effObj,
        sectorFaction,
      }, activeCrisis);
      const aSpent = enemyAction.energyCost ?? getMatchActionCost({
        action: enemyAction.action,
        category: k,
        effect: enemyAction.effObj,
        sectorFaction,
      }, activeCrisis);
      const newPlayerEnergy = getEnergyAfterPhase({
        energy: myLockedAction.energyBefore ?? pEP,
        spent: pSpent,
        recovered: isAttacker && myLockedAction.action === 'erholen',
      });
      const newEnemyEnergy = getEnergyAfterPhase({
        energy: enemyAction.energyBefore ?? (isOnline && !isCoop ? aEP + aSpent : aEP),
        spent: aSpent,
        recovered: !isAttacker && enemyAction.action === 'erholen',
      });

      // Update Combat Stats
      setMatchStats(prev => ({
          ...prev,
          dmgDealt: prev.dmgDealt + totalAiDmg,
          dmgTaken: prev.dmgTaken + totalMyDmg,
          turns: prev.turns + (atkAct === 'erholen' ? 0 : 1),
          highestCrit: Math.max(prev.highestCrit || 0, totalAiDmg)
      }));

      // KI Gedächtnis Update (Level 3 & 4)
      if (difficulty >= 3 && pCard) {
          setAiMemory(prev => {
              const nextMem = { ...prev, factions: [...prev.factions] };
              if (pCard.faction) {
                  const facs = Array.isArray(pCard.faction) ? pCard.faction : (typeof pCard.faction === 'string' ? pCard.faction.split(',').map(s => s.trim()) : [pCard.faction]);
                  facs.forEach(f => {
                      const fac = f.trim().toUpperCase();
                      if (pActiveFactions.includes(fac) && !nextMem.factions.includes(fac)) nextMem.factions.push(fac);
                  });
              }
              if (pCard.type === 'apex' || pCard.type === 'anomaly') nextMem.apexSeen = true;
              if ((pCard.gti || 0) > nextMem.highestGTI) nextMem.highestGTI = pCard.gti || 0;
              return nextMem;
          });
      }

             if (isOnline && isCoop) {
          if (!isHost) return; // CLIENT wartet ausschließlich auf den Master-Snapshot

          const oldP = pHP; 
          const oldA = aHP; 
          
          let totalMateDmgP = 0;
          let totalMateDmgA = 0;

          // Durchlaufe das Array aller Partner-Aktionen und berechne die Clashes
          const partnerResults = partnerActions.map(mateAction => {
              const mk = mateAction.category || k;
              const mCard = mateAction.card;
              const mAICard = mateAction.localAI?.card;

              const mV = getMatchCombatValue({
                card: mCard,
                category: mk,
                effect: mateAction.effObj,
                activeFactions: mateAction.activeFactions || [],
                passiveBuffs: mateAction.apexBuffs || {},
              }, activeCrisis, pTurn);
              const mAIV = getMatchCombatValue({
                card: mAICard,
                category: mk,
                effect: mateAction.localAI?.effObj,
                activeFactions: mateAction.localAI?.activeFactions || [],
                passiveBuffs: mateAction.localAI?.apexBuffs || {},
              }, activeCrisis, !pTurn);

              const atkVal = pTurn ? mV : mAIV;
              const defVal = pTurn ? mAIV : mV;
              const atkAct = pTurn ? mateAction.action : mateAction.localAI?.action;
              const defAct = pTurn ? mateAction.localAI?.action : mateAction.action;

              const partnerDamage = resolveClashDamage({
                attackerValue: atkVal,
                defenderValue: defVal,
                attackerAction: atkAct,
                defenderAction: defAct,
                damageMultiplier: isCrisisVolatile(activeCrisis, mk) ? 1.5 : 1,
              });
              const mDmgP = pTurn ? partnerDamage.damageToAttacker : partnerDamage.damageToDefender;
              const mDmgA = pTurn ? partnerDamage.damageToDefender : partnerDamage.damageToAttacker;
              
              totalMateDmgP += mDmgP;
              totalMateDmgA += mDmgA;
              
              return {
                  card: mCard, effObj: mateAction.effObj, act: formatActionName(mateAction.action),
                  aiCard: mAICard, aiEffObj: mateAction.localAI?.effObj, aiAct: formatActionName(mateAction.localAI?.action),
                  k: mk, v: mV, aiV: mAIV, dmgP: mDmgP, dmgA: mDmgA,
                  activeFactions: mateAction.activeFactions, apexBuffs: mateAction.apexBuffs,
                  aiActiveFactions: mateAction.localAI?.activeFactions, aiApexBuffs: mateAction.localAI?.apexBuffs,
                  username: mateAction.username || 'AGENT'
              };
          });

          const masterSnapshot = {
              pc: pCard, ac: aCard, categoryKey: k, pV, pEffObj: myLockedAction.effObj,
              pActiveFactions: [...pActiveFactions], pApexBuffs: { ...pApexBuffs },
              aV, aEffObj: enemyAction.effObj, aActiveFactions: [...aActiveFactions], aApexBuffs: { ...aApexBuffs },
              pAct: formatActionName(myLockedAction.action), aAct: formatActionName(enemyAction.action),
              
              partners: partnerResults, // Das gesamte Array aller Partner
              hostUsername: username, // Host Name für Client UI
              
              oldPHP: oldP, oldAHP: oldA,
              newPHP: Math.max(0, oldP - totalMyDmg - totalMateDmgP),
              newAHP: Math.max(0, oldA - totalAiDmg - totalMateDmgA),
              newPEP: newPlayerEnergy,
              newAEP: newEnemyEnergy,
              dmgP: totalMyDmg, dmgA: totalAiDmg,
              partnerDmgP: totalMateDmgP, partnerDmgA: totalMateDmgA,
              explain: damageExplain,
              steps: damageSteps,
              damageBreakdown,
          };

          setClashData(masterSnapshot);
          setMyLockedAction(null); setRemoteActionData(null); setPartnerActions([]); setLocalAIActionData(null); setActiveEffObj(null);
          
          if (conn || broadcast) netSend({ type: 'COOP_MASTER_SNAPSHOT', snapshot: masterSnapshot });
          return;
      }
      // FALLBACK FÜR SINGLEPLAYER ODER LOKAL-OFFLINE
      if (!isOnline) {
          setClashData({
              pc: pCard,
              ac: aCard,
              categoryKey: k,
              pV,
              pEffObj: myLockedAction.effObj,
              pActiveFactions: [...(pActiveFactions || [])],
              pApexBuffs: { ...(pApexBuffs || {}) },
              aV,
              aEffObj: enemyAction.effObj,
              aActiveFactions: [...(aActiveFactions || [])],
              aApexBuffs: { ...(aApexBuffs || {}) },
              pAct: formatActionName(myLockedAction.action),
              aAct: formatActionName(enemyAction.action),
              oldPHP: hpRefs.current.p, oldAHP: hpRefs.current.a,
              newPHP: Math.max(0, hpRefs.current.p - totalMyDmg),
              newAHP: Math.max(0, hpRefs.current.a - totalAiDmg),
              newPEP: newPlayerEnergy,
              newAEP: newEnemyEnergy,
              dmgP: totalMyDmg, dmgA: totalAiDmg,
              explain: damageExplain,
              steps: damageSteps,
              damageBreakdown,
          });
          setMyLockedAction(null); setRemoteActionData(null); setLocalAIActionData(null); setActiveEffObj(null);
          return;
      }

      setCoopDmgBuffer(prevBuffer => {
          setClashData({
              pc: pCard, 
              ac: aCard, 
              categoryKey: k,
              pV, 
              pEffObj: myLockedAction.effObj,
              pActiveFactions: [...(pActiveFactions || [])], 
              pApexBuffs: { ...(pApexBuffs || {}) },
              aV, 
              aEffObj: enemyAction.effObj,
              aActiveFactions: [...(aActiveFactions || [])], 
              aApexBuffs: { ...(aApexBuffs || {}) },
              pAct: formatActionName(myLockedAction.action),
              aAct: formatActionName(enemyAction.action),
              oldPHP: hpRefs.current.p, oldAHP: hpRefs.current.a,
              newPHP: Math.max(0, hpRefs.current.p - totalMyDmg),
              newAHP: Math.max(0, hpRefs.current.a - totalAiDmg),
              newPEP: newPlayerEnergy,
              newAEP: newEnemyEnergy,
              dmgP: totalMyDmg, dmgA: totalAiDmg,
              explain: damageExplain,
              steps: damageSteps,
              damageBreakdown,
          });
          return { p: 0, a: 0 };
      });
      setMyLockedAction(null); setRemoteActionData(null); setLocalAIActionData(null); setActiveEffObj(null);
  };
  // Callback erst nach dem Render aktualisieren, damit der Render selbst rein bleibt.
  useEffect(() => {
    resolveClashRef.current = resolveClash;
  });

  const executeAction = (actionType) => {
    const k = actionType === 'erholen' ? (curK || 'tech') : curK;
    if (actionType !== 'erholen' && !curK) return;

    // FIX: Tooltip sofort beim Klick killen, damit er nicht im Clash-Screen hängen bleibt!
    setHoveredEl(null);

    const selectedEffect = actionType !== 'erholen' && getTacticStat(activeEffObj) === k ? activeEffObj : null;
      const totalCost = getMatchActionCost({
      action: actionType,
      category: k,
      effect: selectedEffect,
      sectorFaction,
    }, activeCrisis);

    // Erholen ist eine reine Rotationsphase: kein Verteidiger-Input, keine
    // Taktik und kein Clash-Overlay. Der letzte Angriffs-Stat bleibt gesperrt.
    if (actionType === 'erholen' && (!isOnline || !isCoop)) {
        const nextHand = [...pHand];
        nextHand.splice(activeIdx, 1);
        let nextDeck = [...pDeck];
        if (nextDeck.length === 0) {
          nextDeck = shuffle(playerChars.filter(card => !nextHand.some(handCard => handCard?.name === card.name)), createSeededRandom(resolvedMatchSeed, 'recover-draw', matchStatsRef.current.turns));
        }
        const drawnCard = nextDeck.length > 0 && nextHand.length < 3 ? nextDeck[0] : null;
        while (nextDeck.length > 0 && nextHand.length < 3) nextHand.push(nextDeck.shift());
        setPHand(nextHand);
        setPDeck(nextDeck);
        setActiveIdx(0);
        setActiveEffObj(null);
        const nextEnergy = getEnergyAfterPhase({ energy: pEP, recovered: true });
        setRecoverNotice({ id: Date.now(), from: pEP, to: nextEnergy, discarded: activeCard?.name || null, drawn: drawnCard?.name || null });
        setPEP(nextEnergy);
        setAEP(getEnergyAfterPhase({ energy: aEP }));
        setPTurn(false);
        setCurK('');
        if (isOnline) {
          const nextEpoch = epochRef.current + 1;
          netSend({ type: 'RECOVERY', energy: nextEnergy, epoch: epochRef.current, nextEpoch });
          setMatchEpoch(nextEpoch);
        }
        playSound('recover');
        return;
    }

    // ONLINE LOGIK (Nur für PvP oder echtes Co-Op)
    if (isOnline && (!isRoguelike || isCoop)) {
        playSound('click');
        setPEP(prev => Math.max(0, prev - totalCost));
        if (conn || broadcast) netSend({ type: 'EP_SPENT', amount: totalCost, epoch: epochRef.current });

        const actData = {
            action: actionType, category: k, effObj: selectedEffect, card: activeCard,
            cardId: activeCard?.id || activeCard?.name, tacticId: selectedEffect?.id || selectedEffect?.name || null,
            energyBefore: pEP, energyCost: totalCost,
            activeFactions: pActiveFactions || [], apexBuffs: pApexBuffs || {},
            username: username,
            epoch: epochRef.current
        };
        setMyLockedAction(actData);
        setWaiting(true);

        if (isCoop) {
          let aiActiveEffObj = null;
          if (actionType !== 'erholen' && aEffHand[0] && getTacticStat(aEffHand[0]) === k && aEP >= getMatchActionCost({ action: pTurn ? 'block' : 'std', category: k, effect: aEffHand[0], sectorFaction }, activeCrisis)) {
              const chance = difficulty === 1 ? 0.2 : (difficulty === 2 ? 0.4 : (difficulty === 3 ? 0.7 : 0.9));
              if (createSeededRandom(resolvedMatchSeed, 'coop-ai-tactic', matchStatsRef.current.turns)() <= chance) aiActiveEffObj = aEffHand[0];
          }
          const aiRandom = createSeededRandom(resolvedMatchSeed, 'coop-ai-action', matchStatsRef.current.turns);
          // Verteidigt die KI, wählt sie wie ein Mensch ihre Karte für den angegriffenen Wert.
          const coopAiCard = pTurn
            ? (aHand[getAIDefenseCardIndex(aHand, k, difficulty, { activeFactions: aActiveFactions, passiveBuffs: aApexBuffs, random: aiRandom })] || aiCard)
            : aiCard;
          const aiValue = getMatchCombatValue({ card: coopAiCard, category: k, effect: aiActiveEffObj, activeFactions: aActiveFactions, passiveBuffs: aApexBuffs }, activeCrisis, !pTurn);
          // Blind: Die KI kennt deinen Angriffswert nicht.
          let aiAction = actionType === 'erholen' ? 'block' : (pTurn
              ? getAIDefenseAction({ aVal: aiValue, aEP, difficulty, attackerAction: actionType, pHP, random: aiRandom })
              : getAIAttackAction({ aEP, difficulty, pHP, value: getMatchCombatValue({ card: aiCard, category: k, activeFactions: aActiveFactions, passiveBuffs: aApexBuffs }, activeCrisis, true), random: aiRandom }));
          if (aEP < getMatchActionCost({ action: aiAction, category: k, sectorFaction }, activeCrisis)) aiAction = pTurn ? 'block' : (aEP >= ACTION_COSTS.std ? 'std' : 'erholen');
          if (aiAction === 'erholen') aiActiveEffObj = null;
          const aiEnergyCost = getMatchActionCost({ action: aiAction, category: k, effect: aiActiveEffObj, sectorFaction }, activeCrisis);
          
          const aiDataToSync = { 
              action: aiAction, category: k, effObj: aiActiveEffObj, card: coopAiCard,
              cardId: coopAiCard?.id || coopAiCard?.name, tacticId: aiActiveEffObj?.id || aiActiveEffObj?.name || null,
              energyBefore: aEP, energyCost: aiEnergyCost,
              activeFactions: aActiveFactions || [], apexBuffs: aApexBuffs || {}
          };
          setLocalAIActionData(aiDataToSync);
          netSend({ type: 'ACTION', ...toWireAction(actData), localAI: toWireAction(aiDataToSync) });
          return;
        }

        netSend({ type: 'ACTION', ...toWireAction(actData) });
        return;
    }
    // Auch offline sofort abziehen für ein noch direkteres UI-Feedback
    setPEP(prev => Math.max(0, prev - totalCost));

    // KI verwendet dieselbe Wert- und Schadensberechnung wie die UI.
    let aiAction = 'std';
    const aiRandom = createSeededRandom(resolvedMatchSeed, 'ai-action', matchStatsRef.current.turns, pTurn ? 'defense' : 'attack');
    let aiActorCard = aiCard;
    if (pTurn) {
        // Wie ein Mensch: Abwehrkarte für den angegriffenen Wert wählen, Aktion blind entscheiden.
        const defenseIdx = getAIDefenseCardIndex(aHand, k, difficulty, { activeFactions: aActiveFactions, passiveBuffs: aApexBuffs, random: aiRandom });
        if (aHand[defenseIdx]) {
            aiActorCard = aHand[defenseIdx];
            setAActiveIdx(defenseIdx);
        }
        const aiDefenseVal = getMatchCombatValue({ card: aiActorCard, category: k, activeFactions: aActiveFactions, passiveBuffs: aApexBuffs }, activeCrisis, false);
        aiAction = actionType === 'erholen' ? 'block' : getAIDefenseAction({ aVal: aiDefenseVal, aEP, difficulty, attackerAction: actionType, pHP, random: aiRandom });
    } else {
        aiAction = getAIAttackAction({ aEP, difficulty, pHP, value: getMatchCombatValue({ card: aiCard, category: k, activeFactions: aActiveFactions, passiveBuffs: aApexBuffs }, activeCrisis, true), random: aiRandom });
    }

    // ── KI ANTI-CHEAT SYSTEM (SOLO) ──
    if (!pTurn) {
        if (aiAction === 'allin' && aEP < ACTION_COSTS.allin) aiAction = 'std';
        if (aiAction === 'std' && aEP < ACTION_COSTS.std) aiAction = 'erholen';
    } else {
        if (aiAction === 'konter' && aEP < ACTION_COSTS.konter) aiAction = 'block';
    }

    // FIX: Taktik-Karten Nutzung dynamisch an die Kosten der gewählten Aktion binden!
    let aiActiveEffObj = null;
    if (aEffHand[0] && getTacticStat(aEffHand[0]) === k && aiAction !== 'erholen') {
        if (aEP >= getMatchActionCost({ action: aiAction, category: k, effect: aEffHand[0], sectorFaction }, activeCrisis)) {
            // Level-basierte Taktik-Chance
            const chance = difficulty === 1 ? 0.2 : (difficulty === 2 ? 0.4 : (difficulty === 3 ? 0.7 : 0.9));
            if (createSeededRandom(resolvedMatchSeed, 'ai-tactic', matchStatsRef.current.turns)() <= chance) {
                aiActiveEffObj = aEffHand[0];
            }
        }
    }
    
    const aiEnergyCost = getMatchActionCost({ action: aiAction, category: k, effect: aiActiveEffObj, sectorFaction }, activeCrisis);
    setMyLockedAction({ action: actionType, category: k, effObj: selectedEffect, card: activeCard, energyBefore: pEP, energyCost: totalCost });
    setRemoteActionData({ 
        action: aiAction, 
        category: k, 
        effObj: aiActiveEffObj,
        card: aiActorCard,
        energyBefore: aEP,
        energyCost: aiEnergyCost,
    });
  };

  const applyClashAck = (data, remoteCardName) => {
      // FIX: Taktik-Karte nach Nutzung WIRKLICH verbrauchen
      if (clashData?.pEffObj) {
          let nextEffHand = [...pEffHand];
          let nextEffDeck = [...pEffDeck];
          const usedIdx = nextEffHand.findIndex(e => e && e.name === clashData.pEffObj.name);

          if (usedIdx !== -1) {
              const [usedEffect] = nextEffHand.splice(usedIdx, 1);
              setPEffDiscard(prev => [...prev, usedEffect]);
              
              // Sofort die nächste Karte vom Anfang des Stapels ziehen (falls noch welche da sind)
              if (nextEffHand.length === 0 && nextEffDeck.length > 0) {
                  nextEffHand.push(nextEffDeck[0]);
                  nextEffDeck = nextEffDeck.slice(1);
              }

              setPEffHand(nextEffHand);
              setPEffDeck(nextEffDeck);
          }
      }

      if ((!isOnline || isCoop) && clashData?.aEffObj) {
          const usedIdx = aEffHand.findIndex(effect => effect?.name === clashData.aEffObj.name);
          if (usedIdx !== -1) {
              const nextEffHand = [...aEffHand];
              const [usedEffect] = nextEffHand.splice(usedIdx, 1);
              const nextEffDeck = [...aEffDeck];
              if (nextEffHand.length === 0 && nextEffDeck.length > 0) nextEffHand.push(nextEffDeck.shift());
              setAEffDiscard(prev => [...prev, usedEffect]);
              setAEffHand(nextEffHand);
              setAEffDeck(nextEffDeck);
          }
      }

      const nextHand = [...pHand]; nextHand.splice(activeIdx, 1);
      let currentDeck = [...pDeck];
      if (currentDeck.length === 0) {
          currentDeck = playerChars.filter(c => !nextHand.some(h => h && h.name === c.name));
          if (!isOnline) currentDeck = shuffle(currentDeck, createSeededRandom(resolvedMatchSeed, 'player-card-recycle', matchStatsRef.current.turns));
      }

      // OVERDRAW-LOOP: Zieht Karten nach bis exakt 3 — nie mehr.
      // Sender (2 Karten): spielt 1 → hat 1 → zieht 2 → zurück auf 3.
      // Empfänger (4 Karten): spielt 1 → hat 3 → zieht 0 → bleibt auf 3.
      // Overflow (5+ Karten): spielt 1 → hat 4 → zieht 0 → nächste Runde normalisiert.
      let drawnAt = null;
      while (currentDeck.length > 0 && nextHand.length < 3) {
          nextHand.push(currentDeck[0]);
          currentDeck = currentDeck.slice(1);
          if (drawnAt === null) drawnAt = nextHand.length - 1; // Index der ersten gezogenen Karte
      }

      // FIX: Nur ein einziger setPHand/setPDeck-Call
      setPHand(nextHand);
      setPDeck(currentDeck);

      let nextAHand = [...aHand];
      const aIdx = nextAHand.findIndex(c => c && c.name === remoteCardName);
      if (aIdx !== -1) nextAHand.splice(aIdx, 1);
      
      let currentAiDeck = [...aDeck];
      
      // KI zieht Karte nach (3 Handkarten System)
      if (currentAiDeck.length === 0) {
          // Friedhof recyceln, falls Deck leer
          const availableAiChars = aiChars.filter(c => !nextAHand.some(h => h && h.name === c.name));
          currentAiDeck = isOnline
            ? [...availableAiChars]
            : shuffle(availableAiChars, createSeededRandom(resolvedMatchSeed, 'ai-card-recycle', matchStatsRef.current.turns));
      }
      
      while (currentAiDeck.length > 0 && nextAHand.length < 3) {
          nextAHand.push(currentAiDeck[0]);
          currentAiDeck = currentAiDeck.slice(1);
      }

      setAHand(nextAHand);
      setADeck(currentAiDeck);
      setActiveIdx(0); 
      setAActiveIdx(0);
      
      // SOUVERÄNER STATE: Nimm den Turn vom Host, falls vorhanden
      setPTurn(data?.nextTurn !== undefined ? data.nextTurn : !pTurnRef.current); 
      setCurK('');

      // BARRIER PROTOCOL: UI sperren und Ready an Host melden
      if (isOnline && isCoop) {
          const newEpoch = data?.epoch || epochRef.current + 1;
          setMatchEpoch(newEpoch);
          setSyncBarrier(true);
          
          if (isHost) {
              setBarrierReadies(prev => {
                  const next = prev + 1; // Host meldet sich selbst sofort bereit
                  if (next >= squadSize) {
                      setTimeout(() => {
                          if (broadcast) broadcast({ type: 'BARRIER_UNLOCK', epoch: newEpoch });
                          setSyncBarrier(false);
                      }, 50);
                      return 0;
                  }
                  return next;
              });
          } else {
              setTimeout(() => netSend({ type: 'BARRIER_READY', epoch: newEpoch }), 50);
          }
      }

      if (drawnAt !== null) {
        setJustDrawnIdx(drawnAt);
        setTimeout(() => setJustDrawnIdx(null), 800);
      }
      
      setTradeCooldown(prev => Math.max(0, prev - 1)); // NEU: Cooldown reduzieren

      const phaseWasRecovery = (pTurnRef.current ? clashData?.pAct : clashData?.aAct) === 'ERHOLEN';
      const nextCrisisState = advanceCrisisState({
        activeCrisis,
        plan: crisisPlan,
        triggered: crisisTriggered,
        completedClashes: matchStatsRef.current.turns,
        phaseWasRecovery,
        tacticUsed: crisisPlan.event?.kind === 'one-time-tactic-surcharge' && Boolean(
          (clashData?.pEffObj && getTacticStat(clashData.pEffObj) === crisisPlan.event.stat)
          || (clashData?.aEffObj && getTacticStat(clashData.aEffObj) === crisisPlan.event.stat)
        ),
      });
      const nextActiveCrisis = nextCrisisState.activeCrisis
        ? { ...crisisPlan.event, ...nextCrisisState.activeCrisis,
          ...(crisisPlan.event?.kind === 'axis-lock' ? { forbiddenStat: clashData?.categoryKey || crisisPlan.stat } : {}) }
        : null;
      setActiveCrisis(nextActiveCrisis);
      setCrisisTriggered(nextCrisisState.triggered);
      const hasCrisisAnchor = !fairDuel && (augments || []).some(augment => augment.type === 'crisis_anchor');
      setCrisisRisk(nextCrisisState.activeCrisis || hasCrisisAnchor ? nextCrisisState.progress : 0);
      if (nextCrisisState.started) {
          setShowCrisisIntro(nextActiveCrisis);
          playSound('crisis');
      }
  };
  useEffect(() => {
    if (!showCrisisIntro) return undefined;
    const timer = setTimeout(() => setShowCrisisIntro(null), 4200);
    return () => clearTimeout(timer);
  }, [showCrisisIntro]);
  useEffect(() => {
    applyClashAckRef.current = applyClashAck;
  });

  const confirmClash = () => {
    playSound('click');
    setHoveredEl(null); // Sicherstellen, dass Tooltips beim Klicken verschwinden
    setCoopDmgBuffer({ p: 0, a: 0 }); // Hard-Reset des Puffers beim Schließen

    setCombatLog(previous => [...previous.slice(-11), {
      clash: Math.max(1, matchStatsRef.current.turns),
      stat: clashData.categoryKey,
      playerValue: clashData.pV,
      enemyValue: clashData.aV,
      playerAction: clashData.pAct,
      enemyAction: clashData.aAct,
      damageToPlayer: clashData.dmgP,
      damageToEnemy: clashData.dmgA,
      volatile: isCrisisVolatile(activeCrisis, clashData.categoryKey),
    }]);

    let finalPHP = clashData.newPHP;
    let finalAHP = clashData.newAHP;

    const epLimit = MAX_ENERGY;
    setPHP(finalPHP); 
    setAHP(finalAHP); 
    
    // Symmetrische Regeneration für KI/Boss (Im PvP wird aEP bereits über das Netzwerk gepflegt)
    if (!isOnline || isCoop) {
        setAEP(prev => Math.min(epLimit, clashData.newAEP));
    }
    
    // --- BOMBENFESTES SYNCING FÜR EP ---
    // Anstatt dass jeder Client lokal +2 rechnet und das Netzwerk mit EP_GAIN zuspammt,
    // nehmen wir einfach die absolute Wahrheit aus dem vom Host berechneten Snapshot!
    if (isOnline) {
        setPEP(clashData.newPEP);
    } else {
        setPEP(prev => Math.min(epLimit, clashData.newPEP));
    }

    if (isTutorial && (finalPHP <= 0 || finalAHP <= 0)) {
      setClashData(null);
      onTutorialComplete?.();
      return;
    }

    if (finalPHP <= 0 || finalAHP <= 0) {
      const isWin = finalAHP <= 0 && finalPHP > 0;
      
      // THE LIFE LINK: Wenn wir den Boss getötet haben, gewinnt das Team!
      if (isWin && isOnline && isCoop && conn) {
          netSend({ type: 'TEAM_WIN' });
      }

      // FIX: Im Co-Op kann clashData.newPHP durch stale Refs fälschlicherweise 0 sein.
      // Wir nehmen den höchsten bekannten Wert: Ref (immer aktuell nach Blocks 1-3) vs. Display.
      const safeRemainingHP = (isWin && isCoop)
          ? Math.max(hpRefs.current.p, finalPHP, 1)
          : finalPHP;

      // FIX: Das Modal MUSS sofort geschlossen werden, damit die UI nicht freezt!
      setClashData(null); 
      
      // FIX: Kurzes Timeout und Error-Handling garantieren, dass der Hook sauber feuert.
      setTimeout(() => {
          let safeNews = { text: isWin ? "SYSTEM GESÄUBERT." : "VERBINDUNG VERLOREN." };
          try {
              if (typeof getSarcasticNews === 'function') {
                  safeNews = getSarcasticNews(isWin) || safeNews;
              }
          } catch(e) { console.warn("News Fallback Triggered:", e); }

          onEndGame({ 
            isWin, 
            sarcasmNews: safeNews, 
            ...(isRoguelike ? { remainingHP: safeRemainingHP } : {}),
            matchData: {
              ...matchStatsRef.current, // FIX: Den Ref nutzen, um Stale Closures bei Stats zu verhindern
              finalPHP: finalPHP,
              finalAHP: finalAHP,
              difficulty
            }
          });
      }, 50);

      return; 
    }

    if (isOnline) {
        setMyClashConfirmed(true);
        if (!isHost && (conn || broadcast)) {
            netSend({ type: 'CLASH_CONFIRM' });
        } else if (isHost) {
            setClashReadyCount(prev => {
                const next = prev + 1;
                if (broadcast) broadcast({ type: 'CLASH_READY_SYNC', count: next });
                return next;
            });
        }
    } else {
        applyClashAck({}, clashData.ac.name);
        setClashData(null);
        if (isTutorial) {
            const done = tutorialDone + 1;
            setTutorialDone(done);
            onTutorialProgress?.(tutorialOffset + done);
            if (done >= tutorialClashes) onTutorialComplete?.();
        }
    }
  };

  const actionCosts = {
    std: getMatchActionCost({ action: 'std', category: curK, effect: activeEffObj, sectorFaction }, activeCrisis),
    allin: getMatchActionCost({ action: 'allin', category: curK, effect: activeEffObj, sectorFaction }, activeCrisis),
    block: getMatchActionCost({ action: 'block', category: curK, effect: activeEffObj, sectorFaction }, activeCrisis),
    konter: getMatchActionCost({ action: 'konter', category: curK, effect: activeEffObj, sectorFaction }, activeCrisis),
  };

  const incomingAction = (!pTurn && curK && activeCard && aiCard)
    ? (remoteActionData?.action || getAIAttackAction({
      aEP,
      difficulty,
      pHP,
      value: getMatchCombatValue({ card: aiCard, category: curK, activeFactions: aActiveFactions, passiveBuffs: aApexBuffs }, activeCrisis, !pTurn),
      random: createSeededRandom(resolvedMatchSeed, 'ai-action', matchStats.turns, 'attack'),
    }))
    : null;

  const canStd = curK && pEP >= actionCosts.std;
  const canAllIn = curK && pEP >= actionCosts.allin;
  const canBlock = curK && pEP >= actionCosts.block;
  const canKonter = curK && pEP >= actionCosts.konter;
  
  // FIX: Im Co-Op Modus (gegen KI) darf man SOFORT blocken, man muss nicht auf Remote-Daten warten!
  const canDefend = (!isOnline || isCoop) ? true : (remoteActionData !== null);

  // The last hit can deal more damage than the HP remaining on the bar.
  const playerHpLost = clashData && Math.floor(clashData.oldPHP) - Math.floor(clashData.newPHP);
  const enemyHpLost = clashData && Math.floor(clashData.oldAHP) - Math.floor(clashData.newAHP);

  let localWins = false;
  let remoteWins = false;
  let localIsLoser = false;
  let remoteIsLoser = false;

  if (clashData) {
      localWins = clashData.dmgA > clashData.dmgP;
      remoteWins = clashData.dmgP > clashData.dmgA;
      
      localIsLoser = clashData.pAct === 'ERHOLEN' || remoteWins;
      remoteIsLoser = clashData.aAct === 'ERHOLEN' || localWins;
  }

// --- NEU: Prüfen, ob die aktuelle Taktik-Karte zur aktiven Karte passt (Fix für Sheet-Listen) ---
  const activeEffOnCard = pEffHand[0];
  const activeCardNameLow = (activeCard?.name || '').toLowerCase();
  const isSynergyAvailable = useMemo(() => {
    if (!activeEffOnCard || !activeCard) return false;
    const synList = Array.isArray(activeEffOnCard.syn) ? activeEffOnCard.syn : (activeEffOnCard.syn ? [activeEffOnCard.syn] : []);
    const safeCardName = activeCard.name.toLowerCase().trim();
    
    return synList.some(name => {
        const cleanName = name.toString().toLowerCase().trim();
        return safeCardName.includes(cleanName) || cleanName.includes(safeCardName);
    });
  }, [activeEffOnCard, activeCard]);

 const handleReloadTactics = () => {
    if (pEP < TACTIC_RECYCLE_COST || waiting || pEffHand.length > 0 || pEffDeck.length > 0 || pEffDiscard.length === 0) return;
    playSound('upgrade');
    setPEP(prev => prev - TACTIC_RECYCLE_COST);
    if (isOnline && conn) netSend({ type: 'EP_SPENT', amount: TACTIC_RECYCLE_COST });
    const freshEffs = shuffle(pEffDiscard, createSeededRandom(resolvedMatchSeed, 'player-tactic-recycle', matchStatsRef.current.turns));
    setPEffHand(freshEffs.slice(0, 1));
    setPEffDeck(freshEffs.slice(1));
    setPEffDiscard([]);
  };

 const matchControls = (<>
          <button className="btn-info" onClick={onShowRules}>REGELN</button>
          <button className="btn-info" onClick={() => setCombatLogOpen(open => !open)}>
            LOG {combatLog.length}
          </button>
          <button className="btn-info" aria-label="Einstellungen" onClick={onShowSettings} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobile ? '8px' : '0 10px' }}><Settings size={14} /></button>
          {onPause && <button className="btn-back" onClick={() => onConfirmAction({
            message: isTutorial
              ? 'Prolog pausieren? Du setzt beim letzten abgeschlossenen Clash fort.'
              : 'Run pausieren? Beim Fortsetzen startest du diesen Kampf am Knotenanfang erneut.',
            onConfirm: onPause,
          })}>PAUSIEREN</button>}
          <button className="btn-back" onClick={handleAbort}>{isTutorial ? 'PROLOG ÜBERSPRINGEN' : onPause ? 'RUN BEENDEN' : 'VERLASSEN'}</button>
 </>);

  const battleCard = (
    <Card
      card={activeCard}
      context="game"
      activeEffect={activeEffObj}
      apexBuffs={pApexBuffs}
      activeCrisis={activeCrisis}
      curCategory={curK}
      isPlayerTurn={pTurn}
      onStatClick={handleStatClick}
      highlightSynergyStat={isSynergyAvailable ? getTacticStat(activeEffOnCard) : null}
      lightGyro={!phoneRun}
      disableLongPress={phoneRun}
      statSelectionDisabled={!pTurn || waiting}
      lockedStat={pTurn ? lastAttackStat : null}
      activeFactions={pActiveFactions}
    />
  );

 return (
    <div
      id="game-ui"
      className={`screen active match-center-stage ${clashData ? 'has-clash' : ''}`}
      data-phone-run={phoneRun || undefined}
      data-turn={pTurn ? 'player' : 'enemy'}
      onMouseMove={(e) => {
        if (isMobile) return;
        // PERFORMANCE BOOST: requestAnimationFrame verhindert React Re-Render Überlastung
        window.requestAnimationFrame(() => {
            const uiElement = document.getElementById('game-ui');
            const uiZoom = uiElement ? (parseFloat(getComputedStyle(uiElement).zoom) || 1) : 1;
            setMousePos({ x: e.clientX / uiZoom, y: e.clientY / uiZoom });
        });
    }} style={{ position: 'relative', width: '100%', height: '100%' }}>
      
      {/* ── SEKTOR BINARY RAIN ── */}
      {isRoguelike && sectorFaction && (
        <div className="match-sector-atmosphere" style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden', opacity: 0.35 }}>
          <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle at 50% 50%, ${sectorFaction.color}0a 0%, transparent 80%)` }} />
          {[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14].map(i=>(
            <div key={i} className="binary-rain-col" style={{
              left:`${2+i*7}%`,
              '--dur':`${8+((i*37)%50)/10}s`,
              '--delay':`${((i*29)%20)/10}s`,
              color: sectorFaction.color,
              textShadow: `0 0 8px ${sectorFaction.color}`
            }}>
              {Array.from({length:20},(_, bitIndex) => ((i * 17 + bitIndex * 13) % 7) > 2 ? '1' : '0').join('\n')}
            </div>
          ))}
        </div>
      )}

      {/* ── RESPONSIVE SCALING & MASSIVE UI FIX ── */}
      <style>{`
        /* ── TURN INDICATOR CYBER STYLING ── */
        #turn-ind { 
          position: fixed !important; 
          left: 50% !important; 
          top: 0 !important; 
          transform: translateX(-50%) !important; 
          font-size: 1.6rem !important; 
          font-weight: 900 !important; 
          letter-spacing: 12px !important; 
          padding: 18px 70px 22px 70px !important; 
          background: linear-gradient(180deg, rgba(10,5,20,0.98) 0%, rgba(5,2,10,0.8) 100%) !important; 
          border: 1px solid rgba(255,255,255,0.08) !important; 
          border-top: none !important; 
          border-bottom: 3px solid !important; 
          border-radius: 0 0 16px 16px !important; 
          box-shadow: 0 15px 35px rgba(0,0,0,0.8) !important; 
          backdrop-filter: blur(10px); 
          white-space: nowrap; 
          z-index: 9999; 
          transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        }
        #turn-ind.turn-player { 
          border-bottom-color: var(--win) !important; 
          color: var(--win) !important; 
          text-shadow: 0 0 15px var(--win) !important; 
        }
        #turn-ind.turn-ai { 
          border-bottom-color: var(--lose) !important; 
          color: var(--lose) !important; 
          text-shadow: 0 0 15px var(--lose) !important; 
          animation: turnAlert 1s infinite alternate;
        }
        @keyframes turnAlert {
          from { filter: brightness(1); }
          to { filter: brightness(1.5); transform: translateX(-50%) scale(1.02); }
        }

        /* ── KRISE GLITCH EFFECT ── */
        .crisis-glitch-bar {
          position: relative;
          animation: crisisGlitchAnim 0.2s linear infinite, pulse 1.5s infinite !important;
        }
        .crisis-glitch-bar::before, .crisis-glitch-bar::after {
          content: '';
          position: absolute;
          inset: 0;
          background: var(--lose);
          opacity: 0.6;
          pointer-events: none;
        }
        .crisis-glitch-bar::before {
          left: 2px;
          animation: glitchTop 0.4s linear infinite;
          clip-path: polygon(0 0, 100% 0, 100% 33%, 0 33%);
        }
        .crisis-glitch-bar::after {
          left: -2px;
          animation: glitchBot 0.3s linear infinite;
          clip-path: polygon(0 66%, 100% 66%, 100% 100%, 0 100%);
        }
        @keyframes crisisGlitchAnim {
          0%   { transform: translate(0) }
          20%  { transform: translate(-2px, 1px) }
          40%  { transform: translate(-1px, -1px) }
          60%  { transform: translate(2px, 1px) }
          80%  { transform: translate(1px, -1px) }
          100% { transform: translate(0) }
        }
        @keyframes glitchTop {
          0%, 100% { transform: translateX(0); }
          50%      { transform: translateX(-3px); }
        }
        @keyframes glitchBot {
          0%, 100% { transform: translateX(0); }
          50%      { transform: translateX(3px); }
        }

        #game-ui { 
          padding: 0 !important; 
          width: 100vw !important; 
          height: 100vh !important; 
          display: flex !important; 
          flex-direction: column !important;
          overflow: hidden !important; 
          background: 
            radial-gradient(circle at 50% 50%, rgba(20, 10, 35, 0.4) 0%, rgba(5, 2, 10, 0.95) 100%), 
            linear-gradient(rgba(0, 229, 255, 0.02) 1px, transparent 1px), 
            linear-gradient(90deg, rgba(0, 229, 255, 0.02) 1px, transparent 1px) !important;
          background-size: cover, 40px 40px, 40px 40px !important;
        }

        .module-tray {
          display: flex; gap: 8px; padding: 5px 15px;
          background: rgba(0,0,0,0.6); border: 1px solid rgba(255,255,255,0.05);
          border-radius: 4px; margin-right: 15px; box-shadow: inset 0 0 10px rgba(0,0,0,0.5);
        }
        .module-icon-mini {
          font-size: 1rem; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center;
          background: rgba(0,229,255,0.08); border: 1px solid rgba(0,229,255,0.3); border-radius: 3px; cursor: help; transition: all 0.2s;fd
        }

        /* ── DESKTOP ONLY: KORREKTES LAYOUT VERHALTEN (Volle Breite) ── */
        @media (min-width: 769px) {
          .cockpit-layout {
            flex: 1 !important; width: 100% !important; display: flex !important;
            justify-content: center !important; align-items: center !important;
            position: relative !important; padding: 20px !important; min-height: 0 !important;
          }
          .cockpit-arena-column {
            display: flex !important; flex-direction: column !important;
            align-items: center !important; justify-content: center !important;
            position: relative !important; z-index: 10 !important;
            width: 100% !important; max-width: 1000px !important;
          }
          .arena-card-wrapper {
            width: 550px !important; height: 770px !important; flex-shrink: 0 !important;
            z-index: 10 !important; filter: drop-shadow(0 20px 60px rgba(0,0,0,0.9)) !important;
          }
          .hand-hub {
            gap: 35px !important; margin-top: 45px !important; display: flex !important;
            justify-content: center !important; align-items: center !important;
          }
          .hand-card-wrapper {
            width: 225px !important; height: 315px !important; flex-shrink: 0 !important;
            transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
          }
          .hp-row { width: 100% !important; max-width: 1250px !important; margin: 0 auto 35px auto !important; }
          .hp-bar-pod { flex: 1 !important; }
          .hp-label { margin-bottom: 12px !important; font-size: 1.4rem !important; font-weight: bold !important; letter-spacing: 2px !important; }
          .hp-val { font-size: 2.2rem !important; }
          .hp-bar-bg {
            height: 36px !important; border-radius: 12px !important; background: rgba(0,0,0,0.8) !important;
            border: 2px solid rgba(255,255,255,0.15) !important; box-shadow: inset 0 0 20px rgba(0,0,0,0.9) !important; overflow: hidden !important;
          }
          .cockpit-draw-column {
            position: absolute !important; left: 20px !important; top: 50% !important;
            transform: translateY(-50%) scale(1.25) !important; transform-origin: center left !important;
            width: 140px !important; z-index: 5 !important;
          }
          .cockpit-action-column {
            position: absolute !important; right: -150px !important; top: 50% !important;
            transform: translateY(-50%) scale(1.35) !important; transform-origin: center right !important;
            width: 280px !important; z-index: 100 !important;
          }
          .arena-side-bars { transform: scale(1.25) !important; }
          .left-bars { transform-origin: center right !important; margin-right: 50px !important; }
          .right-bars { transform-origin: center left !important; margin-left: 50px !important; }
          .squad-status-container {
            width: 300px !important; position: absolute !important; top: 80px !important; left: 20px !important; z-index: 20 !important;
          }
        }

        /* RESPONSIVE SCALING DESKTOP */
        @media (min-width: 769px) and (max-width: 1600px) {
          .cockpit-action-column { right: 20px !important; transform: translateY(-50%) scale(1.1) !important; }
          .cockpit-draw-column { left: 20px !important; transform: translateY(-50%) scale(1.1) !important; }
        }
        @media (min-width: 769px) and (max-height: 1050px) {
          .arena-card-wrapper { width: 440px !important; height: 616px !important; }
          .hand-card-wrapper { width: 180px !important; height: 252px !important; }
          .hp-bar-bg { height: 26px !important; }
          .cockpit-action-column { transform: translateY(-50%) scale(1) !important; }
          .cockpit-draw-column { transform: translateY(-50%) scale(1) !important; }
          .arena-side-bars { transform: scale(1) !important; }
        }
        @media (min-width: 769px) and (max-height: 850px) {
          .arena-card-wrapper { width: 360px !important; height: 504px !important; }
          .hand-card-wrapper { width: 140px !important; height: 196px !important; }
          .hp-bar-bg { height: 20px !important; }
          .cockpit-action-column { transform: translateY(-50%) scale(0.9) !important; }
          .cockpit-draw-column { transform: translateY(-50%) scale(0.9) !important; }
        }

        /* ── MOBILE WIRD JETZT ZENTRAL ÜBER DIE INDEX.CSS GESTEUERT ── */
      `}</style>

      {showMatchIntro && !phoneRun && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: '#000',
          display: 'flex', flexDirection: 'column',
          justifyContent: 'center', alignItems: 'center',
          opacity: introPhase === 2 ? 0 : 1,
          transition: introPhase === 0 ? 'none' : 'opacity 0.5s ease',
          pointerEvents: 'none',
        }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,229,255,0.03) 3px, rgba(0,229,255,0.03) 4px)', pointerEvents: 'none' }} />

          <div className="match-intro-content" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
              <div style={{
                transform: introPhase >= 1 ? 'translateY(0) scale(1)' : 'translateY(-30px) scale(0.85)',
                opacity: introPhase >= 1 ? 1 : 0,
                transition: 'transform 0.4s cubic-bezier(0.175,0.885,0.32,1.275), opacity 0.4s',
                fontFamily: "'IBM Plex Mono', monospace", letterSpacing: '12px',
                fontSize: '0.9rem', color: 'var(--ep)', textTransform: 'uppercase',
              }}>
              {isOnline ? '// P2P NETWORK MATCH //' 
                : isRoguelike && contextLabel 
                  ? `// ${contextLabel} //`
                  : `// THREAT LEVEL ${difficulty} — ${['','TRAINEE','OPERATIVE','STRATEGIST','ARCHITECT'][difficulty]} //`}
              </div>

              <div style={{
                fontFamily: "'IBM Plex Mono', monospace", fontWeight: '900', fontSize: 'clamp(2.8rem, 8vw, 5rem)',
                letterSpacing: '6px', textTransform: 'uppercase', textAlign: 'center',
                color: '#fff',
                textShadow: '0 0 30px var(--ep), 0 0 60px rgba(0,229,255,0.3)',
                transform: introPhase >= 1 ? 'scale(1)' : 'scale(1.25)',
                opacity: introPhase >= 1 ? 1 : 0,
                transition: 'transform 0.5s cubic-bezier(0.175,0.885,0.32,1.275), opacity 0.5s',
              }}>
                ARCHITECTS<br/>
                <span style={{ color: 'var(--lose)', textShadow: '0 0 20px var(--lose)' }}>OF CHAOS</span>
              </div>

              <div style={{
                fontFamily: "'IBM Plex Mono', monospace", fontSize: '1.1rem', letterSpacing: '8px',
                color: isOnline ? 'var(--ep)' : ['','var(--win)','var(--ep)','var(--r-epi)','var(--lose)'][difficulty],
                textShadow: `0 0 15px currentColor`,
                transform: introPhase >= 1 ? 'translateY(0)' : 'translateY(20px)',
                opacity: introPhase >= 1 ? 1 : 0,
                transition: 'transform 0.5s 0.1s cubic-bezier(0.175,0.885,0.32,1.275), opacity 0.5s 0.1s',
              }}>
                {isOnline ? 'ONLINE DUEL — ARCHITECT REWARDS' : 'SYSTEM BOOT SEQUENCE INITIATED'}
              </div>

              <div style={{ width: '320px', height: '2px', background: '#111', marginTop: '8px', overflow: 'hidden', opacity: introPhase >= 1 ? 1 : 0, transition: 'opacity 0.3s 0.3s' }}>
                <div style={{ height: '100%', background: 'var(--ep)', boxShadow: '0 0 8px var(--ep)', width: introPhase >= 1 ? '100%' : '0%', transition: 'width 1.2s linear 0.2s' }} />
              </div>
          </div>
        </div>
      )}

      {/* Das alte, störende Vollbild-Overlay wurde entfernt! */}

      {phoneRun ? (
        <header className="phone-run-top">
          <div><small>{isTutorial ? 'Prolog · Clash ' + (tutorialDone + 1 + tutorialOffset) : contextLabel}</small><strong>{pTurn ? 'Dein Zug' : 'Gegner am Zug'}</strong></div>
          <span aria-label={pEP + ' Energie'}>{pEP} ⚡</span>
          <details className="phone-run-menu">
            <summary>Menü</summary>
            <div onClick={event => { if (event.target.closest('button')) event.currentTarget.parentElement.open = false; }}>
              {matchControls}
              {isRoguelike && <button onClick={() => setIsSquadMobileOpen(true)}>Squad</button>}
            </div>
          </details>
        </header>
      ) : (
      <div className="top-bar match-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-start', width: isMobile ? '100%' : 'auto' }}>
          <div className="game-title-small" style={{ marginRight: isMobile ? '0' : '20px', fontSize: isMobile ? '0.9rem' : undefined }}>
            AOC {isOnline ? (isCoop ? '[CO-OP]' : '[PVP]') : ''}
          </div>
          
          {/* GHOST MODULE HUD TRAY */}
          {(augments && augments.length > 0) && (
            <div className="module-tray" style={isMobile ? { padding: '2px 8px', marginRight: 0 } : {}}>
              {augments.map(mod => (
                <div 
                  key={mod.id} 
                  className={`module-icon-mini ${mod.type === 'synergy' ? 'syn-mod' : ''}`} 
                  title={`${mod.name}: ${mod.desc}`}
                  style={isMobile ? { width: '20px', height: '20px', fontSize: '0.75rem' } : {}}
                >
                  {mod.icon || (mod.type === 'synergy' ? (getFactionIcon(mod.faction) || '🔗') : '📦')}
                </div>
              ))}
            </div>
          )}
        </div>

        <div key={pTurn ? 'player-turn' : 'enemy-turn'} id="turn-ind" className={pTurn ? 'turn-player' : 'turn-ai'}>
          {pTurn ? 'DEIN ZUG' : 'GEGNER GREIFT AN'}
        </div>

        <div className="match-top-bar-controls" style={{ display: 'flex', gap: '10px', alignItems: 'center', width: isMobile ? '100%' : 'auto' }}>
          
          {/* ── SEKTOR REGEL BANNER (Als Gegenstück zum Modul-Tray rechts) ── */}
          {sectorFaction && !isMobile && (
            <div style={{
              display: 'flex', gap: '10px', alignItems: 'center',
              padding: '5px 15px', background: 'rgba(0,0,0,0.6)',
              border: `1px solid ${sectorFaction.color}44`, borderRadius: '4px',
              boxShadow: `inset 0 0 10px rgba(0,0,0,0.5), 0 0 10px ${sectorFaction.color}15`,
              marginRight: '10px'
            }}>
              <div className="mono" title={sectorFaction.rule} style={{ fontSize: '0.75rem', color: sectorFaction.color, letterSpacing: '2px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                {sectorFaction.name}
              </div>
            </div>
          )}

          {!isMobile && (
            <div className="mono" style={{ alignSelf: 'center', opacity: 0.6, fontSize: '0.8rem' }}>
              {isRoguelike && contextLabel ? contextLabel : `LVL ${difficulty} Threat`}
            </div>
          )}
          {matchControls}
        </div>
      </div>
      )}

      {combatLogOpen && (
        <div style={{
          position: 'fixed', top: isMobile ? '108px' : '72px', right: isMobile ? '10px' : '28px',
          zIndex: 1200, width: isMobile ? 'calc(100vw - 20px)' : '390px', maxHeight: '55vh', overflowY: 'auto',
          padding: '14px', background: 'rgba(8,8,8,0.97)', border: '1px solid rgba(255,255,255,0.2)',
          boxShadow: '0 18px 55px rgba(0,0,0,0.75)'
        }}>
          <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '0.75rem', letterSpacing: '2px' }}>
            <span>KAMPFPROTOKOLL</span>
            <button className="btn-info" onClick={() => setCombatLogOpen(false)}>×</button>
          </div>
          {combatLog.length === 0 ? (
            <div className="mono" style={{ opacity: 0.45, fontSize: '0.75rem' }}>NOCH KEINE CLASHES</div>
          ) : [...combatLog].reverse().map(entry => (
            <div key={entry.clash} className="mono" style={{ padding: '9px 0', borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: '0.75rem', lineHeight: 1.6 }}>
              <div style={{ color: 'var(--ep)', letterSpacing: '1px' }}>
                #{entry.clash} {String(entry.stat).toUpperCase()}{entry.volatile ? ' · VOLATIL ×1,5' : ''}
              </div>
              <div>{entry.playerAction} {entry.playerValue} : {entry.enemyValue} {entry.enemyAction}</div>
              <div style={{ opacity: 0.65 }}>DU −{entry.damageToPlayer} · GEGNER −{entry.damageToEnemy}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── HUD LINKS: War Room & Squad Monitor (Side-by-Side) ── */}
      {/* MOBILE OPTIMIZATION START: Mobile Sidebar Toggles (nur sichtbar auf Mobile) */}
      {isMobile && (
        <>
          {/* Squad Monitor Toggle Button (linke Seite) */}
          {isRoguelike && !phoneRun && (
            <button
              className="mobile-squad-toggle"
              onClick={() => { setIsSquadMobileOpen(o => !o); setIsWarRoomMobileOpen(false); }}
            >
              SQUAD
            </button>
          )}
          {/* War Room Toggle Button (rechte Seite) */}
          {isOnline && isCoop && partnerHand.length > 0 && (
            <button
              className="mobile-warroom-toggle"
              onClick={() => { setIsWarRoomMobileOpen(o => !o); setIsSquadMobileOpen(false); }}
            >
              WAR ROOM
            </button>
          )}
          {/* Backdrop für Mobile Overlays */}
          <div
            className={`mobile-sidebar-backdrop ${(isSquadMobileOpen || isWarRoomMobileOpen) ? 'open' : ''}`}
            onClick={() => { setIsSquadMobileOpen(false); setIsWarRoomMobileOpen(false); }}
          />
        </>
      )}
      {/* MOBILE OPTIMIZATION END */}

      <div style={{ position: 'absolute', top: '70px', left: '20px', zIndex: 100, display: isMobile ? 'none' : 'flex', alignItems: 'flex-start', gap: '20px', pointerEvents: 'none' }}>
        
        {/* WAR ROOM (Neural Link) */}
        {isOnline && isCoop && partnerHand.length > 0 && (
          <div className="partner-war-room" style={{
            display: 'flex', flexDirection: 'column', padding: '12px',
            background: 'rgba(5, 5, 10, 0.92)', backdropFilter: 'blur(8px)',
            border: `1px solid ${inspectedPartnerCard ? 'rgba(0,229,255,0.6)' : 'rgba(0,229,255,0.3)'}`,
            borderRadius: '8px', boxShadow: '0 5px 25px rgba(0,0,0,0.8)',
            pointerEvents: 'auto', 
            transition: 'border-color 0.2s, box-shadow 0.2s',
            maxWidth: 'max-content',
          }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <div className="mono" style={{ color: 'var(--ep)', letterSpacing: '2px', fontSize: '0.75rem', textShadow: '0 0 8px var(--ep)' }}>
              [NEURAL LINK: PARTNER]
            </div>
            {inspectedPartnerCard && (
              <button
                onClick={() => setInspectedPartnerCard(null)}
                style={{
                  background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.4)',
                  cursor: 'pointer', fontSize: '0.75rem', padding: '0 4px', lineHeight: 1,
                }}
              >✕</button>
            )}
          </div>

          {/* Mini-Karten Reihe (Partner Hand) */}
          <div style={{ display: 'flex', gap: '8px' }}>
            {partnerHand.map((c, i) => {
              const isSelected = inspectedPartnerCard?.name === c.name;
              return (
                <div
                  key={`ph-inspect-${i}`}
                  onClick={() => setInspectedPartnerCard(isSelected ? null : c)}
                  className="mini-card-wrapper"
                  style={{
                    borderColor: isSelected ? getRarityColor(c) : getRarityColor(c) + '44',
                    boxShadow: isSelected ? `0 0 12px ${getRarityColor(c)}88` : 'none',
                    transform: isSelected ? 'translateY(-3px)' : 'none',
                    transition: 'all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    opacity: inspectedPartnerCard && !isSelected ? 0.4 : 1,
                    cursor: 'pointer'
                  }}
                >
                  <div className="mini-card-scale" style={{ filter: isSelected ? 'none' : 'saturate(0.7)', pointerEvents: 'none' }}>
                    {/* forceArtOnly entfernt, damit die ganze Karte gezeigt wird! */}
                    <Card card={c} context="hand" />
                  </div>
                </div>
              );
            })}

            {/* Taktik-Karte */}
            {partnerEffHand[0] && (() => {
              const eff = partnerEffHand[0];
              const isSelected = inspectedPartnerCard?.name === eff.name;
              return (
                <>
                  <div style={{ width: '1px', background: 'rgba(255,255,255,0.15)', margin: '0 2px' }} />
                  <div
                    onClick={() => setInspectedPartnerCard(isSelected ? null : eff)}
                    className="mini-card-wrapper"
                    style={{
                      borderColor: isSelected ? 'var(--eff-col)' : 'rgba(0,255,204,0.3)',
                      boxShadow: isSelected ? '0 0 12px rgba(0,255,204,0.5)' : 'none',
                      transform: isSelected ? 'translateY(-3px)' : 'none',
                      transition: 'all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                      opacity: inspectedPartnerCard && !isSelected ? 0.4 : 1,
                      cursor: 'pointer'
                    }}
                  >
                    <div className="mini-card-scale" style={{ filter: isSelected ? 'none' : 'saturate(0.7)', pointerEvents: 'none' }}>
                      <Card card={eff} context="hand" />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* ── Inspektor-Panel: fade-in unter der Reihe ── */}
          {inspectedPartnerCard && (
            <div style={{
              marginTop: '10px',
              borderTop: `1px solid ${getRarityColor(inspectedPartnerCard)}44`,
              paddingTop: '10px',
              animation: 'warRoomInspectorIn 0.22s cubic-bezier(0.175, 0.885, 0.32, 1.275) both',
            }}>
              <style>{`
                @keyframes warRoomInspectorIn {
                  from { opacity: 0; transform: translateY(-6px) scale(0.97); }
                  to   { opacity: 1; transform: translateY(0)    scale(1);    }
                }
              `}</style>

              {/* Karten-Name + Typ Label */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <div className="mono" style={{ fontSize: '0.75rem', color: getRarityColor(inspectedPartnerCard), letterSpacing: '2px', fontWeight: 700 }}>
                  {inspectedPartnerCard.name?.toUpperCase()}
                </div>
              </div>

              {/* Vollständige Karte — skaliert auf 0.58 mit scroll-proof overflow */}
              <div style={{ position: 'relative', width: '210px', height: '292px', overflow: 'hidden', borderRadius: '6px' }}>
                <div style={{ transform: 'scale(0.58)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                  <Card
                    card={inspectedPartnerCard}
                    context="lexicon"
                    curCategory={curK}
                    activeCrisis={activeCrisis}
                  />
                </div>
              </div>

              {/* Level + Fraktion Badge */}
              <div style={{ display: 'flex', gap: '6px', marginTop: '7px', flexWrap: 'wrap' }}>
                <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', padding: '2px 7px', borderRadius: '3px' }}>
                  LVL {inspectedPartnerCard.level || 1}
                </div>
                {inspectedPartnerCard.faction && (
                  <div className="mono" style={{ fontSize: '0.75rem', color: getRarityColor(inspectedPartnerCard), background: `${getRarityColor(inspectedPartnerCard)}14`, border: `1px solid ${getRarityColor(inspectedPartnerCard)}44`, padding: '2px 7px', borderRadius: '3px' }}>
                    {inspectedPartnerCard.faction.toUpperCase()}
                  </div>
                )}
                {inspectedPartnerCard.type && inspectedPartnerCard.type !== 'std' && (
                  <div className="mono" style={{ fontSize: '0.75rem', color: '#bc13fe', background: 'rgba(188,19,254,0.08)', border: '1px solid rgba(188,19,254,0.3)', padding: '2px 7px', borderRadius: '3px' }}>
                    {inspectedPartnerCard.type.toUpperCase()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NEU: HOLOGRAFISCHES TRADE FIELD UNTER DEM WAR ROOM */}
          <style>{`
            @keyframes flyInFromHand {
              0%   { transform: translate(35vw, 35vh) scale(0.8) rotate(-10deg); opacity: 0; }
              100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
            }
            @keyframes flyInFromPartner {
              0%   { transform: translateY(-80px) scale(0.5); opacity: 0; }
              100% { transform: translateY(0) scale(1); opacity: 1; }
            }
            @keyframes flyOutToPartner {
              0%   { transform: translate(0, 0) scale(1); opacity: 1; z-index: 100; filter: brightness(1.5); }
              100% { transform: translateY(-20vh) scale(0.5); opacity: 0; z-index: 100; filter: brightness(1); }
            }
            @keyframes flyOutToHand {
              0%   { transform: translate(0, 0) scale(1); opacity: 1; z-index: 100; filter: brightness(1.5) drop-shadow(0 0 20px #bc13fe); }
              100% { transform: translate(35vw, 35vh) scale(0.8) rotate(10deg); opacity: 0; z-index: 100; filter: brightness(1) drop-shadow(none); }
            }
          `}</style>
          <div className="clash-resolution-header" style={{
            marginTop: '15px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px',
            background: 'rgba(5,5,10,0.85)', padding: '15px', borderRadius: '8px',
            border: '1px solid rgba(0,229,255,0.3)', backdropFilter: 'blur(10px)',
            boxShadow: '0 0 25px rgba(0,0,0,0.7)',
            pointerEvents: 'auto'
          }}>
             <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', marginBottom: '-5px' }}>
               <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--ep)', letterSpacing: '2px' }}>▸ CO-OP TRANSFER</div>
               {hasTradedThisNode ? (
                 <div className="mono" style={{ fontSize: '0.75rem', color: '#888', background: 'rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: '3px', border: '1px solid #555' }}>
                   LIMIT ERREICHT
                 </div>
               ) : tradeCooldown > 0 ? (
                 <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--lose)', background: 'rgba(255,0,50,0.1)', padding: '2px 6px', borderRadius: '3px', border: '1px solid var(--lose)' }}>
                   COOLDOWN: {tradeCooldown}
                 </div>
               ) : null}
             </div>
             
             {/* Mein Angebot */}
             <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '100%' }}>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--win)' }}>DEIN ANGEBOT (AKTIVE KARTE)</span>
                <div style={{ 
                    width: '90px', height: '126px', border: '1px dashed var(--win)', borderRadius: '4px', position: 'relative',
                    animation: tradeAnimPhase === 'offering' ? 'flyInFromHand 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)' : 
                               tradeAnimPhase === 'resolving' ? 'flyOutToPartner 0.8s cubic-bezier(0.5, 0, 0.2, 1) forwards' : 'none'
                }}>
                    {myTradeOffer ? (
                       <div onClick={handleCancelOffer} style={{ cursor: 'pointer', transform: 'scale(0.25)', transformOrigin: 'top left', width: '360px', height: '504px' }}>
                           <Card card={myTradeOffer} context="hand" forceArtOnly={true} />
                           <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,0,50,0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', opacity: 0, transition: '0.2s' }} onMouseEnter={e => e.currentTarget.style.opacity = 1} onMouseLeave={e => e.currentTarget.style.opacity = 0}>
                              <span style={{ fontSize: '10rem', color: '#fff' }}>✕</span>
                           </div>
                       </div>
                    ) : (
                       <button onClick={handleOfferCard} disabled={!activeCard || tradeAnimPhase === 'resolving' || tradeCooldown > 0 || hasTradedThisNode} className="menu-btn" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', padding: 0, margin: 0, background: 'transparent', borderColor: 'transparent', color: 'var(--win)', fontSize: '3rem', cursor: (activeCard && tradeAnimPhase !== 'resolving' && tradeCooldown === 0 && !hasTradedThisNode) ? 'pointer' : 'default', opacity: (activeCard && tradeAnimPhase !== 'resolving' && tradeCooldown === 0 && !hasTradedThisNode) ? 1 : 0.2 }}>+</button>
                    )}
                </div>
             </div>.

             {/* Tausch-Action Center */}
             <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>
                <span style={{ fontSize: '1.5rem', color: (myTradeReady && remoteTradeReady) ? 'var(--win)' : '#555', transition: '0.3s' }}>⇅</span>
                {myTradeOffer && remoteTradeOffer ? (
                   <button onClick={handleAcceptTrade} disabled={myTradeReady || tradeAnimPhase === 'resolving'} className="menu-btn btn-primary" style={{ padding: '8px', fontSize: '0.75rem', margin: '5px 0 0 0', opacity: (myTradeReady || tradeAnimPhase === 'resolving') ? 0.5 : 1, width: '100%' }}>
                      {(myTradeReady || tradeAnimPhase === 'resolving') ? 'WARTE AUF PARTNER' : 'TAUSCH AKZEPTIEREN'}
                   </button>
                ) : (
                   <span className="mono" style={{ fontSize: '0.75rem', color: '#888', textAlign: 'center', marginTop: '5px' }}>BEIDE AGENTEN<br/>MÜSSEN ANBIETEN</span>
                )}
             </div>

             {/* Partner Angebot */}
             <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '100%', marginTop: '5px' }}>
                <span className="mono" style={{ fontSize: '0.75rem', color: '#bc13fe' }}>PARTNER ANGEBOT</span>
                <div style={{ 
                    width: '90px', height: '126px', border: '1px dashed #bc13fe', borderRadius: '4px', position: 'relative', overflow: 'hidden',
                    animation: tradeAnimPhase === 'receiving_offer' ? 'flyInFromPartner 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)' : 
                               tradeAnimPhase === 'resolving' ? 'flyOutToHand 0.8s cubic-bezier(0.5, 0, 0.2, 1) forwards' : 'none'
                }}>
                    {remoteTradeOffer ? (
                       <div style={{ transform: 'scale(0.25)', transformOrigin: 'top left', width: '360px', height: '504px', filter: remoteTradeReady ? 'drop-shadow(0 0 20px #bc13fe)' : 'none' }}>
                           <Card card={remoteTradeOffer} context="hand" forceArtOnly={true} />
                       </div>
                    ) : (
                       <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#555', fontSize: '1.5rem' }}>?</div>
                    )}
                </div>
             </div>
          </div>
        </div>
      )}

      {/* SQUAD MONITOR (Rechts neben dem War Room) */}
      {isRoguelike && (
        <div className="squad-status-container" style={{ pointerEvents: 'auto', width: '260px', background: 'rgba(5, 5, 10, 0.92)', backdropFilter: 'blur(8px)', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 5px 25px rgba(0,0,0,0.8)' }}>
          
          {/* KLAPP-BUTTON FÜR DEN SQUAD */}
          <div 
            className="mono" 
            onClick={() => setIsSquadOpen(!isSquadOpen)}
            style={{ 
              fontSize: '0.75rem', color: isSquadOpen ? 'var(--win)' : 'rgba(255,255,255,0.6)',
              letterSpacing: '2px', textAlign: 'center', 
              borderBottom: isSquadOpen ? '1px solid rgba(0,229,255,0.3)' : '1px solid rgba(255,255,255,0.1)', 
              cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: isSquadOpen ? 'rgba(0, 229, 255, 0.05)' : 'rgba(0,0,0,0.6)',
              borderRadius: '6px', padding: '8px 12px', marginBottom: '10px',
              transition: 'all 0.2s ease-in-out',
              boxShadow: isSquadOpen ? '0 0 10px rgba(0,229,255,0.1)' : 'none'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0, 229, 255, 0.15)'; e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { 
              e.currentTarget.style.background = isSquadOpen ? 'rgba(0, 229, 255, 0.05)' : 'rgba(0,0,0,0.6)'; 
              e.currentTarget.style.color = isSquadOpen ? 'var(--win)' : 'rgba(255,255,255,0.6)';
            }}
          >
            <span>▸ SQUAD ({playerChars.length}/6)</span>
            <span style={{ transform: isSquadOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.3s' }}>▼</span>
          </div>

          {/* SQUAD CHIP LIST */}
          {isSquadOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '10px' }}>
              {Array.from({ length: 6 }).map((_, i) => {
                const c = playerChars[i];
                const factions = c && c.faction ? (Array.isArray(c.faction) ? c.faction : [c.faction]) : [];
                return (
                  <div key={`sq-slot-${i}`} style={{
                    display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px',
                    background: 'rgba(0,0,0,0.5)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderLeft: `4px solid ${c ? getRarityColor(c) : '#222'}`,
                    overflow: 'hidden', pointerEvents: 'auto'
                  }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '22px', flexShrink: 0 }}>
                      {c?.gti != null && c?.type !== 'effect' && c?.buff === undefined ? (
                        <>
                          <div className="mono" style={{ fontSize: '0.75rem', color: getRarityColor(c), letterSpacing: '1px', lineHeight: 1, opacity: 0.6 }}>GTI</div>
                          <div className="mono" style={{ fontSize: '0.85rem', fontWeight: 700, color: getRarityColor(c), lineHeight: 1, textShadow: `0 0 6px ${getRarityColor(c)}` }}>{c.gti}</div>
                        </>
                      ) : (
                        <div className="mono" style={{ fontSize: '0.9rem', color: c ? getRarityColor(c) : 'rgba(255,255,255,0.3)' }}>
                          {c ? (c.type === 'effect' ? '◈' : '⬡') : '○'}
                        </div>
                      )}
                    </div>
                    {factions.length > 0 && (
                      <div className="mono" style={{ fontSize: '1.1rem', color: getRarityColor(c), textShadow: `0 0 8px ${getRarityColor(c)}`, width: '20px', textAlign: 'center', flexShrink: 0, marginTop: '-2px' }}>
                        {getFactionIcon(factions[0])}
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '0.85rem', fontWeight: 700, color: c ? '#fff' : '#444', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c ? c.name.toUpperCase() : '--- LEERER SLOT ---'}
                      </div>
                    </div>
                    {c && <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', flexShrink: 0 }}>L{c.level || 1}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div> {/* ENDE DES LINKEN HUD WRAPPERS */}

      {/* MOBILE OPTIMIZATION START: Mobile Overlay Panels für Squad Monitor & War Room */}
      {isMobile && isRoguelike && (
        <div className={"mobile-squad-overlay " + (isSquadMobileOpen ? 'open' : '')}>
          <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--win)', letterSpacing: '2px', marginBottom: '15px', borderBottom: '1px solid rgba(0,229,255,0.3)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>SQUAD ({playerChars.length}/6)</span>
            <button onClick={() => setIsSquadMobileOpen(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', fontSize: '1rem', cursor: 'pointer' }}>x</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {Array.from({ length: 6 }).map((_, i) => {
              const c = playerChars[i];
              const factions = c && c.faction ? (Array.isArray(c.faction) ? c.faction : [c.faction]) : [];
              return (
                <div key={"msq-" + i} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.08)', borderLeft: "4px solid " + (c ? getRarityColor(c) : '#222') }}>
                  <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '0.9rem', fontWeight: 700, color: c ? '#fff' : '#444', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c ? c.name.toUpperCase() : '--- LEERER SLOT ---'}
                  </div>
                  {c && <div className="mono" style={{ fontSize: '0.75rem', color: getRarityColor(c), flexShrink: 0 }}>GTI {c.gti}</div>}
                  {factions[0] && <div style={{ fontSize: '0.9rem' }}>{getFactionIcon(factions[0])}</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isMobile && isOnline && isCoop && partnerHand.length > 0 && (
        <div className={"mobile-warroom-overlay " + (isWarRoomMobileOpen ? 'open' : '')}>
          <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--ep)', letterSpacing: '2px', marginBottom: '15px', borderBottom: '1px solid rgba(255,215,0,0.3)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', textShadow: '0 0 8px var(--ep)' }}>
            <span>[NEURAL LINK: PARTNER]</span>
            <button onClick={() => setIsWarRoomMobileOpen(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', fontSize: '1rem', cursor: 'pointer' }}>x</button>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
            {partnerHand.map((c, i) => (
              <div key={"mob-ph-" + i} className="mini-card-wrapper" style={{ borderColor: getRarityColor(c) + '44' }}>
                <div className="mini-card-scale" style={{ filter: 'saturate(0.7)' }}>
                  <Card card={c} context="hand" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* MOBILE OPTIMIZATION END */}

     <div className={phoneRun ? "phone-cockpit" : "cockpit-layout"}>
        {/* ── Draw pile ── */}
        <div className="cockpit-draw-column" style={isRoguelike ? { width: '0px', padding: 0, margin: 0, overflow: 'hidden' } : {}}>
          {!isRoguelike && <DrawPile charCount={pDeck.length} effCount={pEffDeck.length}/>}
        </div>
        <div className={phoneRun ? "phone-arena" : "cockpit-arena-column"} style={{ gap: '15px' }}>

          {(isTutorial || isRoguelike) && (
            <div className="match-coach" role="status">
              <span className="match-coach__step">{isTutorial ? `Prolog · Clash ${Math.min(tutorialClashes, tutorialDone + 1) + tutorialOffset} von ${tutorialClashes + tutorialOffset}` : contextLabel || 'Run · Kampf'}</span>
              <span className="match-coach__text">
                {phoneRun && !clashData
                  ? pTurn ? curK ? 'Wähle deine Aktion.' : 'Tippe einen Wert auf deiner Karte an.' : 'Wähle deine Abwehrkarte und Aktion.'
                  : clashData
                  ? 'Hier siehst du, wie der Clash ausgegangen ist. Weiter mit WEITER.'
                  : pTurn
                    ? (!curK
                        ? 'Du greifst an: Tippe auf deiner Karte eine Stärke an. Unten kannst du die Karte wechseln.'
                        : 'Wähle jetzt eine Aktion: ANGREIFEN ist sicher, ALL-IN stark, aber riskant.')
                    : 'Der Gegner greift an. Wähle unten deine Abwehrkarte, dann BLOCKEN (gratis) oder KONTER (2 Energie, schlägt zurück, wenn deine Karte gewinnt).'}
              </span>
            </div>
          )}

          {recoverNotice && (
            <div key={recoverNotice.id} className="match-recover-notice" role="status" onClick={() => setRecoverNotice(null)}>
              <span className="match-recover-notice__title">Erholt</span>
              <span className="match-recover-notice__energy">+{recoverNotice.to - recoverNotice.from} Energie <small>({recoverNotice.from} → {recoverNotice.to})</small></span>
              {(recoverNotice.discarded || recoverNotice.drawn) && (
                <span className="match-recover-notice__cards">
                  {recoverNotice.discarded && <>{recoverNotice.discarded} abgelegt</>}
                  {recoverNotice.discarded && recoverNotice.drawn && ' · '}
                  {recoverNotice.drawn && <>neu: {recoverNotice.drawn}</>}
                </span>
              )}
              <span className="match-recover-notice__next">Der Gegner ist am Zug</span>
            </div>
          )}

          {/* ── HP-Leisten oben (horizontal) ─────────────────────────── */}
          <div className="hp-row">
            <div className="hp-bar-pod">
              <div className="hp-label">
                <span style={{ color: isCoop ? 'var(--ep)' : 'inherit', textShadow: isCoop ? '0 0 8px var(--ep)' : 'none', fontWeight: isCoop ? '900' : 'normal', letterSpacing: isCoop ? '2px' : '0' }}>
                  {isCoop ? 'TEAM HP' : 'DU'}
                </span>
                <span key={`player-hp-${Math.floor(pHP)}`} className="mono hp-val hp-value-change" style={{ color: isCoop ? 'var(--ep)' : 'var(--win)' }}>{Math.floor(pHP)}</span>
              </div>
              <div className="hp-bar-bg">
                <div className={`hp-bar-fill ${isCoop ? 'ep-bg' : 'win-bg'}`} style={{ width: `${(pHP / initialPHP) * 100}%` }} />
              </div>
            </div>
            <div className="hp-divider" />
            <div className="hp-bar-pod">
              <div className="hp-label">
                <span key={`enemy-hp-${Math.floor(aHP)}`} className="mono hp-val hp-value-change" style={{ color: 'var(--lose)' }}>{Math.floor(aHP)}</span>
                <span>GEGNER</span>
              </div>
              <div className="hp-bar-bg">
                <div className="hp-bar-fill lose-bg" style={{ width: `${(aHP / initialAHP) * 100}%` }} />
              </div>
            </div>
          </div>
          
          {/* GHOST MODULE: SYS_SCANNER UI — nur beim ersten Clash pro Node */}
          {(augments || []).some(a => a.type === 'scanner') && matchStats.turns === 0 && aHand.length > 0 && !clashData && (
            <div style={{
              position: 'absolute', top: '100px', left: '-260px', width: '250px', zIndex: 15,
              padding: '10px 16px',
              background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)',
              border: '1px solid rgba(0,229,255,0.2)',
              borderLeft: '3px solid #00e5ff',
              boxShadow: '0 10px 30px rgba(0,0,0,0.8)',
              overflow: 'hidden',
            }}>
              {/* Sweep-Animation */}
              <div style={{
                position: 'absolute', top: 0, left: '-60%', width: '60%', height: '100%',
                background: 'linear-gradient(90deg, transparent, rgba(0,229,255,0.07), transparent)',
                animation: 'scannerSweep 2.5s ease-in-out infinite',
                pointerEvents: 'none',
              }} />
              <style>{`@keyframes scannerSweep { 0%{left:-60%} 100%{left:160%} }`}</style>

              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div className="mono" style={{ fontSize: '0.9rem', color: '#00e5ff', textShadow: '0 0 10px rgba(0,229,255,0.8)' }}>◬</div>
                  <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(0,229,255,0.55)', letterSpacing: '3px' }}>SYS_SCANNER // GEGNER-HAND ENTSCHLÜSSELT</div>
                </div>
                <div className="mono" style={{ fontSize: '0.75rem', color: '#000', background: '#00e5ff', padding: '2px 7px', letterSpacing: '1px', flexShrink: 0 }}>EINMALIG</div>
              </div>

              {/* 3 Karten */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {aHand.slice(0, 3).map((card, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '5px 10px', background: 'rgba(0,229,255,0.05)', border: '1px solid rgba(0,229,255,0.1)' }}>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(0,229,255,0.4)', width: '14px', flexShrink: 0 }}>0{i + 1}</div>
                    <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '0.9rem', fontWeight: 700, color: '#fff', letterSpacing: '1px', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {card?.name.toUpperCase()}
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(0,229,255,0.35)', flexShrink: 0 }}>GTI {card?.gti ?? '—'}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Aktive Krise Banner (Zentriert & Höher) ───────────────────────────────────── */}
          {activeCrisis && (
            <button
              type="button"
              className="crisis-signal"
              aria-label={`Krise ${activeCrisis.name}. ${activeCrisis.desc} Noch ${activeCrisis.turnsLeft} Clashes.`}
              onMouseEnter={() => handleTTEnter('crisis')}
              onMouseLeave={handleTTLeave}
              onClick={() => handleTTTap('crisis')}
            >
              <span className="crisis-signal__mark" aria-hidden="true">!</span>
              <span className="crisis-signal__content">
                <span className="crisis-signal__eyebrow">SYSTEMSIGNAL · {activeCrisis.turnsLeft} CLASH{activeCrisis.turnsLeft === 1 ? '' : 'ES'}</span>
                <span className="crisis-signal__name">{activeCrisis.name}</span>
                {activeCrisis.id === 'SHADOW_LEAK' && (
                  <span className="crisis-signal__intel">TAKTIK OFFEN · {(pTurn ? aEffHand[0] : pEffHand[0])?.name || 'KEINE Taktik aktiv'}</span>
                )}
              </span>
              <span className="crisis-signal__meter" aria-hidden="true">
                <span style={{ width: `${(activeCrisis.turnsLeft / activeCrisis.maxTurns) * 100}%` }} />
              </span>
            </button>
          )}
          {/* ── Arena: ⚡ links | Karte | KRISE rechts ───────────────── */}
           {phoneRun ? (
             <PhoneBattleCard key={activeCard?.id || activeCard?.name} card={activeCard} target={phoneFaceRef} selectedStat={curK}>
               {battleCard}
             </PhoneBattleCard>
           ) : <><div className="arena-row">
            <div className="arena-side-bars left-bars">
              {/* MOBILE OPTIMIZATION START: onClick für Mobile-Tooltips, onMouseEnter/Leave für Desktop */}
              <div className="bar-pod" style={{ '--accent': 'var(--ep)', position: 'relative', cursor: 'help' }}
                onMouseEnter={() => handleTTEnter('ep')}
                onMouseLeave={() => handleTTLeave()}
                onClick={() => handleTTTap('ep')}
              >
                <div className="v-bar-label">ENERGIE</div>
                <div className="energy-pips" aria-label={`${pEP} von ${MAX_ENERGY} Energie`}>
                  {Array.from({ length: MAX_ENERGY }, (_, index) => (
                    <span
                      key={index}
                      className={`energy-pip ${index < pEP ? 'is-filled' : ''}`}
                      style={{ '--pip-delay': `${index * 24}ms` }}
                    />
                  ))}
                </div>
                <div key={`energy-${pEP}`} className="v-bar-val energy-value-change">{pEP}</div>
              </div>
            </div>

            <div
              key={activeCard?.id || activeCard?.name || activeIdx}
              className="arena-card-wrapper"
              data-selected-stat={curK || ''}
            >
              {battleCard}
            </div>

          </div>

          {/* HANDKARTEN UNTER DER ARENA */}
          <div className="hand-hub" style={{ position: 'relative', marginTop: '5px' }}>
            
            <div className="hand-grid">
              {pHand.map((c, i) => {
                const isActive = i === activeIdx;
                return (
                  <div
                    key={i}
                    className={`hand-card-wrapper ${isActive ? 'active' : ''} ${justDrawnIdx === i ? 'card-just-drawn' : ''}`}
                    style={{ '--fan': i - (pHand.length - 1) / 2, '--fan-abs': Math.abs(i - (pHand.length - 1) / 2) }}
                    onClick={() => { playSound('click'); setActiveIdx(i); }}
                    aria-label={`${c.name}${isActive ? ', ausgewählt' : ', auswählen'}`}
                  >
                    <div style={{ width: '100%', height: '100%' }}>
                      <Card card={c} context="hand" activeFactions={pActiveFactions} apexBuffs={pApexBuffs} activeEffect={activeEffObj} />
                    </div>
                    {isActive && <div className="hand-card-glow-char" />}
                  </div>
                );
              })}
            </div>

            <div className="hand-hub__tactics">
            <div className="tactic-separator"></div>

            <div className="tactic-grid" style={{ display: 'flex', alignItems: 'center' }}>
              {pEffHand[0] ? (
                <div
                  className={`hand-card-wrapper ${activeEffObj ? 'active' : ''}`}
                  onClick={handleToggleEffect}
                  style={{ position: 'relative' }}
                  onMouseEnter={() => setHoveredEl('tactic')}
                  onMouseLeave={() => setHoveredEl(null)}
                >
                  <div style={{ width: '100%', height: '100%' }}>
                    <Card card={pEffHand[0]} context="hand" activeFactions={pActiveFactions} />
                  </div>
                  {activeEffObj && <div className="hand-card-glow-eff" />}
                </div>
              ) : (
                <div className="empty-tactic-slot" style={{ flexDirection: 'column', gap: '8px' }}>
                  <span className="mono">LEER</span>
                  {pEffHand.length === 0 && pEffDeck.length === 0 && pEffDiscard.length > 0 && (
                    <button 
                      onClick={handleReloadTactics}
                      disabled={pEP < TACTIC_RECYCLE_COST}
                      style={{ background: 'transparent', border: '1px solid var(--eff-col)', color: 'var(--eff-col)', fontSize: '0.75rem', padding: '4px 6px', cursor: pEP >= TACTIC_RECYCLE_COST ? 'pointer' : 'not-allowed', opacity: pEP >= TACTIC_RECYCLE_COST ? 1 : 0.4, borderRadius: '4px', zIndex: 10, letterSpacing: '1px', fontWeight: 'bold' }}
                    >
                      MISCHEN (-{TACTIC_RECYCLE_COST}⚡)
                    </button>
                  )}
                </div>
              )}

            </div>
            </div>
          </div>
          <div className="mono match-deck-meta">
            DECK: {pDeck.length} · TAKTIKEN: {pEffDeck.length} · ABLAGE: {pEffDiscard.length}
          </div>
          </>}
        </div>

        <div className={phoneRun ? "phone-actions-wrap" : "cockpit-action-column"}>
          <div className={phoneRun ? "phone-actions" : "action-container"}>
            {curK && !myLockedAction && !syncBarrier && (
              <div className="match-attack-readout" aria-live="polite">
                <span className="match-attack-readout__kicker">{pTurn ? 'Dein Angriff' : 'Gegner greift an mit'}</span>
                <span className="match-attack-readout__stat">{STAT_META[curK]?.label || curK}</span>
                <span className="match-attack-readout__value">
                  {pTurn ? 'Dein Wert' : 'Deine Abwehr'}{' '}
                <strong>{getMatchCombatValue({ card: activeCard, category: curK, effect: activeEffObj, activeFactions: pActiveFactions, passiveBuffs: pApexBuffs }, activeCrisis, pTurn)}</strong>
                </span>
              </div>
            )}
            {!myLockedAction && (!curK || !pTurn) && (
              <div className="match-action-kicker">
                {!curK
                  ? 'STAT AUF KARTE WÄHLEN'
                  : `${formatActionName(incomingAction)} ABWEHREN`}
              </div>
            )}
            {syncBarrier ? (
               <div className="match-wait-state">
                  <div className="match-wait-state__pulse" />
                  <div className="mono">TEAM WIRD SYNCHRONISIERT</div>
               </div>
            ) : myLockedAction ? (
               <div className="match-wait-state is-locked">
                  <div className="match-wait-state__check">✓</div>
                  <div className="mono">{formatActionName(myLockedAction.action)}</div>
                  <div className="match-wait-state__meta">{myLockedAction.category.toUpperCase()}</div>

                  {(isOnline && (isCoop ? (partnerActions.length < squadSize - 1) : !remoteActionData)) ? (
                     <button 
                        onClick={handleCancelAction} 
                        className="match-cancel-action"
                     >
                        ÄNDERN
                     </button>
                  ) : (
                     <div className="match-wait-state__meta is-waiting">
                        {isOnline ? 'WARTE AUF GEGNER' : 'WIRD BERECHNET'}
                     </div>
                  )}
               </div>
            ) : pTurn ? (
              <>
                <div className="combat-action-option combat-action-option--recover">
                  <button className="btn-act btn-recover" aria-describedby="combat-action-hint-recover" onClick={(e) => { e.stopPropagation(); executeAction('erholen'); }}>
                    <span className="act-title">ERHOLEN</span>
                    <span className="act-cost">+{RECOVER_TOTAL_ENERGY}⚡</span>
                  </button>
                  <CombatActionHint
                    id="combat-action-hint-recover"
                    note="Tauscht deine aktive Karte. Kein Angriff; du erhältst Energie."
                  />
                </div>
                <div className="combat-action-option combat-action-option--attack">
                  <button className="btn-act btn-primary" aria-describedby="combat-action-hint-attack" disabled={!canStd} onClick={(e) => { e.stopPropagation(); canStd && executeAction('std'); }}>
                    <span className="act-title">ANGREIFEN</span>
                    <span className="act-cost">-{actionCosts.std}⚡</span>
                  </button>
                  <CombatActionHint
                    id="combat-action-hint-attack"
                    note="Verlässlicher Angriff. Der Grundschaden steigt mit deinem Stat-Vorsprung."
                  />
                </div>
                <div className="combat-action-option combat-action-option--allin">
                  <button className="btn-act btn-danger" aria-describedby="combat-action-hint-allin" disabled={!canAllIn} onClick={(e) => { e.stopPropagation(); canAllIn && executeAction('allin'); }}>
                    <span className="act-title">ALL-IN</span>
                    <span className="act-cost">-{actionCosts.allin}⚡</span>
                  </button>
                  <CombatActionHint
                    id="combat-action-hint-allin"
                    note="Doppelter Schaden. Aber Achtung: Verlierst du gegen einen Konter, bekommst du auch doppelt."
                  />
                </div>
              </>
            ) : (
              <>
                <div className="combat-action-option combat-action-option--block">
                  <button className="btn-act btn-primary" aria-describedby="combat-action-hint-block" disabled={!(canBlock && canDefend)} onClick={(e) => { e.stopPropagation(); canBlock && canDefend && executeAction('block'); }}>
                    <span className="act-title">BLOCKEN</span>
                    <span className="act-cost">{actionCosts.block === 0 ? '0' : `-${actionCosts.block}`}⚡</span>
                  </button>
                  <CombatActionHint
                    id="combat-action-hint-block"
                    note="Sichere Abwehr. Gewinnst du den Clash, passiert nichts. Verlierst du, fängt der Block 10 Schaden ab."
                  />
                </div>
                <div className="combat-action-option combat-action-option--counter">
                  <button className="btn-act btn-danger" aria-describedby="combat-action-hint-counter" disabled={!(canKonter && canDefend)} onClick={(e) => { e.stopPropagation(); canKonter && canDefend && executeAction('konter'); }}>
                    <span className="act-title">KONTER</span>
                    <span className="act-cost">-{actionCosts.konter}⚡</span>
                  </button>
                  <CombatActionHint
                    id="combat-action-hint-counter"
                    note="Wie Blocken, fängt 10 ab. Gewinnst du den Clash, bekommt der Angreifer den Schaden."
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {phoneRun && <PhoneHand
          hand={pHand} activeIndex={activeIdx} selectCard={index => { playSound('click'); setActiveIdx(index); }}
          tactic={pEffHand[0]} tacticActive={activeEffObj} toggleTactic={handleToggleEffect}
          target={phoneFaceRef} reload={handleReloadTactics} recycleCost={TACTIC_RECYCLE_COST} energy={pEP}
          canRecycle={!pEffDeck.length && pEffDiscard.length > 0}
          activeFactions={pActiveFactions} apexBuffs={pApexBuffs} activeEffect={activeEffObj}
        />}
        <aside className="match-enemy-panel" aria-label="Gegner">
          <span className="match-enemy-panel__label">{pTurn ? 'Gegner verteidigt' : 'Gegner greift an'}</span>
          <div className="match-enemy-panel__card" aria-hidden="true">
            <span className="match-enemy-panel__mark">AOC</span>
            <span className="match-enemy-panel__hidden">Verdeckt</span>
          </div>
          {(!isOnline || isCoop) && (
            <span className="match-enemy-panel__meta">Hand: {aHand.length}</span>
          )}
        </aside>
      </div>

      {/* Empfänger-Animation: Karte fliegt vom War Room (oben links) zur Hand (unten mitte) */}
      {incomingCannonData && (
          <div style={{
              position: 'fixed',
              // Start: War Room oben links → Ende: Handbereich unten mitte
              left: incomingCannonData.active ? 'calc(50% - 75px)' : '5%',
              top:  incomingCannonData.active ? '60vh'             : '10vh',
              // Klein starten (wie eine War-Room-Miniaturkarte), Normalgröße beim Ankommen
              transform: incomingCannonData.active ? 'scale(1)' : 'scale(0.22)',
              // Halbtransparent beim Abflug, voll sichtbar beim Landen
              opacity: incomingCannonData.active ? 1 : 0.55,
              // Kurz warten, dann gleitend beschleunigen (ease-in → ease-out Kurve)
              transition: [
                'left    0.75s cubic-bezier(0.4, 0.0, 0.2, 1)',
                'top     0.75s cubic-bezier(0.4, 0.0, 0.2, 1)',
                'transform 0.75s cubic-bezier(0.4, 0.0, 0.2, 1)',
                'opacity 0.5s ease-out',
              ].join(', '),
              zIndex: 9999,
              pointerEvents: 'none',
              transformOrigin: 'top left',
          }}>
              {/* Karten-Preview mit Cyan-Glow (Neural Link Farbe) */}
              <div style={{
                  position: 'relative', width: '150px', height: '210px',
                  borderRadius: '8px', border: '2px solid #00e5ff',
                  boxShadow: '0 0 30px rgba(0,229,255,0.7), 0 0 60px rgba(0,229,255,0.3)',
                  overflow: 'hidden',
              }}>
                  <div style={{
                      position: 'absolute', inset: 0,
                      background: 'linear-gradient(135deg, rgba(0,229,255,0.35), rgba(188,19,254,0.2))',
                      opacity: 0.85, mixBlendMode: 'screen', zIndex: 10,
                  }} />
                  <div style={{ transform: 'scale(0.41)', transformOrigin: 'top left', pointerEvents: 'none' }}>
                      <Card card={incomingCannonData.card} context="hand" />
                  </div>
              </div>

              {/* Label */}
              <div className="mono" style={{
                  position: 'absolute', top: '-28px', left: '50%',
                  transform: 'translateX(-50%)',
                  color: '#00e5ff', fontSize: '0.85rem', fontWeight: 700,
                  textShadow: '0 0 12px #00e5ff', whiteSpace: 'nowrap',
                  letterSpacing: '2px', opacity: incomingCannonData.active ? 1 : 0,
                  transition: 'opacity 0.4s ease-out 0.3s',
              }}>
                  ↓ NEURAL LINK TRANSFER
              </div>

              {/* Datenstrom-Trail: zieht eine Linie zurück Richtung War Room (oben links) */}
              {!incomingCannonData.active && (
                  <div style={{
                      position: 'absolute', top: '0', left: '0',
                      width: '3px', height: '80px',
                      background: 'linear-gradient(to top, #00e5ff, transparent)',
                      filter: 'blur(2px)', transform: 'translateX(72px)',
                  }} />
              )}
          </div>
      )}

      {cannonAnimData && (
          <div style={{
              position: 'fixed', left: '15%',
              bottom: cannonAnimData.active ? '70vh' : '20vh',
              transform: cannonAnimData.active ? 'scale(0.3)' : 'scale(1)',
              opacity: cannonAnimData.active ? 0 : 1,
              transition: 'all 0.6s cubic-bezier(0.5, 0, 0.2, 1)',
              zIndex: 9999, pointerEvents: 'none'
          }}>
              <div style={{ position: 'relative', width: '150px', height: '210px', borderRadius: '8px', border: '2px solid #bc13fe', boxShadow: '0 0 40px #bc13fe', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(188,19,254,0.4), #00e5ff)', opacity: 0.9, mixBlendMode: 'screen', zIndex: 10 }} />
                  <div style={{ transform: 'scale(0.41)', transformOrigin: 'top left' }}>
                       <Card card={cannonAnimData.card} context="hand" />
                  </div>
              </div>
              <div className="mono" style={{ position: 'absolute', top: '-30px', left: '50%', transform: 'translateX(-50%)', color: '#00e5ff', fontSize: '1.2rem', fontWeight: 'bold', textShadow: '0 0 15px #00e5ff', whiteSpace: 'nowrap' }}>
                  UPLOADING TO NEURAL LINK...
              </div>
              <div style={{ position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', width: '6px', height: '300px', background: 'linear-gradient(to bottom, #bc13fe, transparent)', filter: 'blur(3px)' }} />
          </div>
      )}

      {/* ── CO-OP TRADE ANIMATIONEN ── */}
      {tradeLevelUpData && (
        <div style={{
          position: 'fixed', top: '45%', left: '50%', transform: 'translate(-50%, -50%)',
          zIndex: 100000, pointerEvents: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center',
          animation: 'tradeLevelUpIn 2.5s ease-out forwards'
        }}>
          <style>{`
            @keyframes tradeLevelUpIn {
              0% { opacity: 0; transform: translate(-50%, -40%) scale(0.8); }
              10% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); filter: drop-shadow(0 0 50px var(--win)); }
              20% { transform: translate(-50%, -50%) scale(1.1); filter: drop-shadow(0 0 30px var(--win)); }
              80% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
              100% { opacity: 0; transform: translate(-50%, -60%) scale(0.9); }
            }
          `}</style>
          <div className="mono" style={{ fontSize: '2.5rem', color: 'var(--win)', textShadow: '0 0 30px var(--win)', fontWeight: 900, letterSpacing: '4px', marginBottom: '15px' }}>
            MERGE SUCCESSFUL
          </div>
          {/* FIX: Container vergrößert auf 280x392, Scale auf 0.777 */}
          <div style={{ position: 'relative', width: '280px', height: '392px', borderRadius: '12px', border: '3px solid var(--win)', boxShadow: '0 0 60px rgba(0,229,255,0.7)', overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#000' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,229,255,0.15)', zIndex: 10, mixBlendMode: 'screen', animation: 'pulse 0.5s infinite' }} />
            <div style={{ transform: 'scale(0.9)', transformOrigin: 'center center', width: '360px', height: '504px' }}>
              <Card card={tradeLevelUpData.card} context="hand" />
            </div>
          </div>
          <div className="mono" style={{ marginTop: '20px', padding: '10px 30px', background: 'rgba(0,0,0,0.8)', border: '1px solid var(--win)', borderRadius: '6px', color: '#fff', fontSize: '1.4rem', fontWeight: 'bold', boxShadow: '0 0 20px var(--win)' }}>
            UPGRADED TO LVL {tradeLevelUpData.card.level}
          </div>
        </div>
      )}

      {tradeBonusCard && (
        <div style={{
          position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          zIndex: 99999, pointerEvents: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center',
          animation: 'tradeBonusIn 3.5s ease-out forwards'
        }}>
          <style>{`
            @keyframes tradeBonusIn {
              0% { opacity: 0; transform: translate(-50%, 50vh) scale(0.5); }
              12% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); filter: drop-shadow(0 0 60px #bc13fe); }
              20% { transform: translate(-50%, -50%) scale(1.1); filter: drop-shadow(0 0 40px #bc13fe); }
              85% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
              100% { opacity: 0; transform: translate(-20vw, 30vh) scale(0.3); }
            }
          `}</style>
          <div className="mono" style={{ fontSize: '1.6rem', color: '#bc13fe', textShadow: '0 0 20px #bc13fe', fontWeight: 900, letterSpacing: '2px', marginBottom: '15px', background: 'rgba(0,0,0,0.95)', padding: '10px 30px', borderRadius: '4px', border: '1px solid #bc13fe', boxShadow: '0 0 25px rgba(188,19,254,0.4)' }}>
            + SYSTEM COMPENSATOR
          </div>
          {/* FIX: Scale auf 0.95 erhöht für maximale Füllung des 300px Rahmens */}
          <div style={{ position: 'relative', width: '300px', height: '420px', borderRadius: '12px', border: '3px solid #bc13fe', boxShadow: '0 0 60px rgba(188,19,254,0.7)', overflow: 'hidden', background: '#000', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
             <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(45deg, transparent, rgba(188,19,254,0.2), transparent)', zIndex: 10, animation: 'scanline 2s linear infinite' }} />
            <div style={{ transform: 'scale(0.95)', transformOrigin: 'center center', width: '360px', height: '504px' }}>
              <Card card={tradeBonusCard} context="hand" />
            </div>
          </div>
        </div>
      )}

      {showCrisisIntro && (
        <div className="crisis-alert-backdrop">
          <section className="crisis-alert" role="alertdialog" aria-modal="true" aria-labelledby="crisis-alert-title" aria-describedby="crisis-alert-copy">
            <div className="crisis-alert__index"><span>AO / KRISENMELDUNG</span><span>LIVE</span></div>
            <div className="crisis-alert__rule" aria-hidden="true"><span /></div>
            <p className="crisis-alert__eyebrow">UNVORHERGESEHENE STÖRUNG</p>
            <h2 id="crisis-alert-title" className="crisis-alert__title">{showCrisisIntro.name}</h2>
            <p id="crisis-alert-copy" className="crisis-alert__copy">{showCrisisIntro.desc}</p>
            <div className="crisis-alert__footer">
              <span>{showCrisisIntro.turnsLeft} CLASHES · EFFEKT AKTIV</span>
              <button type="button" className="crisis-alert__dismiss" onClick={() => setShowCrisisIntro(null)}>VERSTANDEN <span aria-hidden="true">↗</span></button>
            </div>
          </section>
        </div>
      )}

      {clashData && !showCrisisIntro && (
        <div
          className={`clash-resolution-screen ${clashAnim ? 'is-resolving' : ''}`}
          data-clash-phase={clashPhase}
          role="dialog"
          aria-modal="true"
          aria-label="Clash-Ergebnis"
          style={{
          position: 'fixed', inset: 0, zIndex: 25000,
          background: 'rgba(3,1,10,0.97)',
          display: 'flex', flexDirection: 'column',
          fontFamily: "'IBM Plex Mono', monospace",
          overflow: 'hidden'
        }}>

          {/* ── RULES & SETTINGS — oben rechts ── */}
          {!isMobile && (
            <div style={{ position: 'absolute', top: '14px', right: '18px', zIndex: 200, display: 'flex', gap: '10px' }}>
              <button
                onClick={onShowRules}
              style={{
                background: 'rgba(0,0,0,0.8)', border: '1px solid #444',
                color: '#666', padding: '5px 14px',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '0.75rem', letterSpacing: '2px', cursor: 'pointer',
                transition: 'color 0.2s, border-color 0.2s',
              }}
              onMouseEnter={e => { e.currentTarget.style.color='#ccc'; e.currentTarget.style.borderColor='#888'; }}
              onMouseLeave={e => { e.currentTarget.style.color='#666'; e.currentTarget.style.borderColor='#444'; }}
            >REGELN</button>
            <button
              onClick={onShowSettings}
              style={{
                background: 'rgba(0,0,0,0.8)', border: '1px solid #444',
                color: '#666', padding: '5px 10px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', transition: 'color 0.2s, border-color 0.2s',
              }}
              onMouseEnter={e => { e.currentTarget.style.color='#ccc'; e.currentTarget.style.borderColor='#888'; }}
              onMouseLeave={e => { e.currentTarget.style.color='#666'; e.currentTarget.style.borderColor='#444'; }}
            ><Settings size={14} /></button>
            </div>
          )}

          {/* ── HEADER: Titel + breite HP-Leisten ── */}
          <div style={{
            flexShrink: 0, padding: '16px 5vw 12px',
            background: 'rgba(0,0,0,0.55)',
            borderBottom: '1px solid rgba(255,255,255,0.05)',
          }}>
            <div style={{
              fontFamily: "'Barlow Condensed',sans-serif", fontWeight: 900,
              fontSize: '0.75rem', letterSpacing: '10px',
              color: 'rgba(255,255,255,0.25)', textAlign: 'center',
              marginBottom: '14px',
            }}>
              CLASH
            </div>

            {/* HP-Balken nebeneinander, je ~45% Breite */}
            <div style={{ display: 'flex', gap: '20px', alignItems: 'stretch' }}>

              {/* Spieler HP */}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '8px' }}>
                  <span className="mono" style={{ fontSize: '0.8rem', color: isCoop ? 'var(--ep)' : 'var(--win)', letterSpacing: '3px', fontWeight: 900 }}>
                    {isCoop ? 'TEAM HP' : 'DU'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    {clashAnim && playerHpLost > 0 && (
                      <span className="mono clash-hp-damage-pop" style={{ fontSize: '1.4rem', color: 'var(--match-red)', background: 'rgba(235,75,68,0.12)', padding: '2px 10px', borderRadius: '4px', border: '1px solid var(--match-red)', fontWeight: 900, textShadow: 'none' }}>
                        -{playerHpLost}
                      </span>
                    )}
                    <b className="mono clash-hp-value clash-hp-value--player" style={{
                      fontSize: '2rem', color: isCoop ? 'var(--ep)' : 'var(--win)',
                      textShadow: `0 0 20px ${isCoop ? 'var(--ep)' : 'var(--win)'}`,
                      letterSpacing: '2px', lineHeight: '1'
                    }}>
                      {Math.floor(clashAnim ? clashData.newPHP : clashData.oldPHP)}
                    </b>
                  </div>
                </div>
                <div className="clash-hp-track" style={{ height: '22px', background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', overflow: 'hidden', boxShadow: 'inset 0 0 10px rgba(0,0,0,0.8)' }}>
                  <div style={{ display: 'flex', height: '100%', width: `${(clashData.oldPHP / initialPHP) * 100}%`, transition: 'width 0.25s linear' }}>
                    <div className="clash-hp-fill clash-hp-fill--player" style={{
                      height: '100%',
                      width: `${(clashAnim ? clashData.newPHP : clashData.oldPHP) / Math.max(1, clashData.oldPHP) * 100}%`,
                      background: isCoop ? 'var(--ep)' : 'var(--win)',
                      boxShadow: `0 0 15px ${isCoop ? 'var(--ep)' : 'var(--win)'}, inset 0 0 10px rgba(255,255,255,0.5)`,
                      transition: 'width 0.25s linear',
                    }}/>
                    <div className="clash-hp-damage" style={{
                      height: '100%',
                      width: `${(clashAnim ? clashData.dmgP : 0) / Math.max(1, clashData.oldPHP) * 100}%`,
                      background: 'var(--lose)',
                      transition: 'width 0.25s linear',
                    }}/>
                    {isCoop && clashData.partners?.map((p, idx) => (
                      <div key={`php-${idx}`} style={{
                        height: '100%',
                        width: `${(clashAnim ? (p.dmgP || 0) : 0) / Math.max(1, clashData.oldPHP) * 100}%`,
                        background: idx === 0 ? '#bc13fe' : '#ffd700',
                        transition: 'width 0.25s linear',
                      }}/>
                    ))}
                  </div>
                </div>
                {/* Co-Op Schadensaufschlüsselung (Multiplayer) */}
                {isCoop && clashAnim && (clashData.dmgP > 0 || clashData.partners?.some(p => p.dmgP > 0)) && (
                  <div style={{ display: 'flex', gap: '15px', marginTop: '10px' }}>
                    {clashData.dmgP > 0 && (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                        <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>YOU</span>
                        <span className="mono" style={{ fontSize: '1.2rem', color: 'var(--lose)', fontWeight: 'bold', textShadow: '0 0 10px rgba(255,0,50,0.6)' }}>-{clashData.dmgP}</span>
                      </div>
                    )}
                    {clashData.partners?.map((p, idx) => p.dmgP > 0 && (
                      <React.Fragment key={`pdmg-${idx}`}>
                        <div style={{ width: '2px', background: 'rgba(255,255,255,0.1)' }} />
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                          <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>{p.username?.substring(0,6).toUpperCase() || `MATE ${idx+1}`}</span>
                          <span className="mono" style={{ fontSize: '1.2rem', color: idx === 0 ? '#bc13fe' : '#ffd700', fontWeight: 'bold', textShadow: `0 0 10px ${idx === 0 ? 'rgba(188,19,254,0.6)' : 'rgba(255,215,0,0.6)'}` }}>-{p.dmgP}</span>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ width: '1px', background: 'rgba(255,255,255,0.08)', flexShrink: 0 }}/>

              {/* Gegner HP */}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '8px' }}>
                  <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--lose)', letterSpacing: '3px', fontWeight: 900 }}>
                    {isCoop ? 'BOSS HP' : 'GEGNER'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    {clashAnim && enemyHpLost > 0 && (
                      <span className="mono clash-hp-damage-pop" style={{ fontSize: '1.4rem', color: 'var(--match-red)', background: 'rgba(235,75,68,0.12)', padding: '2px 10px', borderRadius: '4px', border: '1px solid var(--match-red)', fontWeight: 900, textShadow: 'none' }}>
                        -{enemyHpLost}
                      </span>
                    )}
                    <b className="mono clash-hp-value clash-hp-value--enemy" style={{ fontSize: '2rem', color: 'var(--lose)', textShadow: '0 0 20px var(--lose)', letterSpacing: '2px', lineHeight: '1' }}>
                      {Math.floor(clashAnim ? clashData.newAHP : clashData.oldAHP)}
                    </b>
                  </div>
                </div>
                <div className="clash-hp-track" style={{ height: '22px', background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', overflow: 'hidden', boxShadow: 'inset 0 0 10px rgba(0,0,0,0.8)' }}>
                  <div style={{ display: 'flex', height: '100%', width: `${(clashData.oldAHP / initialAHP) * 100}%`, transition: 'width 0.25s linear' }}>
                    <div className="clash-hp-fill clash-hp-fill--enemy" style={{
                      height: '100%',
                      width: `${(clashAnim ? clashData.newAHP : clashData.oldAHP) / Math.max(1, clashData.oldAHP) * 100}%`,
                      background: 'var(--lose)',
                      boxShadow: '0 0 15px var(--lose), inset 0 0 10px rgba(255,255,255,0.5)',
                      transition: 'width 0.25s linear',
                    }}/>
                    <div className="clash-hp-damage clash-hp-damage--enemy" style={{
                      height: '100%',
                      width: `${(clashAnim ? clashData.dmgA : 0) / Math.max(1, clashData.oldAHP) * 100}%`,
                      background: 'var(--win)',
                      transition: 'width 0.25s linear',
                    }}/>
                    {isCoop && clashData.partners?.map((p, idx) => (
                      <div key={`ahp-${idx}`} style={{
                        height: '100%',
                        width: `${(clashAnim ? (p.dmgA || 0) : 0) / Math.max(1, clashData.oldAHP) * 100}%`,
                        background: idx === 0 ? '#bc13fe' : '#ffd700',
                        transition: 'width 0.25s linear',
                      }}/>
                    ))}
                  </div>
                </div>
                {/* Co-Op Boss-Schadensaufschlüsselung (Multiplayer) */}
                {isCoop && clashAnim && (clashData.dmgA > 0 || clashData.partners?.some(p => p.dmgA > 0)) && (
                  <div style={{ display: 'flex', gap: '15px', marginTop: '10px', justifyContent: 'flex-end' }}>
                    {clashData.dmgA > 0 && (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                        <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>YOU</span>
                        <span className="mono" style={{ fontSize: '1.2rem', color: 'var(--win)', fontWeight: 'bold', textShadow: '0 0 10px rgba(0,229,255,0.6)' }}>-{clashData.dmgA}</span>
                      </div>
                    )}
                    {clashData.partners?.map((p, idx) => p.dmgA > 0 && (
                      <React.Fragment key={`admg-${idx}`}>
                        <div style={{ width: '2px', background: 'rgba(255,255,255,0.1)' }} />
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                          <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>{p.username?.substring(0,6).toUpperCase() || `MATE ${idx+1}`}</span>
                          <span className="mono" style={{ fontSize: '1.2rem', color: idx === 0 ? '#bc13fe' : '#ffd700', fontWeight: 'bold', textShadow: `0 0 10px ${idx === 0 ? 'rgba(188,19,254,0.6)' : 'rgba(255,215,0,0.6)'}` }}>-{p.dmgA}</span>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Kategorie — minimal, unter den Balken */}
            {!isCoop && (
              <div className="mono" style={{
                textAlign: 'center', marginTop: '9px',
                fontSize: '0.75rem', color: 'rgba(255,255,255,0.18)', letterSpacing: '4px',
              }}>
                ▸ {CAT_CONFIG[clashData.categoryKey]?.name?.toUpperCase()}
              </div>
            )}
          </div>

          {/* ── KARTEN — DUAL CLASH ODER SINGLE CLASH ── */}
          <div ref={clashStageRef} className="clash-stage" style={{
            flex: 1, display: 'flex', alignItems: 'center',
            maxHeight: '75vh',
            justifyContent: 'center', gap: isMobile ? '10px' : (isCoop ? '0vw' : '8vw'),
            padding: isMobile ? '10px 0' : '40px 0', position: 'relative', minHeight: 0, width: '100%'
          }}>
            {!isCoop && ['launch', 'impact'].includes(clashPhase) && clashFloaters.length === 2 && (
              <div className={`clash-flight-layer clash-flight-layer--${clashPhase}`} aria-hidden="true">
                {clashFloaters.map(floater => {
                  const playerValue = floater.side === 'player';
                  const isAttacker = !['BLOCK', 'KONTER'].includes(playerValue ? clashData.pAct : clashData.aAct);
                  const value = playerValue ? clashData.pV : clashData.aV;
                  const Icon = isAttacker ? Sword : Shield;
                  return (
                    <span
                      key={floater.side}
                      className={`clash-flight-value ${isAttacker ? 'is-attack' : 'is-block'}`}
                      style={{
                        left: floater.x,
                        top: floater.y,
                        '--clash-dx': `${floater.dx}px`,
                        '--clash-dy': `${floater.dy}px`,
                      }}
                    >
                      <Icon aria-hidden="true" />{value}
                    </span>
                  );
                })}
              </div>
            )}
            {isCoop && clashData.partners ? (
              // 3-PLAYER UNIFIED SPLIT SCREEN (CO-OP)
              <div style={{ display: 'flex', width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', gap: '2vw', overflowX: 'auto', padding: '0 2vw' }}>
                
                {/* DEIN CLASH */}
                <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '2vh', alignItems: 'center', flexShrink: 0, paddingRight: '2vw', borderRight: '2px dashed rgba(255,255,255,0.1)' }}>
                  
                  {/* DU Header */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none', zIndex: 50 }}>
                    <div className="mono" style={{ background: 'rgba(0,229,255,0.08)', border: '1px solid rgba(0,229,255,0.3)', padding: '4px 24px', borderRadius: '4px', color: 'var(--win)', fontSize: '0.9rem', fontWeight: 900, letterSpacing: '4px', boxShadow: '0 0 20px rgba(0,229,255,0.1)', textShadow: '0 0 10px var(--win)', backdropFilter: 'blur(4px)' }}>
                      AGENT // DU
                    </div>
                    <div className="mono" style={{ fontSize: '0.75rem', color: '#888', letterSpacing: '3px', marginTop: '6px', background: 'rgba(0,0,0,0.6)', padding: '3px 12px', borderRadius: '12px', border: '1px solid #333' }}>
                      <span style={{ color: 'var(--win)' }}>{CAT_CONFIG[clashData.categoryKey]?.name?.toUpperCase()}</span>
                    </div>
                  </div>

                  {/* Cards Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1vw' }}>
                    {/* Deine Karte */}
                    <div style={{ position: 'relative', flexShrink: 0, width: '360px', height: '504px', zIndex: localWins ? 10 : 1, transform: localIsLoser ? `scale(${clashData.partners.length > 1 ? 0.38 : 0.48})` : `scale(${clashData.partners.length > 1 ? 0.45 : 0.55})`, transformOrigin: 'center right', filter: localIsLoser ? 'grayscale(75%) opacity(0.5)' : 'none', transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>
                      <div style={{ position: 'absolute', top: '-28px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, background: '#000', color: 'var(--ep)', padding: '5px 20px', border: `2px solid ${localWins ? 'var(--win)' : '#555'}`, fontWeight: 900, fontSize: '1rem', letterSpacing: '2px', boxShadow: localWins ? '0 0 14px rgba(0,229,255,0.4)' : 'none', whiteSpace: 'nowrap' }}>{clashData.pAct}</div>
                      <Card card={clashData.pc} context="game" isPlayerTurn={pTurn} activeFactions={clashData.pActiveFactions || pActiveFactions} apexBuffs={clashData.pApexBuffs || pApexBuffs} activeEffect={clashData.pEffObj} activeCrisis={activeCrisis} curCategory={clashData.categoryKey} />
                      {clashAnim && clashData.dmgP > 0 && <div className="dmg-popup show" style={{ fontSize: '8rem', color: 'var(--lose)', fontWeight: 900, textShadow: '0 0 40px rgba(255,0,50,0.8), 0 0 10px #000', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 40 }}>-{clashData.dmgP}</div>}
                    </div>

                    {/* VS Stats (Du) */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 5, padding: '0 10px', minWidth: '70px' }}>
                      <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--win)', opacity: (localWins || clashData.pV === clashData.aV) ? 1 : 0.4 }}>{clashData.pV}</div>
                      <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#888', margin: '5px 0' }}>VS</div>
                      <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--lose)', opacity: (remoteWins || clashData.pV === clashData.aV) ? 1 : 0.4 }}>{clashData.aV}</div>
                    </div>

                    {/* Gegner-Karte (Deine KI) */}
                    <div style={{ position: 'relative', flexShrink: 0, width: '360px', height: '504px', zIndex: remoteWins ? 10 : 1, transform: remoteIsLoser ? `scale(${clashData.partners.length > 1 ? 0.38 : 0.48})` : `scale(${clashData.partners.length > 1 ? 0.45 : 0.55})`, transformOrigin: 'center left', filter: remoteIsLoser ? 'grayscale(75%) opacity(0.5)' : 'none', transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>
                      <div style={{ position: 'absolute', top: '-28px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, background: '#000', color: 'var(--ep)', padding: '5px 20px', border: `2px solid ${remoteWins ? 'var(--lose)' : '#555'}`, fontWeight: 900, fontSize: '1rem', letterSpacing: '2px', boxShadow: remoteWins ? '0 0 14px rgba(255,0,50,0.4)' : 'none', whiteSpace: 'nowrap' }}>{clashData.aAct}</div>
                      <Card card={clashData.ac} context="game" isPlayerTurn={!pTurn} activeFactions={clashData.aActiveFactions || aActiveFactions} apexBuffs={clashData.aApexBuffs || aApexBuffs} activeEffect={clashData.aEffObj} activeCrisis={activeCrisis} curCategory={clashData.categoryKey} />
                      {clashAnim && clashData.dmgA > 0 && <div className="dmg-popup show" style={{ fontSize: '8rem', color: 'var(--win)', fontWeight: 900, textShadow: '0 0 40px rgba(0,229,255,0.8), 0 0 10px #000', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 40 }}>-{clashData.dmgA}</div>}
                    </div>
                  </div>
                </div>

                {/* PARTNERS */}
                {clashData.partners.map((partner, idx) => {
                  const mateScale = clashData.partners.length > 1 ? 0.45 : 0.55;
                  const mateLoseScale = clashData.partners.length > 1 ? 0.38 : 0.48;
                  const pColor = idx === 0 ? '#bc13fe' : '#ffd700';
                  
                  return (
                  <div key={idx} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '2vh', alignItems: 'center', flexShrink: 0, paddingRight: idx < clashData.partners.length - 1 ? '2vw' : '0', borderRight: idx < clashData.partners.length - 1 ? '2px dashed rgba(255,255,255,0.1)' : 'none' }}>
                    
                    {/* Partner Header */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none', zIndex: 50 }}>
                        <div className="mono" style={{ background: `${pColor}14`, border: `1px solid ${pColor}44`, padding: '4px 24px', borderRadius: '4px', color: pColor, fontSize: '0.9rem', fontWeight: 900, letterSpacing: '4px', boxShadow: `0 0 20px ${pColor}33`, textShadow: `0 0 10px ${pColor}`, backdropFilter: 'blur(4px)' }}>
                          {partner.username?.toUpperCase() || `MATE ${idx + 1}`}
                        </div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: '#888', letterSpacing: '3px', marginTop: '6px', background: 'rgba(0,0,0,0.6)', padding: '3px 12px', borderRadius: '12px', border: '1px solid #333' }}>
                          <span style={{ color: pColor }}>{CAT_CONFIG[partner.k]?.name?.toUpperCase() || '???'}</span>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1vw' }}>
                       {/* Partner KI */}
                       <div style={{ position: 'relative', flexShrink: 0, width: '360px', height: '504px', zIndex: 5, transform: (partner.aiV >= partner.v) ? `scale(${mateScale})` : `scale(${mateLoseScale})`, transformOrigin: 'center right', filter: (partner.v > partner.aiV) ? 'grayscale(75%) opacity(0.5)' : 'none', transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>
                         <div className="mono" style={{ position: 'absolute', top: '-55px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, color: 'var(--lose)', fontSize: '0.75rem', fontWeight: 'bold', letterSpacing: '3px', background: 'rgba(255,0,50,0.1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--lose)', whiteSpace: 'nowrap', boxShadow: '0 0 10px rgba(255,0,50,0.3)' }}>[ SYSTEM AI ]</div>
                         <div style={{ position: 'absolute', top: '-28px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, background: '#000', color: 'var(--ep)', padding: '5px 20px', border: `2px solid ${(partner.aiV >= partner.v) ? 'var(--lose)' : '#555'}`, fontWeight: 900, fontSize: '1rem', letterSpacing: '2px', boxShadow: (partner.aiV >= partner.v) ? '0 0 14px rgba(255,0,50,0.4)' : 'none', whiteSpace: 'nowrap' }}>{partner.aiAct || '???'}</div>
                         {partner.aiCard ? (
                           <Card card={partner.aiCard} context="game" isPlayerTurn={false} activeFactions={partner.aiActiveFactions || []} apexBuffs={partner.aiApexBuffs || {}} activeEffect={partner.aiEffObj} activeCrisis={activeCrisis} curCategory={partner.k} />
                         ) : (
                           <div style={{ width: '100%', height: '100%', background: 'rgba(0,0,0,0.5)', border: '2px dashed #555', borderRadius: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}><span style={{ color: '#555', fontSize: '4rem' }}>?</span></div>
                         )}
                         {clashAnim && (partner.dmgA > 0) && <div className="dmg-popup show" style={{ fontSize: '8rem', color: pColor, fontWeight: 900, textShadow: `0 0 40px ${pColor}, 0 0 10px #000`, position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 40 }}>-{partner.dmgA}</div>}
                       </div>
                       
                       {/* VS */}
                       <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 5, padding: '0 10px', minWidth: '70px' }}>
                         <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 900, color: 'var(--lose)', opacity: (partner.aiV >= partner.v || partner.v === partner.aiV) ? 1 : 0.4 }}>{partner.aiV}</div>
                         <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#888', margin: '5px 0' }}>VS</div>
                         <div className="mono" style={{ fontSize: '2.4rem', fontWeight: 900, color: pColor, opacity: (partner.v >= partner.aiV) ? 1 : 0.4, textShadow: `0 0 20px ${pColor}88` }}>{partner.v}</div>
                       </div>

                       {/* Partner Karte */}
                       <div style={{ position: 'relative', flexShrink: 0, width: '360px', height: '504px', zIndex: 10, transform: (partner.v >= partner.aiV) ? `scale(${mateScale})` : `scale(${mateLoseScale})`, transformOrigin: 'center left', filter: (partner.aiV > partner.v) ? 'grayscale(75%) opacity(0.5)' : 'none', transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }}>
                         <div className="mono" style={{ position: 'absolute', top: '-55px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, color: pColor, fontSize: '0.75rem', fontWeight: 'bold', letterSpacing: '3px', background: `${pColor}1A`, padding: '2px 8px', borderRadius: '4px', border: `1px solid ${pColor}`, whiteSpace: 'nowrap', boxShadow: `0 0 10px ${pColor}44` }}>[ MATE ASSET ]</div>
                         <div style={{ position: 'absolute', top: '-28px', left: '50%', transform: 'translateX(-50%)', zIndex: 30, background: '#000', color: 'var(--ep)', padding: '5px 20px', border: `2px solid ${(partner.v >= partner.aiV) ? pColor : '#555'}`, fontWeight: 900, fontSize: '1rem', letterSpacing: '2px', boxShadow: (partner.v >= partner.aiV) ? `0 0 14px ${pColor}88` : 'none', whiteSpace: 'nowrap' }}>{partner.act}</div>
                         <Card card={partner.card} context="game" isPlayerTurn={true} activeFactions={partner.activeFactions || []} apexBuffs={partner.apexBuffs || {}} activeEffect={partner.effObj} activeCrisis={activeCrisis} curCategory={partner.k} />
                         {clashAnim && (partner.dmgP > 0) && <div className="dmg-popup show" style={{ fontSize: '8rem', color: 'var(--lose)', fontWeight: 900, textShadow: '0 0 40px rgba(255,0,50,0.8), 0 0 10px #000', position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 40 }}>-{partner.dmgP}</div>}
                       </div>
                    </div>
                  </div>
                )})}
              </div>
            ) : (
              // ORIGINAL SINGLE PLAYER / PVP LAYOUT
              <>
                <div className="clash-card clash-card--player" style={{
                    position: 'relative', flexShrink: 0,
                    width: isMobile ? '150px' : '440px',
                    height: isMobile ? '210px' : '616px',
                    zIndex: localWins ? 10 : 1,
                    transform: localIsLoser ? 'scale(0.8)' : (localWins ? 'scale(1.05)' : 'scale(1.0)'),
                    transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    filter: localIsLoser ? 'grayscale(75%) opacity(0.5)' : 'none',
                    pointerEvents: 'auto', overflow: 'visible'
                }}>
                  <div style={{
                    position: 'absolute', top: isMobile ? '-15px' : '-28px', left: '50%',
                    transform: 'translateX(-50%)', zIndex: 30,
                    background: '#000', color: 'var(--ep)',
                    padding: isMobile ? '2px 10px' : '5px 20px',
                    border: `2px solid ${localWins ? 'var(--win)' : '#555'}`,
                    fontWeight: 900, fontSize: isMobile ? '0.75rem' : '1rem', letterSpacing: '2px',
                    boxShadow: localWins ? '0 0 14px rgba(0,229,255,0.4)' : 'none',
                    whiteSpace: 'nowrap', pointerEvents: 'none',
                  }}>
                    <span className={`clash-action-label ${['BLOCK', 'KONTER'].includes(clashData.pAct) ? 'is-defense' : 'is-attack'}`}>
                      {['BLOCK', 'KONTER'].includes(clashData.pAct) ? <Shield aria-hidden="true" /> : <Sword aria-hidden="true" />}
                      {clashData.pAct}
                    </span>
                  </div>
                  <Card
                    card={clashData.pc}
                    context="game"
                    clashSide="player"
                    activeEffect={clashData.pEffObj}
                    apexBuffs={clashData.pApexBuffs || pApexBuffs}
                    activeCrisis={activeCrisis}
                    curCategory={clashData.categoryKey}
                    isPlayerTurn={pTurn}
                    lockedStat={null}
                    activeFactions={clashData.pActiveFactions || pActiveFactions}
                  />
                </div>

                {(() => {
                  const damageBreakdown = clashData.damageBreakdown;
                  const defense = [clashData.pAct, clashData.aAct].includes('KONTER') ? 'Konter' : 'Block';
                  const baseRow = damageBreakdown?.rows?.find(row => row.key === 'base');
                  const modifierRow = clashPhase === 'modifier-allin'
                    ? damageBreakdown?.rows?.find(row => row.key === 'allin')
                    : clashPhase === 'modifier-crisis'
                      ? damageBreakdown?.rows?.find(row => row.key === 'crisis')
                      : null;
                  const defenseRow = damageBreakdown?.rows?.find(row => row.key === 'defense');
                  const currentModifier = modifierRow?.parts?.find(part => part.tone === 'modifier')?.value;
                  const currentModifierLabel = clashPhase === 'modifier-allin' ? 'ALL-IN' : 'KRISE';
                  const showDifference = clashPhase === 'difference' && damageBreakdown;
                  const showBase = clashPhase === 'base';
                  const showModifier = Boolean(modifierRow);
                  const showDefense = clashPhase === 'defense' && damageBreakdown?.margin > 0;
                  const showStep = showDifference || showBase || showModifier || showDefense;

                  return (
                    <div className={`clash-versus clash-versus--animated ${showStep ? 'has-step' : ''}`} data-margin={Math.sign(damageBreakdown?.margin ?? 0)} aria-live="polite" aria-atomic="true">
                      {clashPhase === 'resolved' && !isCoop && (
                        <ClashRecap clash={clashData} defense={defense} hpLost={playerHpLost || enemyHpLost} />
                      )}
                      {showDifference && (
                        <div className="clash-step clash-step--difference">
                          <div className="clash-step__label">WERTUNG</div>
                          <div className="clash-step__comparison mono">
                            <span className="clash-step__attack">{damageBreakdown.attacker}<Sword aria-hidden="true" /></span>
                            <span className="clash-step__operator">−</span>
                            <span className="clash-step__block">{damageBreakdown.defender}<Shield aria-hidden="true" /></span>
                          </div>
                          <div className="clash-step__margin mono">
                            {damageBreakdown.margin > 0 ? '+' : ''}{damageBreakdown.margin}
                            <span>{damageBreakdown.margin === 0 ? 'GLEICHSTAND' : damageBreakdown.margin > 0 ? 'ANGRIFFSVORTEIL' : 'ABWEHRVORTEIL'}</span>
                          </div>
                        </div>
                      )}

                      {showBase && baseRow && !damageBreakdown.damage && (
                        <div className="clash-step">
                          <div className="clash-step__label">{damageBreakdown.margin === 0 ? 'GLEICHSTAND' : 'BLOCK HÄLT'}</div>
                          <div className="clash-step__formula mono"><strong>0 HP</strong></div>
                        </div>
                      )}
                      {showBase && baseRow && damageBreakdown.damage > 0 && (
                        <div className="clash-step clash-step--base">
                          <div className="clash-step__label">GRUNDSCHADEN</div>
                          <div className="clash-step__formula mono">
                            {baseRow.parts.length === 3 ? (
                              <>
                                <span>{baseRow.parts[0]?.value}</span>
                                <small>BASIS</small>
                                <span className="clash-step__operator">+</span>
                                <span className="clash-step__term--advantage">{damageBreakdown.gap}</span>
                                <small>VORTEIL</small>
                              </>
                            ) : baseRow.parts.map((part, index) => (
                              <span className={`clash-step__term clash-step__term--${part.tone}`} key={`${part.value}-${index}`}>{part.value}</span>
                            ))}
                            <span className="clash-step__operator">=</span>
                            <strong>{baseRow.result}</strong>
                          </div>
                        </div>
                      )}

                      {showModifier && modifierRow && (
                        <div className="clash-step clash-step--modifier">
                          <div className="clash-step__label">{currentModifierLabel}</div>
                          <div className="clash-step__formula mono">
                            <span>{modifierRow.parts[0]?.value}</span>
                            <span className="clash-step__operator">×</span>
                            <span>{currentModifier}</span>
                            <span className="clash-step__operator">=</span>
                            <strong>{modifierRow.result}</strong>
                          </div>
                        </div>
                      )}

                      {showDefense && (
                        <div className="clash-step clash-step--defense">
                          <div className="clash-step__label">{defense.toUpperCase()}</div>
                          <div className="clash-step__formula mono">
                            <span>{damageBreakdown.afterCrisis}</span>
                            <span className="clash-step__operator">−</span>
                            <span className="clash-step__block"><Shield aria-hidden="true" />{defenseRow?.parts?.[2]?.value || '10'}</span>
                            <span className="clash-step__operator">=</span>
                            <strong>{defenseRow?.result}</strong>
                          </div>
                        </div>
                      )}
                      {phoneRun && clashPhase === 'resolved' && (
                        <div className="phone-clash-score">
                          <strong>Du {clashData.pV} · Gegner {clashData.aV}</strong>
                          <span>{[
                            clashData.dmgP > 0 && `Du verlierst ${clashData.dmgP} HP`,
                            clashData.dmgA > 0 && `Gegner verliert ${clashData.dmgA} HP`,
                          ].filter(Boolean).join(' · ') || 'Kein Schaden'}</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="clash-card clash-card--enemy" style={{
                    position: 'relative', flexShrink: 0,
                    width: isMobile ? '150px' : '440px',
                    height: isMobile ? '210px' : '616px',
                    zIndex: remoteWins ? 10 : 1,
                    transform: remoteIsLoser ? 'scale(0.8)' : (remoteWins ? 'scale(1.05)' : 'scale(1.0)'),
                    transition: 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    filter: remoteIsLoser ? 'grayscale(75%) opacity(0.5)' : 'none',
                    pointerEvents: 'auto', overflow: 'visible'
                }}>
                  <div style={{
                    position: 'absolute', top: isMobile ? '-15px' : '-28px', left: '50%',
                    transform: 'translateX(-50%)', zIndex: 30,
                    background: '#000', color: 'var(--ep)',
                    padding: isMobile ? '2px 10px' : '5px 20px',
                    border: `2px solid ${remoteWins ? 'var(--lose)' : '#555'}`,
                    fontWeight: 900, fontSize: isMobile ? '0.75rem' : '1rem', letterSpacing: '2px',
                    boxShadow: remoteWins ? '0 0 14px rgba(255,0,50,0.4)' : 'none',
                    whiteSpace: 'nowrap', pointerEvents: 'none',
                  }}>
                    <span className={`clash-action-label ${['BLOCK', 'KONTER'].includes(clashData.aAct) ? 'is-defense' : 'is-attack'}`}>
                      {['BLOCK', 'KONTER'].includes(clashData.aAct) ? <Shield aria-hidden="true" /> : <Sword aria-hidden="true" />}
                      {clashData.aAct}
                    </span>
                  </div>
                  <Card
                    card={clashData.ac}
                    context="game"
                    clashSide="enemy"
                    activeEffect={clashData.aEffObj}
                    apexBuffs={clashData.aApexBuffs || aApexBuffs}
                    activeCrisis={activeCrisis}
                    curCategory={clashData.categoryKey}
                    isPlayerTurn={!pTurn}
                    lockedStat={null}
                    activeFactions={clashData.aActiveFactions || aActiveFactions}
                  />
                </div>
              </>
            )}
          </div>

          {/* ── WEITER — unten zentriert, gepinnt ── */}
          <div className="clash-resolution-footer" style={{
            flexShrink: 0, padding: isMobile ? '10px' : '20px 20px 28px',
            display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'center', gap: isMobile ? '10px' : '20px',
            background: 'transparent',
            position: 'relative', zIndex: 1000, pointerEvents: 'auto'
          }}>
            {/* NEU: Gegner-Deck im einheitlichen Polygon-Stil */}
            {clashData && (clashData.newPHP <= 0 || clashData.newAHP <= 0) && (
              <button
                className="clash-footer-button clash-footer-button--deck"
                onClick={() => { playSound('click'); setShowEnemyDeck(true); }}
                style={{
                  position: 'relative', overflow: 'hidden',
                  width: isMobile ? '100%' : '420px', padding: isMobile ? '14px 0' : '22px 0',
                  background: 'linear-gradient(90deg, rgba(255,0,50,0.18) 0%, rgba(255,0,50,0.08) 100%)',
                  border: '2px solid var(--lose)',
                  color: '#fff',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '1.15rem', fontWeight: 900, letterSpacing: '8px',
                  cursor: 'pointer',
                  boxShadow: '0 0 40px rgba(255,0,50,0.25), 0 0 80px rgba(255,0,50,0.1), inset 0 0 20px rgba(255,0,50,0.08)',
                  textShadow: '0 0 12px rgba(255,0,50,0.8)',
                  transition: 'all 0.2s ease-out',
                  clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
                }}
              >
                {/* Roter Scanline shimmer passend zum Stil */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(90deg, transparent 0%, rgba(255,0,50,0.12) 50%, transparent 100%)',
                  animation: 'shimmer 2s ease-in-out infinite',
                  pointerEvents: 'none',
                }} />
                GEGNER-DECK
              </button>
            )}
            {!isCoop && (
              <button
                className="clash-footer-button clash-footer-button--continue"
                disabled={!clashAnim || myClashConfirmed}
                aria-busy={!clashAnim}
                onClick={!myClashConfirmed ? confirmClash : undefined}
                style={{
                  position: 'relative', overflow: 'hidden',
                  width: isMobile ? '100%' : '420px', padding: isMobile ? '14px 0' : '22px 0',
                  background: myClashConfirmed
                    ? 'rgba(0,229,255,0.08)'
                    : 'linear-gradient(90deg, rgba(0,229,255,0.18) 0%, rgba(0,229,255,0.08) 100%)',
                  border: `2px solid ${myClashConfirmed ? 'rgba(0,229,255,0.35)' : 'var(--win)'}`,
                  color: myClashConfirmed ? 'rgba(0,229,255,0.5)' : '#fff',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '1.15rem', fontWeight: 900, letterSpacing: '8px',
                  cursor: myClashConfirmed ? 'default' : 'pointer',
                  boxShadow: myClashConfirmed
                    ? 'none'
                    : '0 0 40px rgba(0,229,255,0.25), 0 0 80px rgba(0,229,255,0.1), inset 0 0 20px rgba(0,229,255,0.08)',
                  textShadow: myClashConfirmed ? 'none' : '0 0 12px rgba(0,229,255,0.8)',
                  transition: 'all 0.2s ease-out',
                  clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
                }}
              >
                {/* Scanline shimmer */}
                {!myClashConfirmed && (
                  <div style={{
                    position: 'absolute', inset: 0,
                    background: 'linear-gradient(90deg, transparent 0%, rgba(0,229,255,0.12) 50%, transparent 100%)',
                    animation: 'shimmer 2s ease-in-out infinite',
                    pointerEvents: 'none',
                  }} />
                )}
                <style>{`
                  @keyframes shimmer {
                    0%   { transform: translateX(-100%); }
                    100% { transform: translateX(100%); }
                  }
                `}</style>
                {myClashConfirmed ? 'WARTE AUF GEGNER' : 'WEITER'}
              </button>
            )}
            {isCoop && (
              <button
                className="menu-btn btn-play modern-btn"
                style={{
                  width: isMobile ? '100%' : 'auto', minWidth: isMobile ? '0' : '280px', padding: isMobile ? '14px 20px' : '14px 48px',
                  fontSize: '1rem', letterSpacing: '5px',
                  opacity: myClashConfirmed ? 0.6 : 1,
                  cursor: myClashConfirmed ? 'default' : 'pointer',
                  borderColor: myClashConfirmed ? 'var(--ep)' : '',
                  boxShadow: myClashConfirmed ? '0 0 15px rgba(0,229,255,0.2)' : '',
                }}
                onClick={!myClashConfirmed ? confirmClash : undefined}
              >
                {myClashConfirmed ? (isCoop ? `SQUAD SYNC (${Math.max(1, clashReadyCount)}/${squadSize} BEREIT)...` : 'WARTE AUF GEGNER...') : 'WEITER >'}
              </button>
            )}
          </div>

        </div>
      )}

      {/* ── GLOBALE HOVER/TAP TOOLTIPS (Desktop: Hover, Mobile: Bottom Sheet) ── */}
      {/* MOBILE OPTIMIZATION START */}
      {hoveredEl === 'ep' && (
         <TT isMobile={isMobile} onClose={closeMobileTooltip} mousePos={mousePos} lines={[...termLines('resource.energy'), `Aktuell: ${pEP} / ${MAX_ENERGY}`]} />
      )}
      {hoveredEl === 'crisis' && (
         activeCrisis ? (
           <TT isMobile={isMobile} onClose={closeMobileTooltip} mousePos={mousePos} lines={[ `⚠ ${activeCrisis.name}`, activeCrisis.desc, `Noch ${activeCrisis.turnsLeft} Clashes` ]} />
         ) : (
           <TT isMobile={isMobile} onClose={closeMobileTooltip} mousePos={mousePos} lines={[ (augments || []).some(augment => augment.type === 'crisis_anchor') && crisisPlan.enabled && !crisisTriggered ? 'ANOMALIE-SIGNAL ERKANNT' : 'KEIN AKTIVES SIGNAL', 'Maximal eine Krise pro Match' ]} />
         )
      )}
      {hoveredEl === 'tactic' && pEffHand[0] && (
         <TT isMobile={isMobile} onClose={closeMobileTooltip} mousePos={mousePos} lines={[
           `+${getTacticBonus(pEffHand[0], activeCard)} ${CAT_CONFIG[getTacticStat(pEffHand[0])]?.name?.toUpperCase()}`,
           pEffHand[0].syn ? `SIGNATUR +${pEffHand[0].synergyBonus || 6}: ${Array.isArray(pEffHand[0].syn) ? pEffHand[0].syn.join(', ') : pEffHand[0].syn}` : null
         ].filter(Boolean)} />
      )}
      {/* MOBILE OPTIMIZATION END */}

      {/* ── GEGNER DECK MODAL ── */}
      {showEnemyDeck && (
        <div id="enemy-deck-modal" className="glass-overlay active" style={{ zIndex: 30000, flexDirection: 'column', padding: '20px', background: 'rgba(5, 5, 8, 0.98)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowEnemyDeck(false)}>
          <div className="display" style={{ color: 'var(--lose)', fontSize: 'clamp(1.8rem, 6vw, 2.5rem)', marginBottom: '10px', textShadow: '0 0 20px var(--lose)', fontWeight: 900, letterSpacing: '4px', textAlign: 'center' }}>
            {isOnline && !isCoop ? 'PARTNER DECK' : 'FEINDLICHES DECK'}
          </div>
          <div className="mono" style={{ color: '#ccc', marginBottom: '20px', letterSpacing: '2px', fontSize: '0.8rem', textAlign: 'center' }}>
            INSPEKTION ABGESCHLOSSEN
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '15px', width: '100%', maxWidth: '800px', overflowY: 'auto', paddingBottom: '20px', justifyItems: 'center' }} onClick={e => e.stopPropagation()}>
             {((isOnline && !isCoop) ? partnerChars : aiChars).map((c, i) => (
               <div key={`ed-c-${i}`} style={{ width: '100%', maxWidth: '180px', aspectRatio: '5/7', position: 'relative', border: '2px solid #333', borderRadius: '8px', overflow: 'hidden', background: '#000', transition: '0.2s' }}>
                 <div style={{ width: '100%', height: '100%', pointerEvents: 'none' }}>
                   {/* context="lexicon" sorgt für eine skalierbare, saubere Vollansicht der Karte! */}
                   <Card card={{...c, level: c.level || (isOnline && !isCoop ? 1 : difficulty)}} context="lexicon" />
                 </div>
               </div>
             ))}
             {((isOnline && !isCoop) ? partnerEffs : aiEffs).map((c, i) => (
               <div key={`ed-e-${i}`} style={{ width: '100%', maxWidth: '180px', aspectRatio: '5/7', position: 'relative', border: '2px solid #333', borderRadius: '8px', overflow: 'hidden', background: '#000', transition: '0.2s' }}>
                 <div style={{ width: '100%', height: '100%', pointerEvents: 'none' }}>
                   <Card card={{...c, level: c.level || (isOnline && !isCoop ? 1 : difficulty)}} context="lexicon" />
                 </div>
               </div>
             ))}
          </div>

          <button
            onClick={() => { playSound('click'); setShowEnemyDeck(false); }}
            style={{
              marginTop: '20px', position: 'relative', overflow: 'hidden', flexShrink: 0,
              width: '100%', maxWidth: '420px', padding: '16px 0',
              background: 'linear-gradient(90deg, rgba(255,0,50,0.18) 0%, rgba(255,0,50,0.08) 100%)',
              border: '2px solid var(--lose)',
              color: '#fff',
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: '1.15rem', fontWeight: 900, letterSpacing: '8px',
              cursor: 'pointer',
              boxShadow: '0 0 40px rgba(255,0,50,0.25), 0 0 80px rgba(255,0,50,0.1), inset 0 0 20px rgba(255,0,50,0.08)',
              textShadow: '0 0 12px rgba(255,0,50,0.8)',
              transition: 'all 0.2s ease-out',
              clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
            }}
          >
            <div style={{
              position: 'absolute', inset: 0,
              background: 'linear-gradient(90deg, transparent 0%, rgba(255,0,50,0.12) 50%, transparent 100%)',
              animation: 'shimmer 2s ease-in-out infinite',
              pointerEvents: 'none',
            }} />
            SCHLIESSEN
          </button>
        </div>
      )}

    </div>
  );
}
