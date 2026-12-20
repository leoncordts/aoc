// Tests der Spielregeln (src/logic/engine). Ausführen: npm test
import { describe, it, expect } from 'vitest';
import cards from '../src/data/cards.json';
import {
  createRng, shuffle, pick,
  getActiveFactions, getFactionBuffs, FACTION_BUFFS,
  normalizeStat, computeStatValue, getApexBuffs, tacticPercent, hasTacticSynergy, STAT_KEYS,
  resolveClashDamage, totalActionCost, actionBaseCost, tacticCost, epLimit, aiEpAfterClash, affordableAttack, affordableDefense,
  advanceCrisis, crisisRiskIncrement, CRISIS_EVENTS,
  playAndRefill, consumeTactic, deal,
} from '../src/logic/engine';
import { decideAIAction, getAIBestMove } from '../src/logic/gameLogic';
import { simulateMatch } from '../src/logic/engine/simulate';

const card = (over = {}) => ({ name: 'Test Person', type: 'std', faction: ['Megaminds'], tech: 50, finance: 40, manipulation: 30, erosion: 20, kingmaking: 10, system: 60, arsenal: 70, legitimacy: 80, ...over });

describe('Zufall (rng)', () => {
  it('gleiche Seed → gleiche Folge, Werte in [0,1)', () => {
    const a = createRng(42), b = createRng(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
    expect(createRng('run-1')()).toBe(createRng('run-1')());
    expect(createRng(1)()).not.toBe(createRng(2)());
  });
  it('shuffle ist eine Permutation und reproduzierbar', () => {
    const list = Array.from({ length: 50 }, (_, i) => i);
    const s1 = shuffle(list, createRng(7));
    expect([...s1].sort((x, y) => x - y)).toEqual(list);
    expect(shuffle(list, createRng(7))).toEqual(s1);
    expect(list[0]).toBe(0); // Original unverändert
    expect(pick([], createRng(1))).toBeUndefined();
  });
});

describe('Schadensformel', () => {
  const dmg = (atkVal, defVal, atkAction, defAction) => resolveClashDamage({ atkVal, defVal, atkAction, defAction });
  it.each([
    // atk, def, atkAction, defAction → dmgOnDef, dmgOnAtk, refund
    [100, 60, 'std',     'block',  60, 0, 0],   // 40 × 1.5
    [100, 60, 'allin',   'block', 120, 0, 0],   // 40 × 3
    [60, 100, 'std',     'block',   0, 0, 0],   // Block hält
    [100, 100, 'std',    'block',   0, 0, 0],   // Gleichstand beim Block: nichts
    [100, 60, 'std',     'konter', 60, 0, 0],   // 40 × 1.5
    [100, 60, 'allin',   'konter',160, 0, 0],   // 40 × 4
    [60, 100, 'std',     'konter',  0, 80, 0],  // Rückstoß 40 × 2
    [60, 100, 'allin',   'konter',  0, 200, 0], // Rückstoß 40 × 5
    [100, 100, 'std',    'konter',  0, 0, 0],   // Gleichstand: Angreifer "gewinnt" mit 0
    [60, 100, 'erholen', 'block',   0, 60, 0],  // Rückstoß 40 × 1.5
    [60, 100, 'erholen', 'konter',  0, 60, 6],  // + Konter-Energie zurück
    [100, 60, 'erholen', 'konter',  0, 0, 6],
    [100, 60, 'std',     'erholen', 80, 0, 0],  // 40 × 2 (Verteidiger erholt sich)
    [100, 60, 'allin',   'erholen',120, 0, 0],  // 40 × 3
  ])('%i vs %i, %s gegen %s', (a, d, aa, da, onDef, onAtk, refund) => {
    expect(dmg(a, d, aa, da)).toEqual({ dmgOnDef: onDef, dmgOnAtk: onAtk, defenderEpRefund: refund });
  });
  it('rundet ab', () => {
    expect(dmg(11, 10, 'std', 'block').dmgOnDef).toBe(1); // 1 × 1.5
  });
});

describe('Stat-Berechnung', () => {
  it('Grundwert + 2 pro Level', () => {
    expect(computeStatValue({ card: card({ level: 3 }), stat: 'tech' })).toBe(54);
    expect(computeStatValue({ card: null, stat: 'tech' })).toBe(0);
    expect(computeStatValue({ card: card({ tech: undefined, stats: { tech: 33 } }), stat: 'tech' })).toBe(33);
  });
  it('deutsche Stat-Namen werden erkannt', () => {
    expect(normalizeStat('Schattenmacht')).toBe('kingmaking');
    expect(normalizeStat(' Legitimität ')).toBe('legitimacy');
    expect(computeStatValue({ card: card(), stat: 'Tech-Hebel' })).toBe(50);
  });
  it('Fraktionsbonus nur, wenn die Fraktion aktiv ist', () => {
    const c = card(); // Megaminds: tech +20, system +15
    expect(computeStatValue({ card: c, stat: 'tech', activeFactions: [] })).toBe(50);
    expect(computeStatValue({ card: c, stat: 'tech', activeFactions: ['MEGAMINDS'] })).toBe(70);
    expect(computeStatValue({ card: c, stat: 'system', activeFactions: ['MEGAMINDS'] })).toBe(75);
    expect(computeStatValue({ card: c, stat: 'arsenal', activeFactions: ['MEGAMINDS'] })).toBe(70);
  });
  it('Apex-Bonus wird addiert, Taktik-Prozent danach auf die Summe', () => {
    const apexBuffs = { tech: { val: 10, sources: [] } };
    const effect = { name: 'Boost', stat: 'tech', buffPercent: 20, cost: 2 };
    // (50 + 10) = 60, +20 % = 72
    expect(computeStatValue({ card: card(), stat: 'tech', apexBuffs, effect })).toBe(72);
    // falscher Stat: Taktik wirkt nicht
    expect(computeStatValue({ card: card(), stat: 'finance', effect })).toBe(40);
  });
  it('Taktik-Synergie verdoppelt den Prozentwert, +2 % pro Taktik-Level', () => {
    const effect = { name: 'Boost', stat: 'tech', buffPercent: 20, level: 2, syn: ['Test Person'] };
    expect(hasTacticSynergy(effect, card())).toBe(true);
    expect(tacticPercent(effect, card())).toBe(44); // (20 + 2) × 2
    expect(tacticPercent(effect, card({ name: 'Jemand Anderes' }))).toBe(22);
    expect(computeStatValue({ card: card(), stat: 'tech', effect })).toBe(72); // 50 + floor(50 × 0.44)
  });
  it('Krisen: Stat auf 0 bzw. ×1.5', () => {
    const blackout = { id: 'BLACKOUT' }, nuke = { id: 'NUCLEAR_WAR' };
    expect(computeStatValue({ card: card(), stat: 'tech', crisis: blackout })).toBe(0);
    expect(computeStatValue({ card: card(), stat: 'arsenal', crisis: nuke })).toBe(105);
    expect(computeStatValue({ card: card(), stat: 'tech', crisis: nuke })).toBe(50);
  });
  it('Apex/Anomaly-Passivboni der Hand, Augments nur für Spieler, Hegemony-Sektor für alle', () => {
    const hand = [card({ type: 'apex', level: 2, passiveBuff: { stat: 'tech', val: 5 } }), card({ type: 'anomaly', passiveBuff: { stat: 'tech', val: 3 } }), card()];
    const augments = [{ type: 'stat', stat: 'arsenal', val: 4 }];
    const p = getApexBuffs(hand, { isPlayer: true, augments, sectorFaction: { id: 'HEGEMONY' } });
    expect(p.tech.val).toBe(10); // (5 + 2) + 3
    expect(p.arsenal.val).toBe(4);
    expect(p.legitimacy.val).toBe(10);
    const ai = getApexBuffs(hand, { isPlayer: false, augments });
    expect(ai.arsenal).toBeUndefined();
  });
});

describe('Fraktionen', () => {
  it('aktiv ab 3 Karten, Mehrfach-Fraktionen zählen einzeln', () => {
    const deck = [card(), card(), card({ faction: ['Megaminds', 'Hegemony'] }), card({ faction: 'Hegemony, Fanatics' }), { type: 'effect', faction: ['Hegemony'] }];
    expect(getActiveFactions(deck)).toEqual(['MEGAMINDS']);
    expect(getActiveFactions([...deck, card({ faction: ['Hegemony'] })]).sort()).toEqual(['HEGEMONY', 'MEGAMINDS']);
  });
  it('Groß-/Kleinschreibung egal, unbekannte Fraktion → Ersatzbonus', () => {
    expect(getFactionBuffs('TECH CARTEL')).toEqual({ tech: 20, system: 15 });
    expect(getFactionBuffs('Gibtsnicht')).toEqual({ tech: 10, system: 10 });
    expect(getFactionBuffs('')).toEqual({});
  });
});

describe('Energie & Kosten', () => {
  const tactic = { stat: 'tech', cost: 3 };
  it('Grundkosten und Sektor-Regeln', () => {
    expect(['std', 'allin', 'konter', 'block', 'erholen'].map(a => actionBaseCost(a))).toEqual([2, 8, 6, 0, 0]);
    expect(actionBaseCost('allin', { sectorFaction: { id: 'HEGEMONY' } })).toBe(10);
    expect(tacticCost(tactic, 'tech')).toBe(3);
    expect(tacticCost(tactic, 'finance')).toBe(0);
    expect(tacticCost(tactic, 'tech', { sectorFaction: { id: 'TECH' } })).toBe(2);
    expect(totalActionCost('allin', tactic, 'tech', { sectorFaction: { id: 'HEGEMONY' } })).toBe(13);
  });
  it('Limits und KI-Regeneration', () => {
    expect(epLimit({})).toBe(18);
    expect(epLimit({ isOnline: true, isCoop: true })).toBe(25);
    expect(aiEpAfterClash(10, 'allin', { cost: 2 })).toBe(2);   // 10 − 8 − 2 + 2
    expect(aiEpAfterClash(18, 'block', null)).toBe(18);         // gedeckelt
    expect(aiEpAfterClash(1, 'konter', { cost: 5 })).toBe(0);   // nie negativ
  });
  it('KI fällt auf bezahlbare Aktionen zurück', () => {
    expect(affordableAttack('allin', 7)).toBe('std');
    expect(affordableAttack('allin', 1)).toBe('erholen');
    expect(affordableDefense('konter', 5)).toBe('block');
    expect(affordableDefense('konter', 6)).toBe('konter');
  });
});

describe('Krisen', () => {
  it('Risiko steigt 5 → 10 → 20 je Krisenstufe', () => {
    expect([0, 1, 2, 5].map(crisisRiskIncrement)).toEqual([5, 10, 20, 20]);
    expect(advanceCrisis({ activeCrisis: null, crisisRisk: 98, crisisLevel: 2 }, { roll: 99 }).crisisRisk).toBe(100);
  });
  it('Wurf unter dem Risiko löst eine Krise aus und setzt das Risiko zurück', () => {
    const r = advanceCrisis({ activeCrisis: null, crisisRisk: 30, crisisLevel: 0 }, { roll: 10, eventIndex: 1 });
    expect(r.started.id).toBe(CRISIS_EVENTS[1].id);
    expect(r.activeCrisis.turnsLeft).toBe(6);
    expect(r.crisisRisk).toBe(0);
    expect(r.crisisLevel).toBe(1);
    expect(advanceCrisis({ activeCrisis: null, crisisRisk: 30, crisisLevel: 0 }, { roll: 10, eventIndex: 0, hasAnchor: true }).activeCrisis.turnsLeft).toBe(5);
  });
  it('laufende Krise zählt herunter und endet', () => {
    const running = { ...CRISIS_EVENTS[0], turnsLeft: 2, maxTurns: 6 };
    const r1 = advanceCrisis({ activeCrisis: running, crisisRisk: 0, crisisLevel: 1 }, { roll: 0 });
    expect(r1.activeCrisis.turnsLeft).toBe(1);
    expect(r1.crisisRisk).toBe(10);
    expect(r1.started).toBeNull();
    expect(advanceCrisis({ activeCrisis: r1.activeCrisis, crisisRisk: 10, crisisLevel: 1 }, { roll: 0 }).activeCrisis).toBeNull();
  });
});

describe('Hand & Stapel', () => {
  const names = (l) => l.map(c => c.name);
  const deck = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name }));
  it('ausspielen und auf 3 nachziehen', () => {
    const { hand, deck: rest } = deal(deck, 3);
    const r = playAndRefill({ hand, deck: rest, handIndex: 1, pool: deck });
    expect(names(r.hand)).toEqual(['A', 'C', 'D']);
    expect(names(r.deck)).toEqual(['E']);
    expect(r.drawnAt).toBe(2);
  });
  it('leerer Stapel wird ohne die Handkarten recycelt', () => {
    const r = playAndRefill({ hand: deck.slice(0, 3), deck: [], handIndex: 0, pool: deck, shuffleRecycled: false });
    expect(names(r.hand)).toEqual(['B', 'C', 'A']);
    expect(names(r.deck)).toEqual(['D', 'E']);
  });
  it('Taktik verbrauchen, nächste nachziehen', () => {
    const r = consumeTactic([{ name: 'T1' }], [{ name: 'T2' }, { name: 'T3' }], 'T1');
    expect(names(r.effHand)).toEqual(['T2']);
    expect(names(r.effDeck)).toEqual(['T3']);
    expect(consumeTactic([{ name: 'T1' }], [], 'XX').consumed).toBe(false);
  });
});

describe('KI', () => {
  const base = { stat: 'tech', aiCard: card(), playerCard: card(), aEP: 10, pEP: 10, pHP: 100, aHP: 100, maxAHP: 100, difficulty: 2, aiMemory: { factions: [], apexSeen: false } };
  it('wählt nie eine Aktion, die sie nicht bezahlen kann', () => {
    for (let s = 0; s < 200; s++) {
      const aEP = s % 12;
      const def = decideAIAction({ ...base, aiDefends: true, aEP, rng: createRng(s) });
      const atk = decideAIAction({ ...base, aiDefends: false, aEP, rng: createRng(s) });
      expect(actionBaseCost(def.action)).toBeLessThanOrEqual(aEP);
      expect(actionBaseCost(atk.action)).toBeLessThanOrEqual(aEP);
    }
  });
  it('spielt Taktik nur passend zur Kategorie und nie beim Erholen', () => {
    const aiTactic = { name: 'X', stat: 'tech', cost: 1 };
    for (let s = 0; s < 200; s++) {
      const r = decideAIAction({ ...base, aiDefends: false, aEP: s % 4, aiTactic, difficulty: 4, rng: createRng(s) });
      if (r.action === 'erholen') expect(r.tactic).toBeNull();
      expect(decideAIAction({ ...base, stat: 'finance', aiDefends: true, aiTactic, rng: createRng(s) }).tactic).toBeNull();
    }
  });
  it('wählt keine Kategorie zweimal hintereinander und meidet Krisen-Nullen', () => {
    const hand = [card(), card({ tech: 99 }), card()];
    const m = getAIBestMove(hand, [], { id: 'BLACKOUT' }, 2, undefined, 10, 'legitimacy', [], 100, 100, 100, createRng(1));
    expect(m.category).not.toBe('tech');
    expect(m.category).not.toBe('legitimacy');
  });
});

describe('Simulation', () => {
  const pool = cards.characters.filter(c => c.type === 'std');
  const opts = { playerDeck: pool.slice(0, 10), aiDeck: pool.slice(10, 20), playerEffs: cards.effects.slice(0, 3), aiEffs: cards.effects.slice(3, 6), difficulty: 3 };
  it('gleiche Seed → identisches Match', () => {
    const a = simulateMatch({ ...opts, seed: 99, keepLog: true });
    const b = simulateMatch({ ...opts, seed: 99, keepLog: true });
    expect(a).toEqual(b);
    expect(['player', 'ai', 'draw']).toContain(a.winner);
    expect(a.log.every(t => t.pHP >= 0 && t.aHP >= 0 && t.toP >= 0 && t.toAI >= 0)).toBe(true);
  });
  it('Matches enden', () => {
    for (let s = 1; s <= 30; s++) expect(simulateMatch({ ...opts, seed: s }).winner).not.toBe('draw');
  });
});

describe('Kartendaten passen zu den Regeln', () => {
  it('jede Taktik wirkt auf einen gültigen Stat, jede Fraktion ist bekannt', () => {
    for (const e of cards.effects) expect(STAT_KEYS).toContain(normalizeStat(e.stat));
    const known = Object.keys(FACTION_BUFFS);
    for (const c of cards.characters) for (const f of [].concat(c.faction || [])) expect(known).toContain(String(f).trim().toLowerCase());
    for (const c of cards.characters.filter(x => x.passiveBuff)) expect(STAT_KEYS).toContain(normalizeStat(c.passiveBuff.stat));
  });
});
