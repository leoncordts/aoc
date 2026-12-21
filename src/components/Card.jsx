import React, { useRef, useEffect, useState, memo } from 'react';
import { createPortal } from 'react-dom';
import {
  getFactionBuffs,
  getTacticBonus,
  getTacticCost,
  getTacticStat,
  isCrisisVolatile,
  STAT_KEYS,
  getCombatValueBreakdown,
  getAuraValue,
} from '../logic/combatEngine';
import { getCrisisAdjustedValue, isCrisisStatLocked } from '../logic/crisisEngine';
import { getCardImageName } from '../logic/imageNames';
import { cardArtUrl } from '../logic/cardArt';
import CardArt from './CardArt';
import { playSound } from '../logic/audio';
import { STAT_META } from '../logic/gameTerms';
import { formatApexYears } from '../logic/apexDisplay';
import { GameTerm } from './HelpSystem';
import './CardOverhaul.css';

export { getFactionBuffs } from '../logic/combatEngine';

export const AVATAR_ARTS = [
  { id: 1, src: './photos/avatars/avatar1.jpeg', label: 'PHANTOM' },
  { id: 2, src: './photos/avatars/avatar2.jpeg', label: 'CIPHER' },
  { id: 3, src: './photos/avatars/avatar3.jpeg', label: 'SPECTER' },
  { id: 4, src: './photos/avatars/avatar4.jpeg', label: 'WRAITH' },
  { id: 5, src: './photos/avatars/avatar5.jpeg', label: 'ORACLE' },
];

export const CAT_CONFIG = Object.fromEntries(Object.entries(STAT_META).map(([key, meta]) => [key, { name: meta.label, short: meta.short }]));

export const STAT_ICONS = {
  tech: '⎈',
  capital: '⛃',
  influence: '◉',
  intrigue: '♚',
  sabotage: '⏚',
  force: '☢',
};

export const FACTION_COLORS = Object.freeze({
  'HEGEMONY': '#b94a45',
  'TECH CARTEL': '#2d9b96',
  'FINANCE ELITE': '#b9934f',
  'NARRATIVE MATRIX': '#b85a72',
  'FANATICS': '#969f4e',
  'SHADOW POWER': '#735b9e',
  'INTELLIGENCE SYNDICATE': '#4f739d',
  'BUREAUCRACY APPARATUS': '#687b82',
  'ENERGY OLIGARCHS': '#a96d43',
  'MEGAMINDS': '#3478c9',
});

export function getFactionColor(faction, fallback = '#6f7780') {
  const primary = Array.isArray(faction) ? faction[0] : faction;
  const key = String(primary || '').trim().toUpperCase();
  return FACTION_COLORS[key] || fallback;
}

const NeuralCore = ({ color }) => (
  <svg className="neural-core-svg spin-slow" width="120" height="120" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="45" fill="none" stroke={color} strokeWidth="1" opacity="0.3" strokeDasharray="4 8"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke={color} strokeWidth="2" opacity="0.5" strokeDasharray="10 5"/>
    <polygon points="50,15 85,50 50,85 15,50" fill="none" stroke={color} strokeWidth="1" opacity="0.4"/>
    <circle cx="50" cy="50" r="10" fill={color} opacity="0.8"/>
  </svg>
);

export function getRarityClass(gti) {
  if (gti >= 95) return 'rarity-legendary';
  if (gti >= 88) return 'rarity-epic';
  if (gti >= 80) return 'rarity-rare';
  return 'rarity-common';
}

// Dynamische Fraktions-Icons
export function getFactionIcon(faction) {
  if (!faction) return '⬢';
  const f = (Array.isArray(faction) ? faction[0] : faction).toUpperCase();
  if (f.includes('HEGEMONY')) return '♕'; // Die weiße Krone
  if (f.includes('FINANCE')) return '⟠'; // Der Geldsack
  if (f.includes('TECH')) return '⌬'; // Molekularstruktur
  if (f.includes('NARRATIVE') || f.includes('MEDIA')) return '✧'; // Der Funke / Flash
  if (f.includes('ENERGY')) return '🛢'; // Ölfass
  if (f.includes('INTELLIGENCE')) return '◬'; // Das allsehende Auge
  if (f.includes('BUREAUCRACY')) return '🏛'; // Die Säulenhalle
  if (f.includes('SHADOW')) return '🕸'; // Spinnennetz
  if (f.includes('FANATICS')) return '✺'; // Fanatiker Funke/Sonne
  return '⬢'; // Cyberpunk Fallback Hexagon
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// CARD COMPONENT
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// Older mobile browsers need a numeric scale for the 360 × 504 card canvas.
function fitCardCanvas(canvas) {
  if (!canvas || CSS.supports('transform', 'scale(calc(100cqi / 360px))')) return;
  const host = canvas.parentElement;
  const fit = width => { canvas.style.transform = `scale(${width / 360}) translateZ(0)`; };
  fit(host.clientWidth);
  const observer = new ResizeObserver(([entry]) => fit(entry.contentRect.width));
  observer.observe(host);
  return () => observer.disconnect();
}

const Card = memo(function Card({
  card,
  context             = 'deck',
  revealAction        = null,
  activeEffect        = null,
  apexBuffs           = {},
  activeCrisis        = null,
  curCategory         = '',
  isPlayerTurn        = true,
  onStatClick,
  statSelectionDisabled = false,
  isInspecting        = false,
  lightGyro           = false,
  highlightSynergyStat = null,
  lockedStat          = null,
  activeFactions      = [],
  comparisonCard      = null,
  isEffectSynergyHint = false,
  isSynergyHint       = false,
  forceArtOnly        = false,  
  showLevel           = !forceArtOnly && context !== 'lexicon' && context !== 'reveal',
  customColor         = null,   
  customArt           = null,
  levelPreviewFrom    = null,
  clashSide           = null,
  disableLongPress    = false,  // NEU: Verhindert Endlos-Loops im Modal
}) {
  const wrapperRef = useRef(null);
  const cardRef    = useRef(null);

  const [failedUrl, setFailedUrl] = useState(null);
  const [hoveredStat, setHoveredStat] = useState(null);
  const [portalTooltip, setPortalTooltip] = useState(null);

  // NEU: GLOBAL LONG-PRESS MECHANIK
  const [showMobileInspect, setShowMobileInspect] = useState(false);
  const touchTimer = useRef(null);

  const handleTouchStart = (e) => {
    if (disableLongPress || isInspecting) return;

    // iOS/Webkit Safari Fix: Sensor-Erlaubnis muss absolut synchron beim Touch triggern
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }

    // Zählt nur bei echten Touch-Interaktionen
    if (e.touches && e.touches.length > 0) {
      touchTimer.current = setTimeout(() => {
        if (navigator.vibrate) navigator.vibrate(50); // Haptisches Feedback
        try { playSound('upgrade'); } catch {}
        setShowMobileInspect(true);
      }, 400); // 400ms Gedrückt halten triggert das Modal
    }
  };

  const handleTouchCancel = () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
  };

  const showTooltip = (e, content) => {
    const ui = document.getElementById('game-ui');
    const zoom = ui ? (parseFloat(getComputedStyle(ui).zoom) || 1) : 1;
    setPortalTooltip({ x: e.clientX / zoom, y: e.clientY / zoom, content });
  };

  // â”€â”€ Flip-Feature (Lexikon & Pack-Opening) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const isFlipContext = context === 'lexicon' || context === 'reveal';
  const [flipState,  setFlipState]  = useState(isFlipContext ? 0 : 1);
  const [isFlipping, setIsFlipping] = useState(false);

  const handleCardClick = (e) => {
    if (e) e.stopPropagation();
    if (!isFlipContext || isFlipping || !wrapperRef.current) return;
    if (context === 'reveal' && revealAction) {
      revealAction.onActivate();
      return;
    }
    const el = wrapperRef.current;

    if (flipState === 0) {
      setFlipState(1);
      return;
    }

    const targetState = flipState === 1 ? 2 : 0;
    if (context === 'reveal' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFlipState(targetState);
      return;
    }
    setIsFlipping(true);

    el.style.transition = 'transform 0.22s ease-in';
    el.style.transform  = 'perspective(1500px) rotateY(90deg) scale(1)';

    setTimeout(() => {
      setFlipState(targetState);
      el.style.transition = 'none';
      el.style.transform  = 'perspective(1500px) rotateY(-90deg) scale(1)';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.style.transition = 'transform 0.22s ease-out';
          el.style.transform  = 'perspective(1500px) rotateY(0deg) scale(1)';
          setTimeout(() => {
            el.style.transition = '';
            setIsFlipping(false);
          }, 220);
        });
      });
    }, 220);
  };

  // â”€â”€ Gyro-Effekt (Mobile) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (!wrapperRef.current || !cardRef.current) return;
    if ((!isInspecting && !lightGyro) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      wrapperRef.current.style.transform = `rotateX(0deg) rotateY(0deg)`;
      return;
    }

    const handleOrientation = (e) => {
      let { beta, gamma } = e;
      if (beta === null || gamma === null) return;
      beta  = Math.max(-45, Math.min(45, beta - 45));
      gamma = Math.max(-45, Math.min(45, gamma));
      const rotX = -(beta  / 3);
      const rotY =  (gamma / 3);

      const multiplier  = lightGyro ? 1.2 : 2;
      const scaleFactor = lightGyro ? 1   : 1.05;
      const glareMult   = lightGyro ? 0.5 : 1;

      wrapperRef.current.style.transform = `rotateX(${rotX * multiplier}deg) rotateY(${rotY * multiplier}deg) scale(${scaleFactor})`;
      cardRef.current.style.setProperty('--x',  `${50 + (gamma * glareMult)}%`);
      cardRef.current.style.setProperty('--y',  `${50 + (beta  * glareMult)}%`);
      cardRef.current.style.setProperty('--px', `${-rotY * multiplier}px`);
      cardRef.current.style.setProperty('--py', `${ rotX * multiplier}px`);
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [isInspecting, lightGyro]);

  if (!card) return null;

  // â”€â”€ Maus-Hover (Desktop 3D-Tilt) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const handleMouseMove = (e) => {
    if (flipState === 0 || isFlipping) return;
    if (window.matchMedia('(hover: none)').matches || isInspecting || !wrapperRef.current || !cardRef.current) return;

    const wrapper   = wrapperRef.current;
    const innerCard = cardRef.current;
    const rect  = wrapper.getBoundingClientRect();
    const x     = e.clientX - rect.left;
    const y     = e.clientY - rect.top;
    const cx    = rect.width  / 2;
    const cy    = rect.height / 2;
    const rotX  = -((y - cy) / cy) * 4;
    const rotY  =  ((x - cx) / cx) * 4;

    wrapper.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg) scale(1.01)`;
    innerCard.style.setProperty('--x',  `${(x / rect.width)  * 100}%`);
    innerCard.style.setProperty('--y',  `${(y / rect.height) * 100}%`);
    innerCard.style.setProperty('--px', `${-rotY}px`);
    innerCard.style.setProperty('--py', `${rotX}px`);
  };

  const handleMouseLeave = () => {
    if (isInspecting) return;
    if (!wrapperRef.current) return;
    wrapperRef.current.style.transform = `rotateX(0deg) rotateY(0deg) scale(1)`;
  };

  // â”€â”€ Karten-Typ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const isApex    = card.type === 'apex';
  const isLegacy  = card.type === 'legacy';
  const isAnomaly = card.type === 'anomaly';
  const isEffect  = card.type === 'effect' || card.bonus !== undefined || card.energyCost !== undefined;
  const isAvatar  = card.id   === 'avatar';

  // Level & Dynamischer GTI
  const currentLevel = card.level || 1;
  const dynamicGti   = (card.gti || 0) + (currentLevel > 1 ? currentLevel - 1 : 0);
  const previewFromLevel = Number(levelPreviewFrom);
  const hasLevelPreview = levelPreviewFrom !== null
    && levelPreviewFrom !== undefined
    && Number.isFinite(previewFromLevel)
    && previewFromLevel < currentLevel;
  const tacticPreviewDelta = hasLevelPreview
    ? getTacticBonus(card, null) - getTacticBonus({ ...card, level: previewFromLevel }, null)
    : 0;

  // ── Rarity & Farben (Immer auf den reinen Basis-GTI anwenden!) ──
  const baseGti     = card.gti || 0;
  const rarityClass = getRarityClass(baseGti);

  // customColor Ã¼berschreibt die Avatar-Standardfarbe (lila) sowie alle anderen
  // Karten-Typen wenn explizit gesetzt — alle anderen Typen bleiben unberÃ¼hrt.
  const typeFallback =
    isAvatar   ? (customColor || card.customColor || '#bc13fe')
    : isAnomaly  ? '#a84444'
    : isApex     ? 'var(--apex-pink)'
    : isLegacy   ? 'var(--legacy-sepia)'
    : rarityClass === 'rarity-legendary' ? 'var(--r-leg)'
    : rarityClass === 'rarity-epic'      ? 'var(--r-epi)'
    : rarityClass === 'rarity-rare'      ? 'var(--r-rar)'
    : 'var(--r-com)';
  const factionColor = getFactionColor(card.faction, typeFallback);
  const themeColor = isEffect ? 'var(--eff-col)' : factionColor;

  const edgeClass =
    isAvatar  ? 'edge-avatar'
    : isAnomaly ? 'edge-anomaly'
    : isApex    ? 'edge-apex'
    : isLegacy  ? 'edge-legacy'
    : rarityClass === 'rarity-legendary' ? 'edge-legendary'
    : rarityClass === 'rarity-epic'      ? 'edge-epic'
    : rarityClass === 'rarity-rare'      ? 'edge-rare'
    : 'edge-common';

  const showNewTag = card.isNew && context !== 'reveal' && context !== 'draft';
  const newClass   = showNewTag ? 'is-new-glow' : '';
  
  // Dynamische Level-Farben: 2=Blau, 3=Gelb, 4=Grün, 5+=Rot
  const gtiColor = currentLevel >= 5 ? '#ff0055' 
                 : currentLevel === 4 ? '#00ff44' 
                 : currentLevel === 3 ? 'var(--ep)' 
                 : currentLevel === 2 ? 'var(--win)' 
                 : themeColor;

  const levelBadge = showLevel && <div className={`level-badge mono lvl-${Math.min(currentLevel, 5)}`}>LVL {currentLevel}</div>;

  // ── Foto-Quelle ──────────────────────────────────────────────────────────
  const fileName = getCardImageName(card);
  const photoSrc = cardArtUrl(card, 'play', customArt);
  const isFailed = !photoSrc || failedUrl === photoSrc;

  // â”€â”€ Titel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Bauchbinde: wer ist diese Person? (Titel aus dem Sheet, bei Legacy inkl. Jahreszahl)
  const displayTitle = card.title || '';

  // â”€â”€ RÃ¼ckseiten-Inhalt â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const typeLabel  = isAnomaly ? '⚠  SYSTEM ANOMALY ⚠ '
    : isApex    ? '◈ˆ APEX UNIT ◈ˆ'
    : isLegacy  ? '✓¬ LEGACY ASSET ✓¬'
    : isEffect  ? '◈ˆ TAKTIK KARTE ◈ˆ'
    : '⬡ SYSTEM AGENT ⬡';
  const rarityLabel = (
    isApex ? 'APEX' : isLegacy ? 'LEGACY' : isAnomaly ? 'ANOMALY'
    : rarityClass.replace('rarity-', '')
  ).toUpperCase();

  const cardBack = (
    <div className={`card-back ${edgeClass} ${rarityClass}`} style={{ '--theme': themeColor }}>
      <div className="card-back-pattern"  aria-hidden="true"/>
      <div className="cb-scanlines"       aria-hidden="true"/>
      <div className="cb-corner cb-corner-tl" aria-hidden="true"/>
      <div className="cb-corner cb-corner-br" aria-hidden="true"/>

      <div className="card-back-content">
        <div className="cb-status-bar">
          <span className="cb-status-node mono">⬡ SECURED NODE</span>
          <span className="cb-status-enc  mono">ENC: 100%</span>
        </div>
        <div className="cb-classified mono">{typeLabel}</div>
        <div className="cb-name">{isApex ? formatApexYears(card.name) : card.name}</div>
        <div className="cb-faction" style={{ color: themeColor, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
          {card.faction && <span style={{ fontSize: '1.2rem', textShadow: `0 0 10px ${themeColor}` }}>{getFactionIcon(card.faction)}</span>}
          {Array.isArray(card.faction) ? card.faction.join(' & ') : (card.faction || '—')}
        </div>
        <div className="cb-divider"/>
        <div className="cb-datapad">
          <div className="cb-datapad-header">
            <span className="cb-dp-dot"  aria-hidden="true"/>
            <span className="mono">CLASSIFIED DOSSIER</span>
            <span className="cb-dp-live mono">LIVE</span>
          </div>
          <div className="cb-datapad-text">
            {isEffect ? (
              <><span className="cb-hl">EFFEKT:</span>{' '}
              +{getTacticBonus(card, null)} {CAT_CONFIG[getTacticStat(card)]?.name || "Unbekannt"} — Kosten: {getTacticCost(card)}⚡
              {card.syn && <><br/><span className="cb-muted">SIGNATUR +{card.synergyBonus || 6}: {Array.isArray(card.syn) ? card.syn.join(', ') : card.syn.toString()}</span></>}</>
            ) : (
              <>
                {(isApex || isAnomaly) && card.passiveBuff && (
                  <><span className="cb-hl-gold">{card.moment ? `${isApex ? formatApexYears(card.moment) : card.moment}:` : (isAnomaly ? 'ANOMALY-AURA:' : 'APEX-AURA:')}</span>{' '}
                  +{getAuraValue(card)} {CAT_CONFIG[card.passiveBuff.stat]?.name} für deine Hand<br/><br/></>
                )}
                {card.bio && <span className="cb-bio">„{card.bio}“</span>}
                {card.bio && card.backText && <><br/><br/></>}
                {card.backText || (!card.bio && '— Keine weiteren Informationen verfügbar —')}
              </>
            )}
          </div>
          <div className="cb-datapad-footer mono">
            <span>NODE_SYS</span><span>▸¸▸¸▸¸</span><span>AUTH: GRANTED</span>
          </div>
        </div>
        <div className="cb-footer mono">
          <span><b style={{ color: gtiColor }}>{dynamicGti}</b></span>
          <span className="cb-footer-mid">// ARCHITECTS OF CHAOS //</span>
          <span style={{ color: themeColor }}>{rarityLabel}</span>
        </div>
      </div>
    </div>
  );

  // FIX: fBuffs nur für die Fraktionen berechnen, die auch WIRKLICH >=3x im Deck sind!
  const cardFactions = Array.isArray(card.faction) ? card.faction : (card.faction ? [card.faction] : []);
  const isFactionSynergyActive = cardFactions.some(f => activeFactions.includes(f.trim().toUpperCase()));
  const isFirstFacActive = cardFactions.length > 0 && activeFactions.includes(cardFactions[0].trim().toUpperCase());
  const isSecondFacActive = cardFactions.length > 1 && activeFactions.includes(cardFactions[1].trim().toUpperCase());

  const fBuffs = {};
  const fBuffSources = {}; // NEU: Merkt sich die exakte Herkunft pro Stat
  
  if (isFactionSynergyActive) {
    cardFactions.forEach(fac => {
      if (activeFactions.includes(fac.trim().toUpperCase())) {
        const b = getFactionBuffs(fac) || {};
        Object.keys(b).forEach(k => {
          fBuffs[k] = Math.min(12, (fBuffs[k] || 0) + b[k]);
          if (!fBuffSources[k]) fBuffSources[k] = [];
          fBuffSources[k].push({ val: b[k], name: fac.trim() });
        });
      }
    });
  }

  // ── JSX ────────────────────────────────────────────────────────────────────
  return (
    <>
    <div
      className="synergy-aura-host"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchCancel}
      onTouchMove={handleTouchCancel}
      onTouchCancel={handleTouchCancel}
    >
      <div className="card-drop-shadow magic-scaler-host">
        <div ref={fitCardCanvas} className="magic-scaler-inner">
          <div
            ref={wrapperRef}
            className={`card-3d-wrapper ${!isEffect ? 'character-card-overhaul-host' : ''} ${isFlipContext ? 'is-flip-context' : ''} ${flipState === 0 ? 'flip-art-only' : ''}`}
            data-clash-side={clashSide || undefined}
            onClick={isFlipContext ? handleCardClick : undefined}
            role={context === 'reveal' ? 'button' : undefined}
            tabIndex={context === 'reveal' ? 0 : undefined}
            aria-label={context === 'reveal' ? card.name + ' · ' + (revealAction?.label ?? ['Werte anzeigen', 'Rückseite zeigen', 'Artwork zeigen'][flipState]) : undefined}
            onKeyDown={context === 'reveal' ? event => {
              if (event.target === event.currentTarget && (event.key === 'Enter' || event.code === 'Space')) {
                event.preventDefault();
                if (!event.repeat) handleCardClick(event);
              }
            } : undefined}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            style={{ cursor: isFlipContext ? 'pointer' : 'default', '--faction-color': themeColor }}
        >
          {/* RÃ¼ckseite */}
          {flipState === 2 ? (
            <>
              <div className={`card-edge ${edgeClass}`}/>
              {cardBack}
            </>
          ) : (
            <>
              <div className={`card-edge ${edgeClass}`}/>
              {/* INNERER EDGE FÜR SYNERGIE & HINTS */}
              {isFactionSynergyActive && <div className="card-edge syn-edge-active" />}
              {isSynergyHint && <div className="card-edge syn-edge-hint" />}
              
              <div
                ref={cardRef}
                className={[
                  'card-ui', rarityClass,
                  isAnomaly ? 'type-anomaly' : isApex ? 'type-apex' : isLegacy ? 'type-legacy' : '',
                  newClass,
                  currentLevel >= 5 ? 'lvl-5-shimmer' : '',
                  flipState === 0 ? 'card-art-only' : '',
                  flipState === 0 && isFailed ? 'card-art-no-photo' : '',
                  isAvatar ? 'is-avatar-card' : '',
                  !isEffect ? 'character-card-overhaul' : '',
                  isFactionSynergyActive ? 'faction-synergy-active' : '',
                  isSynergyHint ? 'faction-synergy-hint' : ''
                ].filter(Boolean).join(' ')}
              style={{ '--faction-color': themeColor }}>
                {/* Karten-Foto MUSS zwingend das first-child bleiben wg. CSS Rules! */}
                {!isFailed && (
                  <div className="card-photo-frame" style={{
                    position:'absolute', top:0, left:0, right:0, height:'65%', zIndex:1,
                    pointerEvents:'none',
                    maskImage:'linear-gradient(to bottom, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 100%)',
                    WebkitMaskImage:'linear-gradient(to bottom, rgba(0,0,0,1) 45%, rgba(0,0,0,0) 100%)',
                  }}>
                    <CardArt
                      card={card}
                      customArt={customArt}
                      detail={isInspecting || context === 'lexicon' || context === 'reveal'}
                      alt={card.name}
                      loading={['game', 'hand', 'clash', 'reveal'].includes(context) || isInspecting ? 'eager' : 'lazy'}
                      onError={() => setFailedUrl(photoSrc)}
                      style={{ width:'100%', height:'100%', objectFit:'cover', objectPosition: fileName === 'nakamoto' ? 'center 38%' : 'center 10%', filter:'saturate(0.65) contrast(1.1) brightness(0.95)' }}
                    />
                  </div>
                )}

                {/* Dynamische Animierte Scanlines für aktiven Boost nach unten verschoben */}
                {isFactionSynergyActive && <div className="syn-active-scanlines" />}

                <div className="card-foil"/>
                <div className="card-glare"/>
                <div className="card-scanlines"/>
                {isApex && (
                  <svg className="apex-prism-frame" viewBox="0 0 360 504" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 91L75 2H104L2 119M358 24L291 88L358 57" fill="none" stroke="#55f2ed" strokeWidth="2" />
                    <path d="M3 319L27 292M332 504L358 475M358 82L316 123" fill="none" stroke="#ed6ddc" strokeWidth="3" />
                    <path d="M8 135V284L17 296M351 131V305L343 315M18 484L35 497H319L344 476" fill="none" stroke="#80eeed" strokeOpacity=".7" />
                  </svg>
                )}

                {isApex && flipState === 0 && (
                  <div className="apex-fullart-wordmark" aria-label="APEX">
                    <span>APEX</span>
                  </div>
                )}

                

                {/* Dunkler Hintergrund-Verlauf für die linke Kante (für perfekte Lesbarkeit) */}
                {card.faction && !forceArtOnly && (
                  <div style={{
                    position: 'absolute', left: 0, top: '20%', bottom: '15%', width: '35px',
                    background: 'linear-gradient(to right, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)',
                    zIndex: 14, pointerEvents: 'none'
                  }} />
                )}

                {/* Wuchtiges, klares Faction-Badge am linken Rand */}
                {card.faction && (
                  <div className={`faction-icon-badge ${isFirstFacActive ? 'syn-badge-active' : ''}`}>
                    {getFactionIcon(card.faction)}
                  </div>
                )}

                {/* FIX: Tab nur rendern, wenn faction existiert, um .replace() Crash zu verhindern */}
                {card.faction && (
                  <div className={`vertical-faction-tab ${isFactionSynergyActive ? 'is-synergy-active' : ''} ${Array.isArray(card.faction) && card.faction.length > 1 ? 'has-two-factions' : ''}`}>
                    {isSynergyHint && (
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ffd700', boxShadow: '0 0 8px #ffd700', marginBottom: '8px', animation: 'pulse 1s infinite' }} />
                    )}
                    {/* Fix: Prüft, ob es wirklich zwei Fraktionen sind, statt nur auf Array zu testen */}
                    {Array.isArray(card.faction) && card.faction.length > 1 ? (
                      <>
                        <span style={{ color: isFirstFacActive ? '#ffd700' : themeColor }}>{(card.faction[0] || "").toString().replace(/\s+/g, ' • ')}</span>
                        <div className={`faction-icon-inline ${isSecondFacActive ? 'is-active' : ''}`}>
                          {getFactionIcon(card.faction[1])}
                        </div>
                        <span style={{ color: isSecondFacActive ? '#ffd700' : themeColor }}>{(card.faction[1] || "").toString().replace(/\s+/g, ' • ')}</span>
                      </>
                    ) : (
                      /* Single Faction Display: Nimmt entweder den ersten Wert aus dem Array oder den String */
                      <span style={{ color: isFirstFacActive ? '#ffd700' : themeColor }}>
                        {(Array.isArray(card.faction) ? card.faction[0] : (card.faction || "")).toString().replace(/\s+/g, ' • ')}
                      </span>
                    )}
                  </div>
                )}

                {levelBadge}

                <div className="card-tags-container parallax-layer">
                  {showNewTag           && <div className="new-tag">Neu</div>}
                  {card.isLevelUp       && <div className="levelup-tag">LEVEL UP!</div>}
                  {card.isMaxLevelRefund && <div className="refund-tag">MAX LVL (+{card.gti >= 90 ? 100 : 50} CR)</div>}
                </div>

                {/* Alles folgende wird im art-only Modus NICHT gerendert */}
                {!forceArtOnly && (<>

                  {/* GTI / Energie-Kosten */}
                  {!isEffect ? (
                    <div className="gti-core rating-corner parallax-layer" aria-label={`Rating ${dynamicGti}`}>
                      <div className="gti-value mono">{dynamicGti}</div>
                    </div>
                  ) : (
                    <div className="gti-core parallax-layer" style={{ '--gti-color': 'var(--ep)' }}>
                      <div className="gti-label" style={{ letterSpacing:'1px' }}>KOSTEN</div>
                      <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:'4px' }}>
                        <div style={{ fontSize:'1.1rem', filter:'drop-shadow(0 0 5px var(--ep))', transform:'translateY(-1px)' }}>⚡</div>
                        <div className="gti-value mono" style={{ color:'var(--ep)' }}>{getTacticCost(card)}</div>
                      </div>
                    </div>
                  )}

                  <div className="type-badge parallax-layer">
                    {isAvatar ? '⬡ GHOST AGENT' : isAnomaly ? 'SYSTEM ANOMALY' : isApex ? 'APEX UNIT' : isLegacy ? 'LEGACY ASSET' : isEffect ? 'TAKTIK KARTE' : 'SYSTEM AGENT'}
                  </div>

                  <div className="card-header parallax-layer">
                    {isFailed && <div className="card-avatar frame-break-avatar" />}
                    <div className="card-info" style={{ textAlign:'left' }}>
                      <div className="card-name"  style={!isFailed ? { textShadow:'0 2px 10px rgba(0,0,0,1), 0 0 15px rgba(0,0,0,0.8)' } : {}}>{isApex ? formatApexYears(card.name) : card.name}</div>
                      <div className="card-title" style={!isFailed ? { textShadow:'0 2px 8px rgba(0,0,0,1)' } : {}}>{isApex ? formatApexYears(displayTitle) : displayTitle}</div>
                      {isAnomaly && card.passiveBuff && CAT_CONFIG[card.passiveBuff.stat] && (
                        <div className={`card-aura-chip ${isAnomaly ? 'is-anomaly' : ''}`} title="Solange diese Karte auf deiner Hand liegt, bekommen alle deine Handkarten diesen Bonus.">
                          <span className="card-aura-chip__kind">{card.moment || (isAnomaly ? 'Anomaly-Aura' : 'Apex-Aura')}</span>
                          <span className="card-aura-chip__value">+{getAuraValue(card)} {CAT_CONFIG[card.passiveBuff.stat].name}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {isApex && card.passiveBuff && CAT_CONFIG[card.passiveBuff.stat] && (
                    <div className="apex-moment-panel" title="Solange diese Karte auf deiner Hand liegt, bekommen alle deine Handkarten diesen Bonus.">
                      <div className="apex-moment-panel__name">{card.moment ? formatApexYears(card.moment) : 'Apex-Aura'}</div>
                      <div className="apex-moment-panel__bonus">+{getAuraValue(card)} {CAT_CONFIG[card.passiveBuff.stat].name}</div>
                    </div>
                  )}

                  <div className="c-center-visual parallax-layer">
                    {isFailed && <div className="radar-wrapper"><NeuralCore color={themeColor}/></div>}
                    <div className="c-text-wrap">
                      {isAvatar && card.bio ? (
                        <div className="c-bio" style={{ color:'rgba(255,255,255,0.75)', fontStyle:'italic', textShadow:'0 1px 8px rgba(0,0,0,1)' }}>
                          "{card.bio}"
                        </div>
                      ) : (isApex || isAnomaly) && card.passiveBuff ? (
                        <div className="apex-passive-info">
                          <b style={{ color: isAnomaly ? '#ff4444' : 'var(--ep)' }}>
                             +{card.passiveBuff.val} {CAT_CONFIG[card.passiveBuff.stat]?.name}
                          </b>
                          <small>{isAnomaly ? 'PASSIV-KOMPETENZ' : 'PASSIV-KOMPETENZ'}</small>
                        </div>
                      ) : isEffect ? (
                        <div className="apex-passive-info" style={{ gap:'10px' }}>
                          <b style={{ color:'var(--eff-col)', fontSize:'1.3rem' }}>
                             +{getTacticBonus(card, null)} {CAT_CONFIG[getTacticStat(card)]?.name}
                             {tacticPreviewDelta > 0 && <span className="card-tactic-upgrade-delta">+{tacticPreviewDelta}</span>}
                          </b>
                          {card.syn && (
                            <small style={{ color:'#aaa', borderTop:'1px solid rgba(255,255,255,0.1)', paddingTop:'5px', width:'100%' }}>
                               SIGNATUR +{card.synergyBonus || 6}: {Array.isArray(card.syn) ? card.syn.join(', ') : card.syn}
                            </small>
                          )}
                        </div>
                      ) : (
                        <div className="c-bio">"{card.bio}"</div>
                      )}
                    </div>
                  </div>

                  {/* Stats (nur fÃ¼r Nicht-Effekt-Karten) */}
                  {!isEffect && (
                    <div className="card-stats parallax-layer" style={{ zIndex: 40 }}>
                      {STAT_KEYS.map(k => {
                        // Eine Rechnung für alles: dieselbe wie im Kampf (combatEngine).
                        const breakdown = getCombatValueBreakdown({ card, category: k, effect: activeEffect, activeFactions, passiveBuffs: apexBuffs });
                        const val = context === 'game'
                          ? getCrisisAdjustedValue({ value: breakdown.total, category: k, card, effect: activeEffect, activeCrisis, isAttacker: isPlayerTurn })
                          : breakdown.total;
                        const previewBaseValue = hasLevelPreview
                          ? getCombatValueBreakdown({
                            card: { ...card, level: previewFromLevel },
                            category: k,
                            effect: activeEffect,
                            activeFactions,
                            passiveBuffs: apexBuffs,
                          }).total
                          : null;
                        const previewDelta = hasLevelPreview ? val - previewBaseValue : null;
                        const comparisonValue = comparisonCard
                          ? getCombatValueBreakdown({ card: comparisonCard, category: k, effect: activeEffect, activeFactions, passiveBuffs: apexBuffs }).total
                          : null;
                        const comparisonDelta = comparisonValue == null ? 0 : val - comparisonValue;
                        const comparisonDirection = Math.sign(comparisonDelta);
                        const comparisonColor = comparisonDirection > 0 ? 'var(--win)' : comparisonDirection < 0 ? 'var(--lose)' : null;
                        const isBoosted = breakdown.bonus > 0;
                        const isCrisisAffected = isCrisisVolatile(activeCrisis, k);

                        const isSelected    = curCategory === k;
                        const crisisLock = context === 'game' && isPlayerTurn && isCrisisStatLocked(activeCrisis, k);
                        const isLocked = lockedStat === k || crisisLock;
                        const canSelect = onStatClick && !statSelectionDisabled && !isLocked;
                        const selectedClass = isSelected ? (isPlayerTurn ? 'selected-player' : 'selected-ai') : '';
                        const statStyle     = { color: comparisonColor || (isCrisisAffected ? 'var(--lose)' : (isBoosted ? 'var(--stat-boost, #f2c94c)' : '#fff')) };

                        const barScale = comparisonValue == null ? 100 : Math.max(100, val, comparisonValue);
                        const fillPct  = Math.min(100, Math.max(0, (val / barScale) * 100));
                        const comparisonFillPct = comparisonValue == null
                          ? null
                          : Math.min(100, Math.max(0, (comparisonValue / barScale) * 100));
                        const barColor = isCrisisAffected ? 'var(--lose)' : themeColor;
                        
                        const isLeftColumn = STAT_KEYS.indexOf(k) % 2 === 0;
                        const isSynergyActive = highlightSynergyStat === k;
                        
                        // Alle Kampfboni sind flach und dadurch exakt vorhersagbar.
                        const boostSources = breakdown.parts.map(part => `${part.value > 0 ? '+' : ''}${part.value} ${part.label}`);
                        const breakdownTooltip = breakdown.parts.length ? (
                          <div className="stat-breakdown-tooltip">
                            <div className="stat-breakdown-tooltip__title">{CAT_CONFIG[k].name}</div>
                            <div className="stat-breakdown-tooltip__row"><span>Basis</span><b>{breakdown.base}</b></div>
                            {breakdown.parts.map(part => (
                              <div key={part.kind + part.label} className={`stat-breakdown-tooltip__row is-${part.kind}`}>
                                <span>{part.label}</span><b>{part.value > 0 ? '+' : ''}{part.value}</b>
                              </div>
                            ))}
                            <div className="stat-breakdown-tooltip__row is-total"><span>Gesamt</span><b>{val}</b></div>
                          </div>
                        ) : null;

                        return (
                          <div
                            key={k}
                            className={`card-stat ${selectedClass} ${isLocked ? 'is-locked' : ''}${comparisonDirection > 0 ? ' is-comparison-better' : comparisonDirection < 0 ? ' is-comparison-worse' : ''}`}
                            data-clash-category={clashSide && isSelected ? k : undefined}
                            aria-pressed={isSelected}
                            role={onStatClick ? 'button' : undefined}
                            aria-disabled={onStatClick ? !canSelect : undefined}
                            tabIndex={canSelect ? 0 : undefined}
                            onKeyDown={canSelect ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStatClick(k); }
                            } : undefined}
                            onClick={canSelect ? () => onStatClick(k) : undefined}
                            onMouseEnter={(e) => {
                              setHoveredStat(`${k}_locked`);
                              if (isLocked) {
                                showTooltip(e, (
                                  <div style={{ background:'rgba(10,10,15,0.98)', backdropFilter:'blur(10px)', WebkitBackdropFilter:'blur(10px)', border:'1px solid var(--lose)', padding:'6px 12px', borderRadius:'4px', boxShadow:'0 0 20px rgba(255,0,50,0.6)' }}>
                                    <div className="mono" style={{ fontSize:'0.75rem', color:'var(--lose)', letterSpacing:'1px', fontWeight:'bold' }}>{crisisLock ? 'STAT DURCH KRISE GESPERRT' : 'STAT GESPERRT (COOLDOWN)'}</div>
                                  </div>
                                ));
                              }
                            }}
                            onMouseMove={(e) => { if (isLocked && portalTooltip) showTooltip(e, portalTooltip.content); }}
                            onMouseLeave={() => { setHoveredStat(null); setPortalTooltip(null); }}
                            style={{
                              cursor:     isLocked ? 'not-allowed' : (onStatClick ? 'pointer' : 'default'),
                              background: isLocked ? 'rgba(255,0,50,0.25)' : (isSelected ? 'rgba(255,255,255,0.05)' : ''),
                              border:     isLocked ? '2px solid var(--lose)' : (isSelected ? '' : '1px solid transparent'),
                              boxShadow:  isLocked ? 'inset 0 0 10px rgba(255,0,50,0.4)' : 'none',
                              position:   'relative',
                              zIndex:     (hoveredStat === k || hoveredStat === `${k}_locked`) ? 100 : 1,
                            }}
                          >
                            {isSynergyActive && (
                              <div style={{
                                position: 'absolute',
                                top: '10%', bottom: '10%', width: '3px',
                                background: 'var(--ep)',
                                boxShadow: '0 0 8px var(--ep)',
                                borderRadius: '2px',
                                left: isLeftColumn ? '-3px' : 'auto',
                                right: !isLeftColumn ? '-3px' : 'auto',
                                zIndex: 10,
                                pointerEvents: 'none'
                              }} />
                            )}
                            <div className="stat-header" style={{ opacity: isLocked ? 0.3 : 1 }}>
                              <GameTerm
                                term={`stat.${k}`}
                                pinOnClick={!onStatClick}
                                hoverDelay={420}
                                className="card-stat-term"
                                context={{ line: `${val} aktuell${boostSources.length ? ` · ${boostSources.join(' · ')}` : ''}` }}
                              >
                                <span className="card-stat-category">
                                  <span className="card-stat-icon" aria-hidden="true">{STAT_ICONS[k]}</span>
                                  <span>{CAT_CONFIG[k].name}</span>
                                </span>
                              </GameTerm>
                              <div style={{ display:'flex', alignItems:'baseline', justifyContent:'flex-end', gap:'3px', flexShrink:0, minWidth:'44px' }}>
                                <b className={`mono ${val >= 100 ? 'stat-val-max' : ''} ${isBoosted ? 'is-boosted' : ''}`}
                                   data-clash-value={clashSide && isSelected ? '' : undefined}
                                   style={{ ...statStyle, minWidth:'1.8ch', textAlign:'right', display:'inline-block', cursor: breakdownTooltip ? 'help' : undefined }}
                                   aria-label={breakdownTooltip ? `${val}: ${['Basis ' + breakdown.base, ...boostSources].join(', ')}` : undefined}
                                   onMouseEnter={breakdownTooltip ? (e) => showTooltip(e, breakdownTooltip) : undefined}
                                   onMouseMove={breakdownTooltip ? (e) => showTooltip(e, breakdownTooltip) : undefined}
                                   onMouseLeave={breakdownTooltip ? () => setPortalTooltip(null) : undefined}>
                                  {val}
                                </b>
                                {hasLevelPreview && previewDelta > 0 && (
                                  <span className="card-stat-upgrade-delta" aria-label={`${previewDelta} zusätzlich durch Level ${currentLevel}`}>
                                    +{previewDelta}
                                  </span>
                                )}
                                {hasLevelPreview && previewDelta === 0 && previewBaseValue >= 130 && (
                                  <span className="card-stat-upgrade-delta is-max" aria-label="Wert ist bereits am Maximum">MAX</span>
                                )}
                                {comparisonDirection !== 0 && (
                                  <span
                                    className="card-stat-comparison-delta mono"
                                    aria-label={`${Math.abs(comparisonDelta)} ${comparisonDirection > 0 ? 'höher' : 'niedriger'} als die Vergleichskarte`}
                                    style={{ color: comparisonColor, fontSize: '0.62em', fontWeight: 800, lineHeight: 1, whiteSpace: 'nowrap' }}
                                  >
                                    {comparisonDelta > 0 ? '+' : '−'}{Math.abs(comparisonDelta)}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="stat-bar-bg" style={{ opacity: isLocked ? 0.3 : 1, position: 'relative' }}>
                              <div className="stat-bar-fill"
                                style={{ width:`${fillPct}%`, background:comparisonColor || barColor, boxShadow:val >= 70 ? `0 0 5px ${comparisonColor || barColor}` : 'none' }}
                              />
                              {comparisonDirection !== 0 && (
                                <span
                                  className="stat-bar-comparison-marker"
                                  aria-hidden="true"
                                  style={{ left: `${comparisonFillPct}%` }}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="card-micro-data mono parallax-layer">LOC: SYS_NODE // AUTH: GRANTED</div>

                </>)}
              </div>
            </>
          )}
            </div>
          </div>
        </div>

        {/* Hover Tooltips (Desktop) */}
        {portalTooltip && typeof document !== 'undefined' && createPortal(
          <div style={{
            position: 'fixed',
            left: portalTooltip.x > (window.innerWidth / 2) ? portalTooltip.x - 220 : portalTooltip.x + 20,
            top: portalTooltip.y + 15,
            zIndex: 999999,
            pointerEvents: 'none'
          }}>
            {portalTooltip.content}
          </div>,
          document.getElementById('game-ui') || document.body
        )}

        {/* NEU: Fullscreen Long-Press Inspect Modal (Mobile) */}
        {showMobileInspect && typeof document !== 'undefined' && createPortal(
          <div
            className="glass-overlay active cinematic"
            style={{
              position: 'fixed', inset: 0, zIndex: 999999,
              background: 'rgba(5, 5, 10, 0.96)', backdropFilter: 'blur(15px)', WebkitBackdropFilter: 'blur(15px)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              pointerEvents: 'auto', touchAction: 'none', perspective: '1500px'
            }}
            onPointerDown={(e) => { e.stopPropagation(); setShowMobileInspect(false); try{ playSound('click'); }catch {} }}
          >
            <div style={{ position: 'absolute', top: '20px', right: '20px', color: '#fff', fontSize: '0.8rem', letterSpacing: '2px', padding: '10px', fontWeight: 'bold', background: 'rgba(255,255,255,0.1)', borderRadius: '4px' }}>✕ SCHLIESSEN</div>

            {/* context="inventory" sorgt dafür, dass die komplette Karte inkl. Stats gezeigt wird */}
            <div style={{ width: 'clamp(260px, 85vw, 420px)', aspectRatio: '5/7', pointerEvents: 'none', filter: `drop-shadow(0 0 40px ${themeColor}66)`, transformStyle: 'preserve-3d' }}>
               <Card card={card} context="inventory" showLevel={showLevel} isInspecting={true} disableLongPress={true} customColor={customColor} customArt={customArt} />
            </div>
          </div>,
          document.getElementById('root') || document.body
        )}

      </div>
    </>
    );
  });

// REPLACE
// --- LEVEL UP STYLES & SHIMMER EFFECT ---
const styleTag = document.createElement('style');
styleTag.innerHTML = `
  .level-badge.lvl-4 { background: #00ff44 !important; color: #000 !important; box-shadow: 0 0 15px rgba(0,255,70,0.5); }
  .level-badge.lvl-5 { background: #ff0055 !important; color: #fff !important; box-shadow: 0 0 20px rgba(255,0,85,0.7); }
  
  .lvl-5-shimmer::after {
    content: "";
    position: absolute;
    inset: -50%;
    /* Weicherer Verlauf durch breitere Abstände und reduzierten Weiß-Wert */
    background: linear-gradient(100deg, transparent 70%, rgba(143, 76, 76, 0.93) 80%, transparent 80%);
    filter: blur(60px); /* Nimmt die restliche Härte aus den Kanten */
    animation: lvl5shimmer 6s infinite; /* Deine angepasste Zeit */
    z-index: 35;
    pointer-events: none;
  }

  @keyframes lvl5shimmer {
    0% { transform: translateX(-100%) translateY(-100%); }
    100% { transform: translateX(100%) translateY(100%); }
  }

  /* --- NEUES SYNERGY & HINT SYSTEM --- */
  /* FIX: Dezenterer Glow (weniger flashig) für das gesamte Synergy/Hint System */
  .syn-edge-active {
    background: #ffd700 !important;
    z-index: 0;
    box-shadow: 0 0 12px rgba(255, 215, 0, 0.3);
    animation: synBorderPulse 2s infinite;
  }

  .syn-edge-hint {
    background: repeating-linear-gradient(45deg, #ffd700, #ffd700 5px, transparent 5px, transparent 15px) !important;
    z-index: 0;
    opacity: 0.4;
    animation: synHintSlide 20s linear infinite;
  }

  .card-ui.faction-synergy-active {
    box-shadow: inset 0 0 35px rgba(255, 215, 0, 0.08) !important;
  }

  .card-ui.faction-synergy-hint {
    box-shadow: inset 0 0 20px rgba(255, 215, 0, 0.02) !important;
  }

  .syn-active-scanlines {
    position: absolute;
    inset: 0;
    /* FIX: Scanlines sind jetzt viel dezenter, sparsamer und weniger dominant */
    background: repeating-linear-gradient(0deg, transparent, transparent 4px, rgba(255, 215, 0, 0.01) 4px, rgba(255, 215, 0, 0.01) 6px);
    pointer-events: none;
    z-index: 4;
    animation: synScanMove 10s linear infinite;
  }

  @keyframes synBorderPulse {
    0%, 100% { filter: brightness(1); }
    50% { filter: brightness(1.4); }
  }

  @keyframes synHintSlide {
    0% { background-position: 0 0; }
    100% { background-position: 200px 200px; }
  }

  @keyframes synScanMove {
    0% { transform: translateY(0); }
    100% { transform: translateY(20px); }
  }
`;
document.head.appendChild(styleTag);

export default Card;
