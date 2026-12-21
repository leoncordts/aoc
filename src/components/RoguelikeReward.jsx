import { cardArtUrl, prepareArt } from '../logic/cardArt';
import React, { useState, useEffect, useRef } from 'react';
import Card from './Card';
import { Map } from 'lucide-react';
import { playSound } from '../logic/audio';
import cardsData from '../data/cards.json'; // NEU: Für Artwork-Lookup
import { sendNetworkMessage, validateNetworkMessage } from '../logic/networkProtocol';
import { deriveSeed, seededShuffle } from '../logic/random';
import { isCardInTeamPlan, loadTeamPlan } from '../logic/teamPlan.js';
import './RoguelikeReward.css';
import './TeamPlanHighlight.css';

// ── Components ──────────────────────────────────────────────────
function Corners({ color='var(--win)', size=8 }) {
  const b = { position:'absolute', width:size, height:size, borderColor:color, borderStyle:'solid', pointerEvents:'none' };
  return (<>
    <div style={{...b,top:-1,left:-1,borderWidth:'1px 0 0 1px'}}/><div style={{...b,top:-1,right:-1,borderWidth:'1px 1px 0 0'}}/>
    <div style={{...b,bottom:-1,left:-1,borderWidth:'0 0 1px 1px'}}/><div style={{...b,bottom:-1,right:-1,borderWidth:'0 1px 1px 0'}}/>
  </>);
}

function CyberConfetti() {
  const colors = ['#00e5ff', '#ff007f', '#bc13fe', '#ffd700'];
  return (
    <div style={{position:'absolute', inset:0, overflow:'hidden', pointerEvents:'none'}}>
      {[...Array(30)].map((_, i) => (
        <div key={i} className="cyber-confetti" style={{
          left: `${(i * 37) % 100}%`, top: `-10px`,
          background: colors[i % colors.length],
          animationDelay: `${((i * 17) % 50) / 100}s`,
          animationDuration: `${1 + ((i * 23) % 100) / 100}s`
        }}/>
      ))}
    </div>
  );
}

// ── STAGE 1: LOOT SUMMARY ─────────────────────
function LootSummaryStage({ rewardData, roguelikeRun, onNext }) {
  const { node, sector } = roguelikeRun;
  const { hpUpdate, loot } = rewardData;
  const hpPct = Math.max(0, Math.min(100, (hpUpdate.next / Math.max(1, hpUpdate.max)) * 100));
  const healPct = Math.max(0, Math.min(hpPct, ((hpUpdate.winHeal || 0) / Math.max(1, hpUpdate.max)) * 100));
  const eliteCard = loot.eliteUpgrade
    ? loot.eliteUpgrade.slot
      ? roguelikeRun?.runDeck?.[loot.eliteUpgrade.slot]?.[loot.eliteUpgrade.index]
      : (roguelikeRun?.runDeck?.chars || []).find(card => card.name === loot.eliteUpgrade.name)
    : null;

  useEffect(() => {
    const timer = setTimeout(() => playSound('win'), 200);
    return () => clearTimeout(timer);
  }, []);

  const stats = [
    { label: 'Skill Points', value: `+${loot.sp || 0}` },
    { label: 'Credits', value: `+${loot.credits || 0}` },
    { label: 'Ghost XP', value: `+${loot.xp || 0}` },
    { label: loot.flawless ? 'Score · Flawless' : 'Score', value: `+${loot.score || 0}`, accent: loot.flawless },
  ];

  return (
    <div className="reward-summary">
      <header className="reward-summary__head">
        <span className="reward-summary__kicker">Sektor {sector} · Node {node}</span>
        <h1>Node geklärt</h1>
      </header>

      <section className="reward-summary__hp" aria-label="Integrität">
        <div className="reward-summary__hp-row">
          <span>Integrität</span>
          <b>{hpUpdate.next} <small>/ {hpUpdate.max}</small></b>
        </div>
        <div className="reward-summary__hp-bar" aria-hidden="true">
          <span className="reward-summary__hp-fill" style={{ width: `${hpPct - healPct}%` }} />
          <span className="reward-summary__hp-heal" style={{ width: `${healPct}%` }} />
        </div>
        {hpUpdate.winHeal > 0 && <span className="reward-summary__heal-note">+{hpUpdate.winHeal} Sieg-Heilung</span>}
      </section>

      <section className="reward-summary__stats">
        {stats.map(stat => (
          <div key={stat.label} className={`reward-summary__stat${stat.accent ? ' is-accent' : ''}`}>
            <span>{stat.label}</span>
            <b>{stat.value}</b>
          </div>
        ))}
      </section>

      {loot.eliteUpgrade && (
        <section className="reward-summary__bonus is-elite">
          {eliteCard && (
            <div className="reward-summary__bonus-card" aria-hidden="true">
              <div style={{ transform: 'scale(0.3)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                <Card card={eliteCard} context="hand" />
              </div>
            </div>
          )}
          <div>
            <span className="reward-summary__bonus-kicker">Elite-Bonus</span>
            <strong>{loot.eliteUpgrade.name}</strong>
            <span className="reward-summary__bonus-level">Level {loot.eliteUpgrade.level - 1} → {loot.eliteUpgrade.level}</span>
            <p>Eine zufällige Karte aus deiner Hand steigt ein Level.</p>
          </div>
        </section>
      )}

      {loot.pack && (
        <section className="reward-summary__bonus">
          <div>
            <span className="reward-summary__bonus-kicker">Pack erhalten</span>
            <strong>{loot.pack.name || 'Data Cache'}</strong>
            <p>Liegt bei deinen Gratis-Packs.</p>
          </div>
        </section>
      )}

      <button type="button" className="reward-summary__next" onClick={onNext}>
        Weiter zur Kartenwahl
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 6h13M9 1l5 5-5 5" /></svg>
      </button>
    </div>
  );
}
// ── STAGE 2: CARD DRAFT ──────────────────────────
function CardDraftStage({ rewardData, roguelikeRun, onApplyDraft, onSkip: realOnSkip, isCoop = false, conn, squadSize = 2, broadcast }) {
  const [step, setStep] = useState(1); 
  const [hoveredUpgradeKey, setHoveredUpgradeKey] = useState(null);
  
  const [phase1Readies, setPhase1Readies] = useState(0); 
  const [phase2Readies, setPhase2Readies] = useState(0); 
  const [sharedPool, setSharedPool] = useState([]); 
  const [collectedLeftovers, setCollectedLeftovers] = useState([]); 
  
  const deck = roguelikeRun?.runDeck || { chars: [], effs: [] };
  const draftCards = rewardData?.draft || [];
  const teamPlan = loadTeamPlan(roguelikeRun);
  const allPool = [...(cardsData.characters || []), ...(cardsData.effects || []), ...(cardsData.actions || []), ...(cardsData.items || [])];
  
  const getFullCardData = (c) => {
    if (!c) return null;
    const base = allPool.find(p => p.name === c.name);
    return base ? { ...base, ...c, level: c.level || 1 } : c;
  };

  const [pendingSelfCard, setPendingSelfCard] = useState(null);
  const [levelUpCard, setLevelUpCard] = useState(null);
  const [levelUpPhase, setLevelUpPhase] = useState(0);
  
  const [replaceIdx, setReplaceIdx] = useState(null);
  const [replaceIn, setReplaceIn] = useState(null);

  const finishPhase1 = (pickedCard) => {
      // Jede abgelegte Karte bekommt eine einzigartige ID, damit niemand beim First-Come-First-Serve die falsche Karte sniped
      const rem = draftCards
        .filter(c => c?.name !== pickedCard?.name)
        .map((c, index) => ({
          ...c,
          instId: deriveSeed(
            roguelikeRun?.seed ?? 0,
            'draft-leftover',
            roguelikeRun?.sector,
            roguelikeRun?.node,
            pickedCard?.name,
            c?.name,
            index,
          ).toString(36),
        }));
      if (isCoop) {
          if (broadcast) {
              setCollectedLeftovers(prev => [...prev, ...rem]);
              setPhase1Readies(prev => prev + 1);
          } else if (conn) {
              sendNetworkMessage(conn, { type: 'DRAFT_PHASE_1_DONE', remaining: rem }, conn.peer);
          }
          setStep(3); // Waiting screen
      } else {
          realOnSkip(); // Solo-Runs haben keinen Shared Pool und gehen direkt weiter
      }
  };

  const finishPhase2 = React.useCallback(() => {
      if (isCoop) {
          if (broadcast) {
              setPhase2Readies(prev => prev + 1);
          } else if (conn) {
              sendNetworkMessage(conn, { type: 'DRAFT_PHASE_2_DONE' }, conn.peer);
          }
          setStep(6); // Syncing screen
      }
  }, [conn, isCoop, broadcast]);

  // Network Listener
  useEffect(() => {
    if (!conn || !isCoop) return;
    const handleData = (incoming) => {
      const data = validateNetworkMessage(incoming);
      if (!data) return;
      if (data.type === 'DRAFT_PHASE_1_DONE') {
          if (broadcast) { 
              setCollectedLeftovers(prev => [...prev, ...data.remaining]);
              setPhase1Readies(prev => prev + 1);
          }
      } else if (data.type === 'SHARED_POOL') {
          setSharedPool(data.pool);
          setStep(4); // Switch to Shared Draft
      } else if (data.type === 'CLAIM_CARD') {
          if (broadcast) { 
              setSharedPool(prev => {
                  const exists = prev.find(c => c.instId === data.card.instId);
                  if (exists) {
                      const newPool = prev.filter(c => c.instId !== data.card.instId);
                      broadcast({ type: 'CARD_CLAIMED', card: data.card, claimer: data.claimer });
                      broadcast({ type: 'SHARED_POOL', pool: newPool });
                      return newPool;
                  }
                  return prev;
              });
          }
      } else if (data.type === 'CARD_CLAIMED') {
          if (data.claimer === (conn.peer || 'host')) {
              const existing = [...deck.chars, ...deck.effs].find(c => c.name === data.card.name);
              if (existing) {
                  onApplyDraft(data.card, null, null, true, false);
              } else if (isVaultFull()) {
                  setPendingSelfCard(getFullCardData(data.card));
                  setReplaceIdx(null);
                  setReplaceIn(null);
                  setStep(5);
                  return;
              } else {
                  // Non-upgrade: auto-route to vault
                  onApplyDraft(data.card, null, null, false, true);
              }
              finishPhase2();
          }
      } else if (data.type === 'DRAFT_PHASE_2_DONE') {
          if (broadcast) setPhase2Readies(prev => prev + 1);
      } else if (data.type === 'REWARD_PHASE_COMPLETE') {
          realOnSkip(); 
      }
    };
    conn.on('data', handleData);
    return () => conn.off('data', handleData);
  }, [conn, isCoop, broadcast, deck, onApplyDraft, finishPhase2, realOnSkip]);

  // FIX: Host Proceed to Phase 2 mit 45s Auto-Proceed Timeout
  useEffect(() => {
      if (!isCoop || !broadcast) return;

      const allReady = phase1Readies >= squadSize;
      const delay = allReady ? 100 : 45000; // 45 Sekunden Timeout für AFK-Spieler

      const timer = setTimeout(() => {
          const stableLeftovers = [...collectedLeftovers].sort((a, b) =>
            String(a?.instId || '').localeCompare(String(b?.instId || ''))
          );
          const combined = seededShuffle(
            stableLeftovers,
            roguelikeRun?.seed ?? 0,
            'shared-pool',
            roguelikeRun?.sector,
            roguelikeRun?.node,
          );
          broadcast({ type: 'SHARED_POOL', pool: combined });
          setSharedPool(combined);
          setStep(4);
      }, delay);

      return () => clearTimeout(timer);
  }, [isCoop, phase1Readies, broadcast, squadSize, collectedLeftovers, roguelikeRun?.seed, roguelikeRun?.sector, roguelikeRun?.node]);

  // FIX: Host Finish Reward Phase mit 30s Auto-Proceed Timeout
  useEffect(() => {
      if (!isCoop || !broadcast) return;

      const allReady = phase2Readies >= squadSize;
      const delay = allReady ? 100 : 30000; // 30 Sekunden Timeout für Trödler

      const timer = setTimeout(() => {
          broadcast({ type: 'REWARD_PHASE_COMPLETE' });
          realOnSkip();
      }, delay);

      return () => clearTimeout(timer);
  }, [isCoop, phase2Readies, broadcast, squadSize, realOnSkip]);

  // Vault-Kapazität: 2 Plätze, +1 je Vault-Expander-Modul
  const vaultSize = 2 + (roguelikeRun?.augments?.filter(a => a.type === 'vault_expander').length || 0);
  const isVaultFull = () => (roguelikeRun?.bank?.length || 0) >= vaultSize;

  const handleSelectSelfCard = (card) => {
    playSound('click');
    const existing = [...deck.chars, ...deck.effs].find(c => c.name === card.name);
    if (existing) {
      // Upgrade: level up existing squad card
      const fromLevel = existing.level || 1;
      const toLevel = fromLevel + 1;
      setLevelUpCard({ card: getFullCardData(card), fromLevel, toLevel });
      setLevelUpPhase(1);
      playSound('upgrade');
      setTimeout(() => { setLevelUpPhase(2); playSound('upgrade'); }, 600);
      setTimeout(() => {
        onApplyDraft(card, null, null, true, false);
        finishPhase1(card);
        setLevelUpPhase(3);
      }, 1800);
      setTimeout(() => {
        setLevelUpCard(null);
        setLevelUpPhase(0);
      }, 2800);
    } else if (isVaultFull()) {
      // Vault voll: Spieler wählt, welche Karte rausfliegt (Squad, Taktiken oder Vault)
      setPendingSelfCard(getFullCardData(card));
      setReplaceIdx(null);
      setReplaceIn(null);
      setStep(2);
    } else {
      // Non-upgrade: auto-route to vault
      playSound('win');
      onApplyDraft(card, null, null, false, true);
      finishPhase1(card);
    }
  };

  const handleSkipSelfDraft = () => {
    playSound('click');
    finishPhase1(null);
  };

  const confirmSelfReplace = () => {
    if (replaceIdx === null || replaceIn === null) return;
    playSound('upgrade');
    onApplyDraft(pendingSelfCard, replaceIdx, replaceIn, false, false);
    finishPhase1(pendingSelfCard);
  };

  const cancelSelfReplace = () => {
    setPendingSelfCard(null);
    setReplaceIdx(null);
    setReplaceIn(null);
    setStep(1);
  };

  const pickResidual = (card) => {
    playSound('click');
    if (broadcast) {
        const exists = sharedPool.find(c => c.instId === card.instId);
        if (exists) {
            const newPool = sharedPool.filter(c => c.instId !== card.instId);
            setSharedPool(newPool);
            broadcast({ type: 'SHARED_POOL', pool: newPool });
            
            const existing = [...deck.chars, ...deck.effs].find(c => c.name === card.name);
            if (existing) {
                onApplyDraft(card, null, null, true, false);
            } else if (isVaultFull()) {
                setPendingSelfCard(getFullCardData(card));
                setReplaceIdx(null);
                setReplaceIn(null);
                setStep(5);
                return;
            } else {
                // Non-upgrade: auto-route to vault
                onApplyDraft(card, null, null, false, true);
            }
            finishPhase2();
        }
    } else {
        sendNetworkMessage(conn, { type: 'CLAIM_CARD', card, claimer: conn.peer }, conn.peer);
    }
  };

  const skipResidual = () => {
    playSound('click');
    finishPhase2();
  };

  const confirmResidualReplace = () => {
      if (replaceIdx === null || replaceIn === null) return;
      playSound('upgrade');
      onApplyDraft(pendingSelfCard, replaceIdx, replaceIn, false, false);
      finishPhase2(); 
  };

  useEffect(() => { playSound('matchIntro'); }, []);

  // --- RENDER HELPERS ---
  const renderReplaceScreen = (title, subtitle, cardToPlace, onConfirm, onCancel, cancelText) => {
      const isPlacingEff = cardToPlace?.type === 'effect' || cardToPlace?.buff !== undefined;
      return (
        <div className="screen active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px', overflowY: 'auto' }}>
          <style>{`
            .squad-draft-grid { display: grid; grid-template-columns: repeat(6, 180px); gap: 15px; }
            .tactics-draft-grid { display: flex; flex-wrap: wrap; gap: 15px; }
            @media (max-width: 1650px) { .squad-draft-grid { grid-template-columns: repeat(3, 180px); } }
          `}</style>
          <div style={{ width: '100%', maxWidth: '1800px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div className="game-title-small" style={{ color: step === 5 ? 'var(--ep)' : 'var(--win)', fontSize: '3rem', marginBottom: '15px' }}>⬡ {title}</div>
            <div className="mono" style={{ color: 'rgba(255,255,255,0.6)', fontSize: '1.2rem', marginBottom: '50px', letterSpacing: '2px' }}>{subtitle}</div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '40px', alignItems: 'flex-start', flexWrap: 'wrap', width: '100%' }}>
                {/* LINKE SPALTE (Neue Karte) */}
                <div style={{ width: '380px', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{ position: 'relative', width: '360px', height: '504px', overflow: 'hidden', borderRadius: '16px', boxShadow: `0 0 50px ${step === 5 ? 'rgba(255,0,127,0.3)' : 'rgba(0,229,255,0.3)'}` }}>
                        <div style={{ transform: 'scale(1)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                            <Card card={cardToPlace} context="hand" />
                        </div>
                    </div>
                    <button onClick={onCancel} className="menu-btn" style={{ width: '100%', marginTop: '30px', padding: '18px', borderColor: 'var(--lose)', color: 'var(--lose)', fontSize: '1rem', fontWeight: 'bold' }}>
                        {cancelText}
                    </button>
                </div>

                {/* RECHTE SPALTE (Squad Grid) */}
                <div style={{ flex: 1, maxWidth: '1200px' }}>
                    <div className="mono" style={{ fontSize: '1.1rem', marginBottom: '20px', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>DEIN AKTUELLER SQUAD (SLOT WÄHLEN)</div>
                    <div className="squad-draft-grid">
                        {deck.chars.map((c, i) => {
                            const isAvatar = i === 0;
                            const isDisabled = isAvatar || isPlacingEff;
                            const fullData = getFullCardData(c);
                            const isSelected = replaceIdx===i && replaceIn==='chars';
                            return (
                            <div key={i} onClick={isDisabled ? undefined : () => { 
                                setReplaceIdx(i); setReplaceIn('chars'); 
                            }} 
                                 style={{ cursor: isDisabled ? 'not-allowed' : 'pointer', border: isSelected ? `4px solid ${step===5 ? 'var(--ep)' : 'var(--win)'}` : '2px solid #2a3a4a', borderRadius: '10px', background: isSelected ? (step===5 ? 'rgba(255,0,127,0.1)' : 'rgba(0,229,255,0.1)') : 'rgba(0,0,0,0.5)', position: 'relative', width: '180px', height: '252px', overflow: 'hidden', transition: 'all 0.2s', boxShadow: isSelected ? `0 0 30px ${step===5 ? 'rgba(255,0,127,0.5)' : 'rgba(0,229,255,0.5)'}` : 'none' }}
                                 onMouseEnter={isDisabled ? undefined : (e) => e.currentTarget.style.transform = 'translateY(-5px)'}
                                 onMouseLeave={isDisabled ? undefined : (e) => e.currentTarget.style.transform = 'none'}
                            >
                                <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none', filter: isDisabled ? 'grayscale(0.8) brightness(0.5)' : 'none' }}>
                                    <Card card={fullData} context="hand" />
                                </div>
                                {isDisabled && (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10, background: 'rgba(0,0,0,0.4)' }}>
                                        <div className="mono" style={{ background: 'rgba(0,0,0,0.8)', padding: '6px 12px', border: '1px solid #555', borderRadius: '4px', color: isAvatar ? '#bc13fe' : '#888', fontWeight: 'bold', fontSize: '0.8rem', letterSpacing: '2px', boxShadow: isAvatar ? '0 0 10px rgba(188,19,254,0.3)' : 'none' }}>
                                            {isAvatar ? 'AVATAR' : 'LOCKED'}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )})}
                    </div>
                    <div className="mono" style={{ fontSize: '1.1rem', margin: '40px 0 20px', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>DEINE TAKTIKEN</div>
                    <div className="tactics-draft-grid">
                        {deck.effs.map((c, i) => {
                            const isDisabled = !isPlacingEff;
                            const fullData = getFullCardData(c);
                            const isSelected = replaceIdx===i && replaceIn==='effs';
                            return (
                            <div key={i} onClick={isDisabled ? undefined : () => { setReplaceIdx(i); setReplaceIn('effs'); }} 
                                 style={{ cursor: isDisabled ? 'not-allowed' : 'pointer', border: isSelected ? `4px solid ${step===5 ? 'var(--ep)' : 'var(--eff-col)'}` : '2px solid #2a3a4a', borderRadius: '10px', background: isSelected ? (step===5 ? 'rgba(255,0,127,0.1)' : 'rgba(0,255,204,0.1)') : 'rgba(0,0,0,0.5)', position: 'relative', width: '180px', height: '252px', overflow: 'hidden', transition: 'all 0.2s', boxShadow: isSelected ? `0 0 30px ${step===5 ? 'rgba(255,0,127,0.5)' : 'rgba(0,255,204,0.5)'}` : 'none' }}
                                 onMouseEnter={isDisabled ? undefined : (e) => e.currentTarget.style.transform = 'translateY(-5px)'}
                                 onMouseLeave={isDisabled ? undefined : (e) => e.currentTarget.style.transform = 'none'}
                            >
                                <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none', filter: isDisabled ? 'grayscale(0.8) brightness(0.5)' : 'none' }}>
                                    <Card card={fullData} context="hand" />
                                </div>
                                {isDisabled && (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10, background: 'rgba(0,0,0,0.4)' }}>
                                        <div className="mono" style={{ background: 'rgba(0,0,0,0.8)', padding: '6px 12px', border: '1px solid #555', borderRadius: '4px', color: '#888', fontWeight: 'bold', fontSize: '0.8rem', letterSpacing: '2px' }}>
                                            LOCKED
                                        </div>
                                    </div>
                                )}
                            </div>
                        )})}
                    </div>

                    {(roguelikeRun?.bank?.length || 0) > 0 && (
                        <>
                            <div className="mono" style={{ fontSize: '1.1rem', margin: '40px 0 20px', color: 'rgba(255,255,255,0.5)', letterSpacing: '2px' }}>DEIN ENCRYPTION VAULT</div>
                            <div className="tactics-draft-grid">
                                {roguelikeRun.bank.map((c, i) => {
                                    const fullData = getFullCardData(c);
                                    const isSelected = replaceIdx===i && replaceIn==='bank';
                                    return (
                                    <div key={i} onClick={() => { setReplaceIdx(i); setReplaceIn('bank'); }} 
                                         style={{ cursor: 'pointer', border: isSelected ? `4px solid ${step===5 ? 'var(--ep)' : '#bc13fe'}` : '2px solid #2a3a4a', borderRadius: '10px', background: isSelected ? 'rgba(188,19,254,0.1)' : 'rgba(0,0,0,0.5)', position: 'relative', width: '180px', height: '252px', overflow: 'hidden', transition: 'all 0.2s', boxShadow: isSelected ? `0 0 30px rgba(188,19,254,0.5)` : 'none' }}
                                         onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-5px)'}
                                         onMouseLeave={(e) => e.currentTarget.style.transform = 'none'}
                                    >
                                        <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                                            <Card card={fullData} context="hand" />
                                        </div>
                                    </div>
                                )})}
                            </div>
                        </>
                    )}

                    <div style={{ display: 'flex', gap: '20px', width: '100%', marginTop: '50px' }}>
                        <button disabled={replaceIdx === null} onClick={onConfirm} className="menu-btn" style={{ flex: 1, padding: '22px', fontSize: '1.3rem', fontWeight: 'bold', borderColor: replaceIdx !== null ? (step===5 ? 'var(--ep)' : 'var(--win)') : '#444', background: replaceIdx !== null ? (step===5 ? 'rgba(255,0,127,0.1)' : 'rgba(0,229,255,0.1)') : 'transparent', color: replaceIdx !== null ? (step===5 ? 'var(--ep)' : 'var(--win)') : '#444' }}>
                            {step===5 ? 'KARTE ÜBERNEHMEN' : 'SLOT BESTÄTIGEN'}
                        </button>
                        {(step === 2 || step === 5) && (() => {
                            const vaultSize = 2 + (roguelikeRun?.augments?.filter(a => a.type === 'vault_expander').length || 0);
                            const bankFull = (roguelikeRun?.bank?.length || 0) >= vaultSize;
                            return (
                                <button onClick={() => {
                                    playSound('win');
                                    onApplyDraft(cardToPlace, null, null, false, true);
                                    if (step === 2) {
                                        finishPhase1(cardToPlace);
                                    } else {
                                        finishPhase2();
                                    }
                                }} disabled={bankFull} className="menu-btn" style={{ flex: 1, padding: '22px', fontSize: '1.3rem', fontWeight: 'bold', borderColor: bankFull ? '#444' : '#bc13fe', background: bankFull ? 'transparent' : 'rgba(188,19,254,0.1)', color: bankFull ? '#444' : '#bc13fe' }}>
                                    🔒 IN DEN VAULT ({roguelikeRun?.bank?.length || 0}/{vaultSize})
                                </button>
                            );
                        })()}
                    </div>
                </div>
            </div>
          </div>
        </div>
      );
  };

  // --- PHASE RENDERERS ---

  // ── LEVEL-UP ANIMATION OVERLAY ──────────────────────────────────────────
  if (levelUpCard) {
    const { card, fromLevel, toLevel } = levelUpCard;
    const isClimax = levelUpPhase >= 2;
    return (
      <div style={{
        position: 'fixed', inset: 0, zIndex: 10001,
        background: 'rgba(5,0,12,0.97)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        animation: levelUpPhase === 3 ? 'levelUpFadeOut 0.8s ease-out forwards' : 'levelUpFadeIn 0.4s ease-out forwards',
      }}>
        <style>{`
          @keyframes levelUpFadeIn  { from { opacity:0 } to { opacity:1 } }
          @keyframes levelUpFadeOut { from { opacity:1 } to { opacity:0 } }
          @keyframes lvlRing { 0%{transform:scale(0.6);opacity:0.9} 100%{transform:scale(2.2);opacity:0} }
          @keyframes lvlShine { 0%{opacity:0;transform:scaleX(0)} 40%{opacity:1} 100%{opacity:0;transform:scaleX(1)} }
          @keyframes lvlNum { 0%{transform:translateY(30px);opacity:0} 100%{transform:translateY(0);opacity:1} }
          @keyframes lvlParticle { 0%{transform:translate(0,0) scale(1);opacity:1} 100%{transform:translate(var(--tx),var(--ty)) scale(0);opacity:0} }
        `}</style>

        {/* Radiale Partikel */}
        {isClimax && Array.from({length: 16}).map((_, i) => {
          const angle = (i / 16) * 360;
          const dist = 160 + ((i * 29) % 80);
          const tx = `${Math.cos(angle * Math.PI/180) * dist}px`;
          const ty = `${Math.sin(angle * Math.PI/180) * dist}px`;
          return (
            <div key={i} style={{
              position: 'absolute', top: '50%', left: '50%',
              width: i % 3 === 0 ? '6px' : '3px', height: i % 3 === 0 ? '6px' : '3px',
              borderRadius: '50%', background: '#bc13fe',
              '--tx': tx, '--ty': ty,
              animation: 'lvlParticle 0.9s ease-out forwards',
              animationDelay: `${i * 0.03}s`,
            }}/>
          );
        })}

        {/* Expandierende Ringe */}
        {isClimax && [0, 0.15, 0.3].map((delay, i) => (
          <div key={i} style={{
            position: 'absolute', top: '50%', left: '50%',
            width: '340px', height: '340px',
            marginLeft: '-170px', marginTop: '-170px',
            border: `${3 - i}px solid #bc13fe`,
            borderRadius: '50%',
            animation: `lvlRing 0.8s ease-out forwards`,
            animationDelay: `${delay}s`,
            opacity: 0,
          }}/>
        ))}

        {/* Karte */}
        <div style={{
          position: 'relative', zIndex: 2,
          transform: isClimax ? 'scale(1.06)' : 'scale(1)',
          transition: 'transform 0.4s cubic-bezier(0.175,0.885,0.32,1.275)',
          boxShadow: isClimax ? '0 0 80px #bc13fe, 0 0 160px rgba(188,19,254,0.4)' : '0 0 30px rgba(188,19,254,0.2)',
          borderRadius: '12px',
        }}>
          <div style={{ width: '300px', height: '420px', overflow: 'hidden', borderRadius: '12px' }}>
            <div style={{ transform: 'scale(0.833)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
              <Card card={{ ...card, level: toLevel }} levelPreviewFrom={fromLevel} context="hand" />
            </div>
          </div>
        </div>

        {/* Level-Up Badge */}
        <div style={{
          marginTop: '36px', display: 'flex', alignItems: 'center', gap: '20px',
          opacity: isClimax ? 1 : 0,
          transition: 'opacity 0.3s 0.2s',
        }}>
          <div style={{ position: 'relative', overflow: 'hidden' }}>
            {/* Shine sweep */}
            {isClimax && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(255,255,255,0.35),transparent)', animation: 'lvlShine 0.7s ease-out 0.1s forwards', opacity: 0 }}/>}
            <div className="mono" style={{
              padding: '14px 40px',
              background: 'linear-gradient(135deg, rgba(188,19,254,0.3), rgba(188,19,254,0.1))',
              border: '2px solid #bc13fe',
              fontSize: '1.4rem', fontWeight: 900, letterSpacing: '6px', color: '#fff',
              textShadow: '0 0 20px #bc13fe',
              clipPath: 'polygon(12px 0%,100% 0%,calc(100% - 12px) 100%,0% 100%)',
            }}>
              ⬡ LEVEL UP
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="mono" style={{ fontSize: '1.8rem', color: 'rgba(255,255,255,0.35)', animation: 'lvlNum 0.3s ease-out forwards' }}>L{fromLevel}</div>
            <div className="mono" style={{ fontSize: '1.2rem', color: '#bc13fe' }}>→</div>
            <div className="mono" style={{ fontSize: '2.2rem', fontWeight: 900, color: '#bc13fe', textShadow: '0 0 20px #bc13fe', animation: 'lvlNum 0.4s ease-out 0.15s both' }}>L{toLevel}</div>
          </div>
        </div>

        {/* Kartenname */}
        <div style={{
          marginTop: '16px',
          fontFamily: "'Barlow Condensed',sans-serif", fontSize: '1.1rem', fontWeight: 700,
          color: 'rgba(255,255,255,0.5)', letterSpacing: '3px',
          opacity: isClimax ? 1 : 0, transition: 'opacity 0.3s 0.3s',
        }}>
          {card.name.toUpperCase()}
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="screen active reward-draft-screen" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', overflowY: 'auto' }}>
        <style>{`
          @keyframes shimmerBtn {
            0%   { transform: translateX(-100%); }
            100% { transform: translateX(100%); }
          }
        `}</style>
        <div style={{ width: '100%', maxWidth: '1400px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center', textAlign: 'center', marginBottom: '30px' }}>
            <div>
              <div className="game-title-small" style={{ color: 'var(--win)', fontSize: '2.5rem', marginBottom: '5px' }}>⬡ RUN UPGRADE</div>
              <div className="mono" style={{ fontSize: '1rem', color: 'rgba(0,229,255,0.5)', letterSpacing: '3px' }}>DECK-DRAFT VERFÜGBAR</div>
            </div>
          </div>
          
          {isCoop && (
            <>
              <div className="game-title-small" style={{ color: 'var(--win)', fontSize: '1.8rem', marginBottom: '10px' }}>⬡ PHASE 1: INDIVIDUELLE AUSWAHL</div>
              <div className="mono" style={{ fontSize: '1rem', color: 'rgba(0,229,255,0.5)', letterSpacing: '3px', marginBottom: '50px' }}>WÄHLE EINE KARTE. DER REST GEHT IN DEN SQUAD-POOL.</div>
            </>
          )}
          {!isCoop && (
            <div className="mono" style={{ fontSize: '0.85rem', color: 'rgba(0,229,255,0.4)', letterSpacing: '2px', marginBottom: '20px' }}>
              Wähle eine Karte. Vorhandene Karten steigen ein Level, neue kommen in den Vault.
            </div>
          )}
          
          <div className="reward-draft-choices" style={{ display: 'flex', justifyContent: 'center', gap: '60px', flexWrap: 'wrap' }}>
            {draftCards.map((c, i) => {
              const existing = [...deck.chars, ...deck.effs].find(dk => dk.name === c.name);
              const existingLevel = existing?.level || 1;
              const upgradeKey = `draft-${i}`;
              const showUpgradePreview = Boolean(existing) && hoveredUpgradeKey === upgradeKey;
              const currentCard = existing ? getFullCardData(existing) : c;
              const displayedCard = showUpgradePreview
                ? { ...currentCard, level: existingLevel + 1 }
                : currentCard;
              const planned = isCardInTeamPlan(teamPlan, c);
              return (
              <div
                key={i}
                role="button"
                tabIndex={0}
                aria-pressed={planned}
                aria-label={`${c.name} ${existing ? 'verbessern' : 'übernehmen'}`}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); handleSelectSelfCard(c); } }}
                onFocus={() => existing && setHoveredUpgradeKey(upgradeKey)}
                onBlur={() => setHoveredUpgradeKey(null)}
                onClick={() => handleSelectSelfCard(c)}
                style={{ width: '342px', height: '478px', cursor: 'pointer', position: 'relative', transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)', borderRadius: '12px', boxShadow: '0 0 30px rgba(0,0,0,0.6)' }}
                onMouseEnter={event => {
                  if (existing) setHoveredUpgradeKey(upgradeKey);
                  event.currentTarget.style.transform = 'translateY(-15px) scale(1.03)';
                }}
                onMouseLeave={event => {
                  if (existing) setHoveredUpgradeKey(null);
                  event.currentTarget.style.transform = 'none';
                }}
                className={`team-plan-offer${planned ? ' is-planned' : ''}`}
              >
                <div className="team-plan-offer__frame" style={{ width: '100%', height: '100%', overflow: 'hidden', borderRadius: '12px', border: planned ? '3px solid #62efff' : '3px solid transparent', transition: 'border 0.2s' }} onMouseEnter={event => { if (!planned) event.currentTarget.style.border = '3px solid var(--win)'; }} onMouseLeave={event => { if (!planned) event.currentTarget.style.border = '3px solid transparent'; }}>
                  <div style={{ transform: 'scale(0.95)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                    <Card card={displayedCard} levelPreviewFrom={showUpgradePreview ? existingLevel : null} context="hand" />
                  </div>
                </div>
                {planned && <div className={`team-plan-offer__badge${existing ? ' is-upgrade' : ''}`}>TEAMPLAN{existing ? ' · UPGRADE' : ' · ZIEL'}</div>}
                {existing
                  ? <div className="draft-level-chip" aria-label={`Upgrade von Level ${existingLevel} auf Level ${existingLevel + 1}`}>
                      <span>LVL {existingLevel}</span><b aria-hidden="true">→</b><strong>{showUpgradePreview ? `LVL ${existingLevel + 1} · VORSCHAU` : `LVL ${existingLevel + 1}`}</strong>
                    </div>
                  : <div className="draft-level-chip is-vault">LVL {c.level || 1} · VAULT</div>
                }
                <div className={`draft-upgrade-hint${showUpgradePreview ? ' is-previewing' : ''}`} aria-live="polite">
                  {showUpgradePreview ? `VORSCHAU · LEVEL ${existingLevel + 1} · STATS AKTUALISIERT` : existing ? 'HOVER FÜR UPGRADE-VORSCHAU' : 'KARTE KOMMT IN DEN VAULT'}
                </div>
              </div>
            )})}
          </div>

          <div style={{ marginTop: '70px', display: 'flex', justifyContent: 'center', width: '100%' }}>
            <button 
              onClick={handleSkipSelfDraft} 
              style={{
                position: 'relative', overflow: 'hidden',
                width: '420px', padding: '22px 0',
                background: 'linear-gradient(90deg, rgba(0,229,255,0.18) 0%, rgba(0,229,255,0.08) 100%)',
                border: '2px solid var(--win)',
                color: '#fff',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '1.15rem', fontWeight: 900, letterSpacing: '8px',
                cursor: 'pointer',
                boxShadow: '0 0 40px rgba(0,229,255,0.25), 0 0 80px rgba(0,229,255,0.1), inset 0 0 20px rgba(0,229,255,0.08)',
                textShadow: '0 0 12px rgba(0,229,255,0.8)',
                transition: 'all 0.2s ease-out',
                clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
              }}
            >
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg, transparent 0%, rgba(0,229,255,0.12) 50%, transparent 100%)',
                animation: 'shimmerBtn 2s ease-in-out infinite',
                pointerEvents: 'none',
              }} />
              ABLEHNEN ›
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 2) {
      return renderReplaceScreen(
        isVaultFull() ? 'VAULT VOLL' : 'EIGENE KARTE PLATZIEREN',
        isVaultFull()
          ? `WÄHLE, WELCHE KARTE FÜR ${pendingSelfCard?.name} RAUSFLIEGT – AUS DEM SQUAD ODER DEM VAULT`
          : `WÄHLE EINEN SLOT ZUM ERSETZEN FÜR: ${pendingSelfCard?.name}`, pendingSelfCard, confirmSelfReplace, cancelSelfReplace, 'DOCH NICHT BEHALTEN');
  }

  if (step === 3) {
    return (
      <div className="screen active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 30px' }}>
        <div style={{ width: '100%', maxWidth: '1400px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ textAlign: 'center', marginBottom: '50px' }}>
            <div className="game-title-small" style={{ color: 'var(--ep)', fontSize: '2.5rem', marginBottom: '5px', animation: 'pulse 2s infinite' }}>📡 NEURAL BRIDGE: LINKED</div>
            <div className="mono" style={{ fontSize: '1.2rem', color: 'rgba(188,19,254,0.6)', letterSpacing: '4px' }}>WARTE AUF SQUAD ({phase1Readies}/{squadSize})...</div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 4) {
    return (
      <div className="screen active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', overflowY: 'auto' }}>
        <div style={{ width: '100%', maxWidth: '1400px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          
          <div style={{ textAlign: 'center', marginBottom: '50px' }}>
            <div className="game-title-small" style={{ color: '#bc13fe', fontSize: '2.5rem', marginBottom: '5px' }}>⬡ PHASE 2: SQUAD POOL</div>
            <div className="mono" style={{ fontSize: '1rem', color: 'rgba(188,19,254,0.5)', letterSpacing: '3px' }}>FIRST COME, FIRST SERVE! WÄHLE EINE KARTE ODER SKIP.</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '30px', flexWrap: 'wrap', minHeight: '480px' }}>
            {sharedPool.length === 0 ? (
                <div className="mono" style={{ alignSelf: 'center', color: '#444', fontSize: '1.5rem', letterSpacing: '4px' }}>[ POOL IST LEER ]</div>
            ) : (
                sharedPool.map((c) => {
                  const planned = isCardInTeamPlan(teamPlan, c);
                  const existing = [...deck.chars, ...deck.effs].find(dk => dk.name === c.name);
                  const existingLevel = existing?.level || 1;
                  const upgradeKey = `shared-${c.instId}`;
                  const showUpgradePreview = Boolean(existing) && hoveredUpgradeKey === upgradeKey;
                  const currentCard = existing ? getFullCardData(existing) : c;
                  const displayedCard = showUpgradePreview
                    ? { ...currentCard, level: existingLevel + 1 }
                    : currentCard;
                  return (
                    <div
                      key={c.instId}
                      role="button"
                      tabIndex={0}
                      aria-pressed={planned}
                      aria-label={`${c.name} ${existing ? 'verbessern' : 'übernehmen'}`}
                      className={`team-plan-offer${planned ? ' is-planned team-plan-offer--pool' : ''}`}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pickResidual(c); } }}
                      onFocus={() => existing && setHoveredUpgradeKey(upgradeKey)}
                      onBlur={() => setHoveredUpgradeKey(null)}
                      onClick={() => pickResidual(c)}
                      style={{ width: '280px', height: '392px', cursor: 'pointer', position: 'relative', transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)', borderRadius: '12px', boxShadow: '0 0 30px rgba(0,0,0,0.6)' }}
                      onMouseEnter={event => {
                        if (existing) setHoveredUpgradeKey(upgradeKey);
                        event.currentTarget.style.transform = 'translateY(-10px) scale(1.03)';
                      }}
                      onMouseLeave={event => {
                        if (existing) setHoveredUpgradeKey(null);
                        event.currentTarget.style.transform = 'none';
                      }}
                    >
                      <div className="team-plan-offer__frame" style={{ width: '100%', height: '100%', overflow: 'hidden', borderRadius: '12px', border: planned ? '2px solid #62efff' : '2px solid transparent', transition: 'border 0.2s' }} onMouseEnter={event => { if (!planned) event.currentTarget.style.border='2px solid #bc13fe'; }} onMouseLeave={event => { if (!planned) event.currentTarget.style.border='2px solid transparent'; }}>
                        <div style={{ transform: 'scale(0.77)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                          <Card card={displayedCard} levelPreviewFrom={showUpgradePreview ? existingLevel : null} context="hand" />
                        </div>
                      </div>
                      {planned && <div className={`team-plan-offer__badge${existing ? ' is-upgrade' : ''}`}>TEAMPLAN{existing ? ' · UPGRADE' : ' · ZIEL'}</div>}
                      <div className="mono" style={{ position: 'absolute', bottom: -20, left: '50%', transform: 'translateX(-50%)', color: '#bc13fe', fontSize: '0.75rem', letterSpacing: '2px', opacity: 0.8 }}>
                        {existing
                          ? showUpgradePreview ? `LVL ${existingLevel} → ${existingLevel + 1} · VORSCHAU` : `LVL ${existingLevel} → ${existingLevel + 1} · HOVER`
                          : 'KLICK ZUM ÜBERNEHMEN'}
                      </div>
                    </div>
                  );
                })
            )}
          </div>

          <div style={{ marginTop: '80px', display: 'flex', justifyContent: 'center', gap: '30px', width: '100%' }}>
            <button 
              onClick={skipResidual} 
              style={{
                width: '240px', padding: '18px 0',
                background: 'rgba(0,0,0,0.6)', border: '1px solid #444',
                color: '#888', fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '0.9rem', fontWeight: 700, letterSpacing: '4px',
                cursor: 'pointer', transition: 'all 0.2s',
                clipPath: 'polygon(10px 0%, 100% 0%, calc(100% - 10px) 100%, 0% 100%)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#888'; e.currentTarget.style.color = '#fff'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = '#444'; e.currentTarget.style.color = '#888'; }}
            >
              ÜBERSPRINGEN
            </button>

            <button 
              onClick={() => { playSound('win'); skipResidual(); }} 
              style={{
                position: 'relative', overflow: 'hidden',
                width: '420px', padding: '20px 0',
                background: 'linear-gradient(90deg, rgba(255,215,0,0.18) 0%, rgba(255,215,0,0.08) 100%)',
                border: '2px solid var(--ep)',
                color: '#fff',
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '1.1rem', fontWeight: 900, letterSpacing: '6px',
                cursor: 'pointer',
                boxShadow: '0 0 40px rgba(255,215,0,0.2), inset 0 0 20px rgba(255,215,0,0.08)',
                textShadow: '0 0 10px rgba(255,215,0,0.8)',
                transition: 'all 0.2s ease-out',
                clipPath: 'polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%)',
              }}
            >
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.15) 50%, transparent 100%)',
                animation: 'shimmerBtn 2.5s ease-in-out infinite',
                pointerEvents: 'none',
              }} />
              RECYCLE FÜR +50 CR
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 5) {
      return renderReplaceScreen('ASSET GEFUNDEN', isVaultFull() ? `VAULT VOLL – WÄHLE, WELCHE KARTE FÜR ${pendingSelfCard?.name} RAUSFLIEGT` : `MÖCHTEST DU DIESES ASSET ÜBERNEHMEN?`, pendingSelfCard, confirmResidualReplace, skipResidual, 'VERWERFEN');
  }

  if (step === 6) {
    return (
      <div className="screen active" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px' }}>
        <div className="game-title-small" style={{ color: 'var(--ep)', fontSize: '3rem', marginBottom: '15px', animation: 'pulse 2s infinite' }}>📡 SYNCING SQUAD...</div>
        <div className="mono" style={{ color: 'rgba(255,255,255,0.6)', fontSize: '1.2rem', marginBottom: '50px', letterSpacing: '4px' }}>WARTE AUF PARTNER ({phase2Readies}/{squadSize})</div>
      </div>
    );
  }

  return null;
}

function AugmentStage({ augments, onSelect }) {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '30px', padding: '20px', textAlign: 'center' }}>
      <CyberConfetti />
      <div className="glass-panel animate-panel-in" style={{ borderColor: '#bc13fe', padding: '40px', maxWidth: '800px', width: '100%', background: 'rgba(5, 2, 14, 0.95)' }}>
        <Corners color="#bc13fe" size={12}/>
        <div className="mono" style={{ fontSize: '0.8rem', color: '#bc13fe', letterSpacing: '6px', marginBottom: '15px' }}>▸ SECTOR BOSS DEFEATED</div>
        <h1 style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: '2.5rem', fontWeight: 900, color: '#fff', letterSpacing: '4px', margin: '0 0 20px 0', textShadow: '0 0 30px rgba(188,19,254,0.3)' }}>
          NEURAL AUGMENTATION
        </h1>
        <p className="mono" style={{ color: '#ccc', fontSize: '0.9rem', lineHeight: '1.6', marginBottom: '40px' }}>
          Wähle ein System-Upgrade für den Rest dieses Runs.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
          {augments.map(aug => (
            <button type="button" key={aug.id} onClick={() => { playSound('upgrade'); onSelect(aug); }} style={{ padding: '25px 20px', background: 'rgba(188,19,254,0.08)', border: '1px solid rgba(188,19,254,0.3)', borderRadius: '8px', cursor: 'pointer', transition: 'all 0.2s', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }} onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-5px)'} onMouseLeave={e => e.currentTarget.style.transform = 'none'}>
              <div style={{ fontSize: '2rem' }}>{aug.type === 'ep_start' ? '⚡' : '🧠'}</div>
              <div className="mono" style={{ fontSize: '1rem', color: '#bc13fe', fontWeight: 'bold' }}>{aug.name}</div>
              <div style={{ fontSize: '0.8rem', color: '#aaa' }}>{aug.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function TranscendenceStage({ onEndless, onExit }) {
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '30px', padding: '20px', textAlign: 'center' }}>
      <CyberConfetti />
      <div className="glass-panel animate-panel-in" style={{ borderColor: 'var(--ep)', padding: '40px', maxWidth: '600px', background: 'rgba(5, 2, 14, 0.95)' }}>
        <Corners color="var(--ep)" size={12}/>
        <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--ep)', letterSpacing: '6px', marginBottom: '15px' }}>▸ SYSTEM LIMIT REACHED</div>
        <h1 style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: '3rem', fontWeight: 900, color: '#fff', letterSpacing: '4px', margin: '0 0 20px 0', textShadow: '0 0 30px rgba(255,215,0,0.3)' }}>
          RUN ABGESCHLOSSEN
        </h1>
        <p className="mono" style={{ color: '#ccc', fontSize: '0.9rem', lineHeight: '1.6', marginBottom: '40px' }}>
          Du hast den Kern des Systems erreicht. Die Simulation wurde erfolgreich validiert.<br/><br/>
          Beende den Run jetzt für einen sicheren Exit oder übertakte deinen Avatar, um in den endlosen <b>OVERCLOCK MODE</b> vorzustoßen.
        </p>
        <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="menu-btn" style={{ borderColor: 'var(--lose)', color: 'var(--lose)', padding: '15px 30px', flex: 1, minWidth: '240px' }} onClick={onExit}>
            RUN ABSCHLIESSEN
          </button>
          <button className="menu-btn btn-primary" style={{ padding: '15px 30px', flex: 1, minWidth: '240px' }} onClick={onEndless}>
            ENDLOS-MODUS STARTEN
          </button>
        </div>
      </div>
    </div>
  );
}

// ── MAIN COMPONENT ──────────────────────────────────────────
export default function RoguelikeReward({ rewardData, roguelikeRun, onApplyDraft, onSkip, onFinishRun, onContinueEndless, onStageChange, onViewRunMap, onCloseRunMap, runMapPreview = null, isCoop = false, conn, squadSize = 2, broadcast }) {
  React.useEffect(() => {
    for (const card of rewardData?.draft || []) prepareArt(cardArtUrl(card));
  }, [rewardData?.draft]);
  const [stage, setStage] = useState(rewardData?.stage || 'summary');
  const runMapTriggerRef = useRef(null);
  const wasRunMapOpenRef = useRef(false);
  const isRunMapOpen = Boolean(runMapPreview);

  useEffect(() => {
    if (isRunMapOpen) {
      wasRunMapOpenRef.current = true;
      window.requestAnimationFrame(() => {
        document.querySelector('#reward-run-map-preview .roguelike-map-header button')?.focus();
      });
      return;
    }
    if (wasRunMapOpenRef.current) {
      wasRunMapOpenRef.current = false;
      runMapTriggerRef.current?.focus();
    }
  }, [isRunMapOpen]);

  useEffect(() => {
    if (!isRunMapOpen) return undefined;
    const handleRunMapEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRunMap?.();
    };
    window.addEventListener('keydown', handleRunMapEscape);
    return () => window.removeEventListener('keydown', handleRunMapEscape);
  }, [isRunMapOpen, onCloseRunMap]);

  if (!rewardData || !roguelikeRun) return null;

  const moveTo = next => {
    onStageChange?.(next);
    setStage(next);
  };

  const handleDraftComplete = () => {
    if (rewardData.augments && rewardData.augments.length > 0) {
      moveTo('augment');
    } else if (rewardData.isTranscendenceTrigger) {
      moveTo('transcendence');
    } else {
      onSkip(); // Zurück zur Map
    }
  };

  const handleAugmentComplete = (chosenAugment) => {
    // FIX: chosenAugment ist jetzt das 6. Argument (isUpgrade=false, sendToBank=false)
    onApplyDraft(null, null, null, false, false, chosenAugment);
    if (rewardData.isTranscendenceTrigger) {
      moveTo('transcendence');
    } else {
      onSkip();
    }
  };

  return (
    <div style={{position:'fixed', inset:0, background:'#070706', zIndex:10000, overflowY:'auto'}}>
      <div inert={isRunMapOpen} aria-hidden={isRunMapOpen || undefined}>
       {onViewRunMap && (
         <button
           type="button"
           className="reward-run-map-button"
           aria-label="Run-Map öffnen und aktuelles Team ansehen"
           aria-expanded={isRunMapOpen}
           aria-controls="reward-run-map-preview"
           ref={runMapTriggerRef}
           onClick={() => { playSound('click'); onViewRunMap(); }}
         >
           <Map size={16} aria-hidden="true" />
           <span>RUN-MAP</span>
           <strong>TEAM PRÜFEN</strong>
         </button>
       )}
       {stage === 'summary' && rewardData.hpUpdate && (
          <LootSummaryStage 
             rewardData={rewardData} 
             roguelikeRun={roguelikeRun} 
             onNext={() => moveTo('draft')}
          />
       )}
       
       {stage === 'draft' && (
          <CardDraftStage 
             rewardData={rewardData} 
             roguelikeRun={roguelikeRun}
             onApplyDraft={onApplyDraft} 
             onSkip={handleDraftComplete}
             isCoop={isCoop}
             conn={conn}
             squadSize={squadSize}
             broadcast={broadcast}
          />
       )}

       {stage === 'augment' && rewardData.augments && (
          <AugmentStage 
             augments={rewardData.augments}
             onSelect={handleAugmentComplete}
          />
       )}

       {stage === 'transcendence' && (
          <TranscendenceStage 
             onEndless={() => onContinueEndless ? onContinueEndless() : onSkip()}
             onExit={() => { playSound('click'); onFinishRun(); }} 
          />
       )}
      </div>

       {isRunMapOpen && (
         <div
           id="reward-run-map-preview"
           className="reward-map-preview-overlay"
           role="dialog"
           aria-modal="true"
           aria-label="Run-Map – aktuelles Team"
         >
           {runMapPreview}
         </div>
       )}
    </div>
  );
}
