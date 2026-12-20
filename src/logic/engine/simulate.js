// src/logic/engine/simulate.js
// Spielt ein komplettes Solo-Match ohne UI durch: "Spieler" und KI werden beide von der KI gesteuert.
// Gleiche Regeln wie MatchEngine.jsx (Engine + gameLogic). Gedacht für Balancing:
//   npm run simulate   → Siegquoten, Matchlänge, starke/schwache Karten
//
// Vereinfachungen gegenüber dem echten Spiel: keine Augments, Sektoren, Trades oder Taktik-Nachkauf.
import { createRng, shuffle } from './rng.js';
import { getActiveFactions } from './factions.js';
import { getApexBuffs, computeStatValue, tacticAppliesTo } from './stats.js';
import { advanceCrisis } from './crisis.js';
import { resolveClashDamage, totalActionCost, aiEpAfterClash, affordableAttack, affordableDefense, EP } from './clash.js';
import { deal, playAndRefill, consumeTactic, HAND_SIZE, TACTIC_HAND_SIZE } from './deck.js';
import { getAIBestMove, getAIAttackAction, getAIDefenseAction, decideAIAction } from '../gameLogic.js';

/**
 * @param opts.playerDeck/aiDeck     Charakterkarten
 * @param opts.playerEffs/aiEffs     Taktik-Karten
 * @param opts.difficulty            KI-Stufe 1–4
 * @param opts.playerSkill           Stufe, mit der der simulierte Spieler entscheidet (Default 3)
 * @param opts.hp                    Start-HP beider Seiten (Default 200 wie game_settings.base_hp)
 * @returns { winner: 'player'|'ai'|'draw', turns, pHP, aHP, log }
 */
export function simulateMatch({
  playerDeck, playerEffs = [], aiDeck, aiEffs = [],
  difficulty = 2, playerSkill = 3, hp = 200, aiHP = hp, seed = 1, maxTurns = 200, keepLog = false,
}) {
  const rng = createRng(seed);
  const s = {
    pHP: hp, aHP: aiHP, pEP: EP.START, aEP: EP.START, pTurn: true,
    crisis: { activeCrisis: null, crisisRisk: 0, crisisLevel: 0 },
    lastP: null, lastA: null,
    aiMemory: { factions: [], apexSeen: false, highestGTI: 0 },
  };
  let p = deal(shuffle(playerDeck, rng), HAND_SIZE);
  let pe = deal(shuffle(playerEffs, rng), TACTIC_HAND_SIZE);
  let a = deal(aiDeck, HAND_SIZE);                 // KI-Deck wird im Spiel nicht gemischt
  const aEffHand = aiEffs.slice(0, TACTIC_HAND_SIZE); // KI verbraucht ihre Taktik-Karte nicht (wie im Spiel)
  const pFacs = getActiveFactions(playerDeck);
  const aFacs = getActiveFactions(aiDeck);
  const log = [];
  let turns = 0;

  while (s.pHP > 0 && s.aHP > 0 && turns < maxTurns) {
    turns++;
    const crisis = s.crisis.activeCrisis;
    let pIdx, aIdx, stat, pAction, aAction, aTactic;

    if (s.pTurn) {
      // Spieler greift an: wählt Karte + Kategorie wie eine KI der Stufe playerSkill
      const move = getAIBestMove(p.hand, pe.hand, crisis, playerSkill, { factions: [], apexSeen: true, highestGTI: 0 }, s.pEP, s.lastP, pFacs, s.aHP, s.pHP, hp, rng);
      pIdx = move.cardIndex; stat = move.category;
      pAction = affordableAttack(getAIAttackAction({ aEP: s.pEP, difficulty: playerSkill, pEP: s.aEP, pHP: s.aHP, aHP: s.pHP, maxAHP: hp, rng }), s.pEP);
      aIdx = 0; // im Spiel verteidigt die KI immer mit ihrer ersten Handkarte
    } else {
      const move = getAIBestMove(a.hand, aEffHand, crisis, difficulty, s.aiMemory, s.aEP, s.lastA, aFacs, s.pHP, s.aHP, aiHP, rng);
      aIdx = move.cardIndex; stat = move.category;
      // Spieler verteidigt mit seiner stärksten Karte in der Kategorie
      pIdx = bestCardFor(p.hand, stat, pFacs, crisis);
      const pVal = computeStatValue({ card: p.hand[pIdx], stat, activeFactions: pFacs });
      const aVal = computeStatValue({ card: a.hand[aIdx], stat, activeFactions: aFacs });
      pAction = affordableDefense(getAIDefenseAction({ aVal: pVal, pVal: aVal, aEP: s.pEP, difficulty: playerSkill, pHP: s.aHP, aHP: s.pHP, rng }), s.pEP);
    }

    const pCard = p.hand[pIdx], aCard = a.hand[aIdx];
    const pTactic = pe.hand[0] && tacticAppliesTo(pe.hand[0], stat) && s.pEP >= totalActionCost(pAction, pe.hand[0], stat) ? pe.hand[0] : null;
    s.pEP = Math.max(0, s.pEP - totalActionCost(pAction, pTactic, stat));

    ({ action: aAction, tactic: aTactic } = decideAIAction({
      aiDefends: s.pTurn, stat, aiCard: aCard, playerCard: pCard, aiTactic: aEffHand[0] || null,
      aEP: s.aEP, pEP: s.pEP, pHP: s.pHP, aHP: s.aHP, maxAHP: aiHP, difficulty, aiMemory: s.aiMemory,
      activeCrisis: crisis, aActiveFactions: aFacs, pActiveFactions: pFacs, rng,
    }));

    const pV = computeStatValue({ card: pCard, stat, effect: pTactic, apexBuffs: getApexBuffs(p.hand, { isPlayer: true }), activeFactions: pFacs, crisis });
    const aV = computeStatValue({ card: aCard, stat, effect: aTactic, apexBuffs: getApexBuffs(a.hand), activeFactions: aFacs, crisis });
    const dmg = resolveClashDamage({
      atkVal: s.pTurn ? pV : aV, defVal: s.pTurn ? aV : pV,
      atkAction: s.pTurn ? pAction : aAction, defAction: s.pTurn ? aAction : pAction,
    });
    const toAI = s.pTurn ? dmg.dmgOnDef : dmg.dmgOnAtk;
    const toP = s.pTurn ? dmg.dmgOnAtk : dmg.dmgOnDef;
    s.pHP = Math.max(0, s.pHP - toP);
    s.aHP = Math.max(0, s.aHP - toAI);
    s.pEP = Math.min(EP.MAX, s.pEP + EP.REGEN + (s.pTurn ? 0 : dmg.defenderEpRefund));
    s.aEP = Math.min(EP.MAX, aiEpAfterClash(s.aEP, aAction, aTactic) + (s.pTurn ? dmg.defenderEpRefund : 0));

    if (keepLog) log.push({ turn: turns, pTurn: s.pTurn, stat, pCard: pCard?.name, aCard: aCard?.name, pAction, aAction, pV, aV, toP, toAI, pHP: s.pHP, aHP: s.aHP });

    if (s.pTurn) s.lastP = stat; else s.lastA = stat;
    if (difficulty >= 3 && pCard) rememberPlayerCard(s.aiMemory, pCard, pFacs);

    if (pTactic) { const r = consumeTactic(pe.hand, pe.deck, pTactic.name); pe = { hand: r.effHand, deck: r.effDeck }; }
    p = playAndRefill({ hand: p.hand, deck: p.deck, handIndex: pIdx, pool: playerDeck, rng });
    a = playAndRefill({ hand: a.hand, deck: a.deck, handIndex: aIdx, pool: aiDeck, rng });

    const c = advanceCrisis(s.crisis, { rng });
    s.crisis = { activeCrisis: c.activeCrisis, crisisRisk: c.crisisRisk, crisisLevel: c.crisisLevel };
    s.pTurn = !s.pTurn;
  }

  const winner = s.aHP <= 0 && s.pHP > 0 ? 'player' : s.pHP <= 0 ? 'ai' : 'draw';
  return { winner, turns, pHP: s.pHP, aHP: s.aHP, log };
}

function bestCardFor(hand, stat, facs, crisis) {
  let best = 0, bestV = -Infinity;
  hand.forEach((c, i) => {
    const v = computeStatValue({ card: c, stat, activeFactions: facs, crisis });
    if (v > bestV) { bestV = v; best = i; }
  });
  return best;
}

function rememberPlayerCard(mem, card, pFacs) {
  for (const f of [].concat(card.faction || [])) {
    const fac = String(f).trim().toUpperCase();
    if (pFacs.includes(fac) && !mem.factions.includes(fac)) mem.factions.push(fac);
  }
  if (card.type === 'apex' || card.type === 'anomaly') mem.apexSeen = true;
  if ((card.gti || 0) > mem.highestGTI) mem.highestGTI = card.gti || 0;
}
