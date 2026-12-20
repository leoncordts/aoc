import React, { useState, useEffect, useRef } from 'react';
import Card, { AVATAR_ARTS } from './Card';
import { playSound } from '../logic/audio';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { STAT_META } from '../logic/gameTerms';
import { getFactionBuffs } from '../logic/combatEngine';
import CardView from '../ui/CardView';
import { Button, ChoiceGroup, PageHeader, RichGameText, Screen, StepIndicator, TextField } from '../ui';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import './AvatarLabEditorial.css';

// ── Config ─────────────────────────────────────────────────────────────────
const FOCUS_OPTIONS = Object.entries(STAT_META).map(([value, meta]) => ({
  value,
  label: meta.label,
  meta: '+5 Startwert',
}));
const ARCHETYPES = {
  hacker:    { name:'HACKER',    icon:'⎔', desc:'Cyber-Spezialist für Systeme und Störmanöver.', buffs:{tech:40,sabotage:20} },
  banker:    { name:'BANKER',    icon:'🔗', desc:'Kapitalstratege mit diskreten Netzwerken.', buffs:{capital:40,intrigue:20} },
  demagogue: { name:'DEMAGOGE', icon:'👁', desc:'Meister von Öffentlichkeit und Destabilisierung.', buffs:{influence:40,sabotage:20} },
  warlord:   { name:'WARLORD',   icon:'✇', desc:'Militärstratege mit öffentlicher Gefolgschaft.', buffs:{force:40,influence:20} },
};
const BASE      = { tech:40, capital:40, influence:40, intrigue:40, sabotage:40, force:40 };
const STAT_KEYS = Object.keys(BASE);
const STAT_LABELS = {
  ...Object.fromEntries(Object.entries(STAT_META).map(([key, meta]) => [key, `${meta.icon} ${meta.label}`])),
};

const calcGTI = s => Math.round(STAT_KEYS.reduce((a,k) => a+(s[k]||0), 0) / STAT_KEYS.length) + ((s.level||1)-1)*5;
const spCost  = v => v < 70 ? 1 : v < 85 ? 2 : 3;

// ── Upgrade Toast ─────────────────────────────────────────────────────────
function UpgradeToast({ toast }) {
  if (!toast) return null;
  return (
    <div style={{
      position:'fixed', bottom:'30px', right:'30px', zIndex:9999,
      padding:'10px 18px', background:'rgba(188,19,254,0.15)',
      border:'1px solid #bc13fe', borderLeft:'3px solid #bc13fe',
      backdropFilter:'blur(8px)', animation:'tooltipIn 0.2s ease-out',
      pointerEvents:'none',
    }}>
      <div className="mono" style={{color:'#bc13fe', fontSize:'0.75rem', fontWeight:700, letterSpacing:'2px'}}>
        +2 {STAT_LABELS[toast.stat]}
      </div>
      <div className="mono" style={{color:'rgba(255,255,255,0.4)', fontSize:'0.75rem', marginTop:'2px'}}>
        {toast.sp} SP verbleibend
      </div>
    </div>
  );
}

// ── Compact stat cost reference ────────────────────────────────────────────
function StatCostRef({ working }) {
  return (
    <div style={{
      padding:'10px 12px', background:'rgba(0,0,0,0.5)',
      border:'1px solid rgba(188,19,254,0.1)', borderLeft:'3px solid rgba(188,19,254,0.3)',
    }}>
      <div className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.2)', letterSpacing:'2px', marginBottom:'6px'}}>▸ UPGRADE-KOSTEN</div>
      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'3px 8px'}}>
        {STAT_KEYS.map(k => {
          const val   = working.stats?.[k] ?? working[k] ?? 0;
          const cost  = spCost(val);
          const can   = (working.sp||0) >= cost;
          return (
            <div key={k} style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
              <div style={{fontSize:'0.75rem', color: can ? 'rgba(255,255,255,0.4)' : '#2a3a4a', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', maxWidth:'90px'}}>
                {STAT_LABELS[k].split(' ')[1] || STAT_LABELS[k]}
              </div>
              <div className="mono" style={{fontSize:'0.75rem', color: can ? '#bc13fe' : '#3a4a5a', flexShrink:0}}>
                {val} → {cost}SP
              </div>
            </div>
          );
        })}
      </div>
      <div className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.15)', marginTop:'6px', letterSpacing:'1px'}}>
        &lt;70=1SP · 70–84=2SP · 85+=3SP
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────
export default function AvatarLab({ avatarCard, updateAvatar, onBack, onGoToMission, allFactions=[], credits, username, onOpenShop, avatars = [], onUpdateAvatars, onCreated, onDirtyChange, startInCreate = false }) {
  // views: 'selection' | 'lab' | 'create'
  const [view, setView] = useState(() => startInCreate ? (avatars.some(slot => !slot) ? 'create' : 'selection') : avatarCard ? 'lab' : 'selection');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(() => startInCreate ? avatars.findIndex(slot => !slot) : null);
  const [createStep, setCreateStep] = useState(1);

  /* MOBILE OPTIMIZATION START */
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(
      window.matchMedia('(max-width: 768px)').matches ||
      window.matchMedia('(pointer: coarse)').matches
    );
    check();
    const mq = window.matchMedia('(max-width: 768px)');
    if (mq.addEventListener) mq.addEventListener('change', check);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', check); };
  }, []);
  /* MOBILE OPTIMIZATION END */

  // Session tracking
  const committedRef = useRef(null);
  const [working,    setWorking]    = useState(null);
  const [toast,      setToast]      = useState(null);
  const [editingBio, setEditingBio] = useState(false);
  const [bioText,    setBioText]    = useState('');
  const [showExitGuard, setShowExitGuard] = useState(false);
  const closeExitGuard = React.useCallback(() => setShowExitGuard(false), []);
  const exitDialogRef = useFocusTrap(showExitGuard, closeExitGuard);

  // Creation form
  const [name,      setName]      = useState('');
  const [faction,   setFaction]   = useState(allFactions[0] || 'SHADOW POWER');
  const [archetype, setArchetype] = useState('hacker');
  const [selectedArt, setSelectedArt] = useState(AVATAR_ARTS[0].src);
  const [selectedFocus, setSelectedFocus] = useState('intrigue');
  const selectedColor = '#d9493f';
  const [error,     setError]     = useState('');

  // Initialize working state when avatarCard loads
  useEffect(() => {
    if (avatarCard && !working) {
      const migratedStats = avatarCard.stats || {
        tech: avatarCard.tech || 40,
        capital: avatarCard.capital ?? avatarCard.finance ?? 40,
        influence: avatarCard.influence ?? Math.round(0.65 * (avatarCard.manipulation || 40) + 0.35 * (avatarCard.legitimacy || 40)),
        intrigue: avatarCard.intrigue ?? Math.round(0.65 * (avatarCard.kingmaking || 40) + 0.2 * (avatarCard.manipulation || 40) + 0.15 * (avatarCard.system || 40)),
        sabotage: avatarCard.sabotage ?? Math.round(0.65 * (avatarCard.erosion || 40) + 0.35 * (avatarCard.system || 40)),
        force: avatarCard.force ?? avatarCard.arsenal ?? 40,
      };
      const migrated = { ...avatarCard, stats: migratedStats, balanceVersion: 3 };
      committedRef.current = migrated;
      setWorking(migrated);
    }
  }, [avatarCard]); // eslint-disable-line

  const hasPending = !!(working && committedRef.current &&
    (STAT_KEYS.some(k => working.stats?.[k] !== committedRef.current.stats?.[k]) || working.sp !== committedRef.current.sp || working.customColor !== committedRef.current.customColor || working.customArt !== committedRef.current.customArt || working.bio !== committedRef.current.bio));

  useEffect(() => {
    onDirtyChange?.(hasPending);
    return () => onDirtyChange?.(false);
  }, [hasPending, onDirtyChange]);

  // ── Upgrade stat (called both by card click and the side list) ────────────
  const handleUpgrade = (stat) => {
    if (!working) return;
    if (!STAT_KEYS.includes(stat)) return; 

    // FIX: Stat Cap auf 100
    if ((working.stats?.[stat] || 0) >= 100) {
      alert(`MAXIMALER WERT FÜR ${STAT_LABELS[stat].toUpperCase()} ERREICHT (100).`);
      return;
    }

    const cost = spCost(working.stats?.[stat] || 0);
    if ((working.sp || 0) < cost) return;
    
    // Sicherstellen, dass wir nicht über 100 gehen (bei +2 Schritten)
    const nextVal = Math.min(100, (working.stats?.[stat] || 0) + 2);
    const u = { ...working, stats: { ...working.stats, [stat]: nextVal }, sp:(working.sp || 0) - cost };
    
    u.gti = calcGTI(u.stats);
    setWorking(u);

    // Show toast
    setToast({ stat, sp: u.sp });
    if (toast?.timer) clearTimeout(toast.timer);
    const timer = setTimeout(() => setToast(null), 1400);
    setToast({ stat, sp: u.sp, timer });

    try { playSound('win'); } catch {}
  };

  // ── Smart Reset ────────────────────────────────────────────────────────────
  const handleReset = () => {
    if (!committedRef.current || !hasPending) return;
    setWorking({ ...committedRef.current });
    try { playSound('click'); } catch {}
  };

  // ── Save to cloud ──────────────────────────────────────────────────────────
  const handleSave = () => {
    if (!working) return;
    
    // 1. Globalen aktiven Agenten updaten
    updateAvatar(working);
    
    // 2. Den Slot in der Liste finden und updaten
    const newAvatars = avatars.map(a => (a && a.name === working.name) ? working : a);
    onUpdateAvatars(newAvatars);

    committedRef.current = { ...working };
    try { playSound('win'); } catch {}
  };

  const requestBack = React.useCallback(() => {
    if (hasPending) setShowExitGuard(true);
    else onBack();
  }, [hasPending, onBack]);

  useEffect(() => {
    const handleBackRequest = () => requestBack();
    window.addEventListener('aoc:avatar-back', handleBackRequest);
    return () => window.removeEventListener('aoc:avatar-back', handleBackRequest);
  }, [requestBack]);

  const exitGuard = showExitGuard ? (
    <div className="settings-overlay active" style={{ zIndex: 2000000 }} onClick={() => setShowExitGuard(false)}>
      <div ref={exitDialogRef} role="dialog" aria-modal="true" aria-label="Ungespeicherte Änderungen" tabIndex={-1} className="settings-box avatar-exit-guard" onClick={event => event.stopPropagation()}>
        <div className="settings-header"><span>UNGESPEICHERTE ÄNDERUNGEN</span></div>
        <p>Änderungen am Agenten sichern?</p>
        <div className="avatar-exit-actions">
          <button onClick={() => { handleSave(); onDirtyChange?.(false); setShowExitGuard(false); onBack(); }}>SPEICHERN</button>
          <button onClick={() => { onDirtyChange?.(false); setShowExitGuard(false); onBack(); }}>VERWERFEN</button>
          <button onClick={() => setShowExitGuard(false)}>ABBRECHEN</button>
        </div>
      </div>
    </div>
  ) : null;

  // ── Bio ────────────────────────────────────────────────────────────────────
  const saveBio = () => {
    if (!working) return;
    const u = { ...working, bio: bioText.slice(0, 150) };
    setWorking(u);
    setEditingBio(false);
  };

  // ── Create avatar ──────────────────────────────────────────────────────────
  const handleCreate = () => {
    const n = name.trim();
    if (!n) { setError('AGENT-BEZEICHNUNG ERFORDERLICH.'); return; }
    const arch  = ARCHETYPES[archetype];
    const stats = { ...BASE };
    Object.entries(arch.buffs).forEach(([k,v]) => { stats[k] += v; });
    
    stats[selectedFocus] += 5;

    const newAvatar = {
      id:'avatar', name:n.toUpperCase(), title:`${arch.name} // ${faction}`,
      faction, type:'std', gti:calcGTI(stats), level:1, sp:3,
      archetype, bio:'', backText:arch.desc, stats, balanceVersion:3,
      customColor: selectedColor, customArt: selectedArt
    };
    // Global aktiv setzen
    updateAvatar(newAvatar);
    
    // In der Slot-Liste speichern
    const newAvatars = [...avatars];
    newAvatars[selectedSlotIndex] = newAvatar;
    onUpdateAvatars(newAvatars);

    committedRef.current = { ...newAvatar };
    setWorking({ ...newAvatar });
    if (onCreated) onCreated(newAvatar);
    else setView('lab');
  };

  const handleActivate = (agent, index) => {
    playSound('win');
    updateAvatar(agent); // Setzt diesen Agenten als global aktiv (Supabase)
    setView('lab');
  };

  const handleDeleteSlot = (index) => {
    if (!window.confirm('Diesen Agenten unwiderruflich aus der Datenbank löschen?')) return;
    playSound('error');
    const newAvatars = [...avatars];
    const deletedAgent = newAvatars[index];
    newAvatars[index] = null;
    onUpdateAvatars(newAvatars);
    
    // Falls der gelöschte Agent der gerade aktive war, globalen State nullen
    if (avatarCard && avatarCard.name === deletedAgent?.name) {
      updateAvatar(null);
    }
  };

  const renderSelection = () => (
    <div className="screen active command-center-layout" style={{display:'block', padding:'60px 40px'}}>
      {/* GLOBAL HUD */}
      <div className="legacy-global-hud" style={{ position: 'absolute', top: '15px', right: '35px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', zIndex: 1000 }}>
        <div style={{ display: 'flex', filter: 'drop-shadow(0 0 10px rgba(0,0,0,0.5))' }}>
          <div className="hud-status-module funds" onClick={() => { playSound('click'); onOpenShop && onOpenShop(); }} style={{ cursor: 'pointer' }}>
            <span className="hud-label">CREDITS</span>
            <span className="hud-value">{credits ?? 0}</span>
          </div>
          <div className="hud-status-module agent" onClick={requestBack} style={{ borderColor: 'var(--lose)', color: 'var(--lose)', cursor: 'pointer' }}>
            <span className="hud-label" style={{ color: 'var(--lose)' }}>STATUS</span>
            <span className="hud-value">EXIT</span>
          </div>
        </div>
      </div>

      <div style={{textAlign:'center', marginBottom:'40px'}}>
        <div className="game-title-small" style={{color:'#bc13fe', fontSize:'2.2rem'}}>⬡ GHOST AGENT ARCHIV</div>
        <div className="mono" style={{fontSize:'0.75rem', color:'#888', letterSpacing:'4px'}}>MAXIMAL 5 AKTIVE IDENTITÄTEN GESTATTET</div>
      </div>

      <div style={{
        /* MOBILE OPTIMIZATION START */
        display:'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
        /* MOBILE OPTIMIZATION END */
        gap:'20px', maxWidth:'1200px', margin:'0 auto'
      }}>
        {Array.from({length: 5}).map((_, i) => {
          const agent = avatars[i];
          const isActive = avatarCard && agent && avatarCard.name === agent.name;
          
          return (
            <div key={i} className="glass-panel" style={{
              padding:'20px', textAlign:'center', display:'flex', flexDirection:'column', gap:'15px',
              borderColor: isActive ? '#bc13fe' : agent ? 'rgba(255,255,255,0.1)' : 'dashed rgba(255,255,255,0.05)',
              background: isActive ? 'rgba(188,19,254,0.05)' : 'rgba(0,0,0,0.4)',
              minHeight:'420px', position:'relative'
            }}>
              <div className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.2)'}}>SLOT 0{i+1}</div>
              
              {agent ? (
                <>
                  <div style={{flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'flex-start', marginTop: '5px'}}>
                    {/* Karte im Großformat (Skaliert auf 0.5 -> 180x252px) */}
                    <div style={{ position: 'relative', width: '180px', height: '252px', marginBottom: '15px' }}>
                      <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left', width: '360px', height: '504px', pointerEvents: 'none' }}>
                        <Card card={agent} context="inventory" />
                      </div>
                    </div>
                    <div style={{fontFamily:"'Barlow Condensed',sans-serif", fontWeight:900, fontSize:'1.1rem', color:isActive?'#bc13fe':'#fff', letterSpacing:'1px'}}>{agent.name}</div>
                    <div className="mono" style={{fontSize:'0.75rem', color:'#888', marginTop: '4px'}}>GTI {agent.gti} // LVL {agent.level}</div>
                  </div>
                  
                  <div style={{display:'flex', flexDirection:'column', gap:'8px', marginTop: 'auto'}}>
                    {isActive ? (
                      <button onClick={() => setView('lab')} className="menu-btn btn-primary" style={{fontSize:'0.75rem', padding:'8px'}}> LABOR ÖFFNEN </button>
                    ) : (
                      <button onClick={() => handleActivate(agent, i)} className="menu-btn" style={{fontSize:'0.75rem', padding:'8px'}}> AKTIVIEREN </button>
                    )}
                    <button onClick={() => handleDeleteSlot(i)} className="menu-btn btn-danger" style={{fontSize:'0.75rem', padding:'4px', borderColor:'rgba(255,0,0,0.2)', color:'rgba(255,0,0,0.5)'}}> LÖSCHEN </button>
                  </div>
                </>
              ) : (
                <div style={{flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', border:'1px dashed rgba(255,255,255,0.05)', margin:'10px 0'}}>
                  <div style={{fontSize:'2rem', color:'#222', marginBottom:'10px'}}>+</div>
                  <button onClick={() => { 
                    playSound('click');
                    setName(''); // Namen leeren
                    setArchetype('hacker'); // Standard-Archetyp
                    setSelectedFocus('tech');
                    setSelectedSlotIndex(i); 
                    setCreateStep(1);
                    setView('create'); 
                  }} className="menu-btn" style={{fontSize:'0.75rem', padding:'8px', borderColor:'#333', color:'#555'}}> NEUER AGENT </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {exitGuard}
    </div>
  );

  // ════════════════════════════════════════════════════════════════════════════
  // MAIN ROUTING
  // ════════════════════════════════════════════════════════════════════════════
  if (view === 'selection') return renderSelection();
  if (view === 'lab' && working) {
    return (
      <>
        {/* Inline CSS for card stat hover in lab */}
        <style>{`
          .lab-card-wrapper .card-stat {
            cursor: pointer !important;
            transition: background 0.12s ease !important;
          }
          .lab-card-wrapper .card-stat:hover {
            background: rgba(188,19,254,0.1) !important;
          }
          .lab-card-wrapper .card-stat:active {
            background: rgba(188,19,254,0.18) !important;
          }
        `}</style>

        <div className="screen active command-center-layout" style={{display:'block', padding:'60px 40px 20px', overflowX:'hidden'}}>
          
          {/* GLOBAL HUD (Credits, Shop, Profil) */}
          <div className="legacy-global-hud" style={{ position: 'absolute', top: '15px', right: '35px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', zIndex: 1000 }}>
            <div style={{ display: 'flex', filter: 'drop-shadow(0 0 10px rgba(0,0,0,0.5))' }}>
              <div className="hud-status-module funds" onClick={() => { playSound('click'); onOpenShop && onOpenShop(); }} title="Shop öffnen" style={{ cursor: 'pointer', transition: '0.3s' }}>
                <span className="hud-label">CREDITS</span>
                <span className="hud-value">{credits ?? 0}</span>
              </div>
              <div className="hud-status-module agent" style={{ borderColor: 'rgba(0, 229, 255, 0.2)', color: 'var(--win)', marginLeft: '-5px', clipPath: 'none' }}>
                <span className="hud-label" style={{ color: 'var(--win)' }}>SYS.ID</span>
                <span className="hud-value" style={{ fontSize: '1.1rem', textTransform: 'uppercase' }}>{username || 'UNKNOWN'}</span>
              </div>
              <div className="hud-status-module agent" onClick={requestBack} style={{ borderColor: 'var(--lose)', color: 'var(--lose)', borderRight: 'none', clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', paddingRight: '20px', marginLeft: '-5px', cursor: 'pointer' }}>
                <span className="hud-label" style={{ color: 'var(--lose)' }}>STATUS</span>
                <span className="hud-value" style={{ fontSize: '0.9rem' }}>EXIT</span>
              </div>
            </div>
          </div>

          {/* Top bar */}
          <div className="top-bar" style={{marginBottom:'14px'}}>
            <div className="game-title-small" style={{color:'#bc13fe', textShadow:'0 0 14px rgba(188,19,254,0.5)'}}>⬡ AVATAR LAB</div>
            <div style={{display:'flex', gap:'12px', alignItems:'center'}}>
              
              {/* Button zur Agenten-Übersicht (5 Slots) */}
              <button onClick={() => { playSound('click'); setView('selection'); }}
                className="btn-info"
                style={{padding:'8px 16px', background:'rgba(188,19,254,0.1)', borderColor:'#bc13fe', color:'#bc13fe', fontSize:'0.75rem', fontWeight:700, cursor: 'pointer'}}>
                ⬡ AGENTEN-ÜBERSICHT
              </button>

              {/* SP pill */}
              <div style={{background:'rgba(188,19,254,0.1)', border:'1px solid rgba(188,19,254,0.3)', padding:'4px 12px', display:'flex', gap:'6px', alignItems:'center'}}>
                <span className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.35)'}}>SP</span>
                <span className="mono" style={{fontSize:'1.1rem', fontWeight:900, color:'#bc13fe', textShadow:'0 0 10px #bc13fe'}}>{working.sp ?? 0}</span>
              </div>
              
              {/* Smart Reset — only when pending */}
              <button onClick={handleReset} disabled={!hasPending}
                style={{padding:'6px 10px', background:'transparent', border:`1px solid ${hasPending?'var(--lose)':'#2a3a4a'}`, color:hasPending?'var(--lose)':'#3a4a5a', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', letterSpacing:'2px', cursor:hasPending?'pointer':'not-allowed', transition:'all 0.2s'}}>
                ↺ RESET
              </button>
            </div>
          </div>

          <div style={{
            display:'flex',
            /* MOBILE OPTIMIZATION START */
            flexDirection: isMobile ? 'column' : 'row',
            /* MOBILE OPTIMIZATION END */
            gap:'20px', justifyContent:'center', alignItems:'flex-start', flexWrap: isMobile ? 'nowrap' : 'wrap'
          }}>

            {/* ── Center: Card with clickable stats ─────────────────────── */}
            <div style={{
              display:'flex', flexDirection:'column', alignItems:'center', gap:'8px',
              width: '100%',
              /* MOBILE OPTIMIZATION START */
              maxWidth: isMobile ? '280px' : '380px',
              margin: isMobile ? '0 auto' : undefined,
              /* MOBILE OPTIMIZATION END */
            }}>
              <div className="mono" style={{fontSize:'0.75rem', color:'rgba(188,19,254,0.5)', letterSpacing:'3px', marginBottom:'2px'}}>
                ▸ KLICKE AUF EINEN STAT ZUM UPGRADEN
              </div>
              <div className="lab-card-wrapper" style={{filter:'drop-shadow(0 0 18px rgba(188,19,254,0.4))', width: '100%', aspectRatio: '5/7', height: 'auto'}}>
                <Card card={working} context="inventory" onStatClick={handleUpgrade}/>
              </div>
            </div>

            {/* ── Right: Controls panel ─────────────────────────────────── */}
            <div style={{
              display:'flex', flexDirection:'column', gap:'10px',
              /* MOBILE OPTIMIZATION START */
              width: isMobile ? '100%' : '220px',
              /* MOBILE OPTIMIZATION END */
              flexShrink:0
            }}>

              {/* Pending changes indicator */}
              {hasPending && (
                <div style={{padding:'7px 10px', background:'rgba(188,19,254,0.06)', border:'1px solid rgba(188,19,254,0.3)', borderLeft:'3px solid #bc13fe', display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                  <span className="mono" style={{fontSize:'0.75rem', color:'rgba(188,19,254,0.7)', letterSpacing:'1px'}}>UNGESPEICHERT</span>
                  <div style={{width:'6px', height:'6px', borderRadius:'50%', background:'#bc13fe', boxShadow:'0 0 8px #bc13fe', animation:'gtiPulse 1s infinite'}}/>
                </div>
              )}

              {/* Save button */}
              <button onClick={handleSave}
                style={{padding:'11px', background:hasPending?'rgba(188,19,254,0.1)':'rgba(0,0,0,0.3)', border:`1px solid ${hasPending?'#bc13fe':'#2a3a4a'}`, color:hasPending?'#bc13fe':'#3a4a5a', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', fontWeight:700, letterSpacing:'3px', cursor:hasPending?'pointer':'default', transition:'all 0.2s', width:'100%'}}>
                {hasPending ? '▸ ÄNDERUNGEN SPEICHERN' : '✓ GESPEICHERT'}
              </button>

              {/* Upgrade cost reference */}
              <StatCostRef working={working}/>

              {/* Bio edit */}
              <div style={{padding:'10px', background:'rgba(0,0,0,0.5)', border:'1px solid rgba(188,19,254,0.1)', borderLeft:'3px solid rgba(188,19,254,0.3)'}}>
                <div className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.2)', letterSpacing:'2px', marginBottom:'5px'}}>▸ BIO-TEXT</div>
                {editingBio ? (
                  <>
                    <textarea maxLength={150} value={bioText} onChange={e=>setBioText(e.target.value)} rows={3} autoFocus
                      style={{width:'100%', background:'rgba(0,0,0,0.7)', border:'1px solid rgba(188,19,254,0.4)', color:'#fff', fontFamily:"'Barlow Condensed',sans-serif", fontSize:'0.8rem', padding:'6px', resize:'none', outline:'none', boxSizing:'border-box'}}
                      placeholder="Max. 150 Zeichen..."/>
                    <div style={{display:'flex', gap:'5px', marginTop:'5px'}}>
                      <button onClick={saveBio} style={{flex:1, padding:'4px', background:'rgba(188,19,254,0.1)', border:'1px solid #bc13fe', color:'#bc13fe', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', letterSpacing:'2px', cursor:'pointer'}}>✓</button>
                      <button onClick={()=>setEditingBio(false)} style={{padding:'4px 7px', background:'transparent', border:'1px solid #333', color:'#555', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', cursor:'pointer'}}>✕</button>
                    </div>
                    <div className="mono" style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.16)', marginTop:'3px', textAlign:'right'}}>{bioText.length}/150</div>
                  </>
                ) : (
                  <>
                    <div style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.5)', fontStyle:'italic', minHeight:'28px', marginBottom:'6px', lineHeight:'1.5'}}>
                      {working.bio ? `"${working.bio}"` : '— Kein Bio —'}
                    </div>
                    <button onClick={()=>{setBioText(working.bio||''); setEditingBio(true);}}
                      style={{width:'100%', padding:'4px', background:'transparent', border:'1px solid rgba(188,19,254,0.26)', color:'rgba(188,19,254,0.62)', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', letterSpacing:'2px', cursor:'pointer'}}>
                      ✏ EDIT BIO
                    </button>
                  </>
                )}
              </div>

              {/* Mission button */}
              {onGoToMission && (
                <button onClick={onGoToMission}
                  style={{padding:'13px', background:'rgba(255,0,127,0.08)', border:'2px solid var(--apex-pink)', color:'var(--apex-pink)', fontFamily:"'IBM Plex Mono',monospace", fontSize:'0.75rem', fontWeight:700, letterSpacing:'3px', cursor:'pointer', boxShadow:'0 0 14px rgba(255,0,127,0.08)', width:'100%'}}>
                  ⬡ MISSION STARTEN
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Upgrade toast notification */}
        <UpgradeToast toast={toast}/>
        {exitGuard}
      </>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // STATE A — Create avatar
  // ════════════════════════════════════════════════════════════════════════════
  const previewStats = { ...BASE };
  Object.entries(ARCHETYPES[archetype]?.buffs||{}).forEach(([k,v]) => { previewStats[k] += v; });
  previewStats[selectedFocus] += 5;

  const previewCard = {
    id: 'avatar',
    name: name.trim() ? name.toUpperCase() : 'CODENAME',
    title: `${ARCHETYPES[archetype]?.name} // ${faction}`,
    faction: faction,
    type: 'std',
    level: 1,
    bio: '',
    backText: ARCHETYPES[archetype]?.desc,
    stats: previewStats,
    balanceVersion: 3,
    gti: calcGTI(previewStats),
    customArt: selectedArt,
    customColor: selectedColor,
  };
  const factionBuffs = getFactionBuffs(faction);
  const factionEffect = Object.entries(factionBuffs)
    .map(([stat, value]) => `+${value} ${STAT_META[stat]?.label || stat}`)
    .join(' · ');

  const factionOptions = allFactions.map(currentFaction => ({
    value: currentFaction,
    label: currentFaction,
    meta: Object.entries(getFactionBuffs(currentFaction))
      .map(([stat, value]) => `${STAT_META[stat]?.label} +${value}`)
      .join(' · '),
  }));
  const archetypeOptions = Object.entries(ARCHETYPES).map(([value, arch]) => ({
    value,
    label: arch.name,
    meta: Object.entries(arch.buffs).map(([stat, amount]) => `${STAT_META[stat].label} +${amount}`).join(' · '),
  }));
  const stepTitles = ['Codename', 'Fraktion', 'Rolle', 'Portrait & Fokus'];
  const base = import.meta.env?.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;

  return (
    <Screen className="agent-editorial">
      <PageHeader
        eyebrow="Arsenal / Agent"
        title="Agent erstellen"
        actions={<StepIndicator step={createStep} total={4} label={stepTitles[createStep - 1]} />}
      />

      <div className="agent-editorial__layout">
        <aside className="agent-editorial__preview" aria-label="Kartenvorschau">
          <CardView card={previewCard} />
        </aside>

        <section key={createStep} className="agent-editorial__form ui-motion-panel">
          <header>
            <span>{createStep} / 4</span>
            <h2>{stepTitles[createStep - 1]}</h2>
          </header>

          {createStep === 1 && (
            <TextField
              label="Wie soll dein Agent heißen?"
              autoFocus
              maxLength={20}
              autoComplete="off"
              value={name}
              onChange={event => { setName(event.target.value.toUpperCase()); setError(''); }}
              onKeyDown={event => event.key === 'Enter' && name.trim() && setCreateStep(2)}
              placeholder="CODENAME"
              hint="Du kannst den Namen später ändern."
            />
          )}

          {createStep === 2 && (
            <>
              <ChoiceGroup value={faction} onChange={setFaction} options={factionOptions} columns={2} ariaLabel="Fraktion wählen" />
              <p className="ui-choice-detail">
                <RichGameText>{`${faction} stärkt ${factionEffect.replace(' · ', ' und ')}, sobald drei Karten dieser Fraktion im Squad sind. Dein Agent zählt als eine davon.`}</RichGameText>
              </p>
            </>
          )}

          {createStep === 3 && (
            <>
              <ChoiceGroup value={archetype} onChange={setArchetype} options={archetypeOptions} columns={2} ariaLabel="Rolle wählen" />
              <p className="ui-choice-detail"><RichGameText>{ARCHETYPES[archetype].desc}</RichGameText></p>
            </>
          )}

          {createStep === 4 && (
            <div className="agent-editorial__look">
              <div>
                <h3>Portrait</h3>
                <div className="agent-editorial__art-grid">
                  {AVATAR_ARTS.map(art => (
                    <button
                      type="button"
                      key={art.id}
                      aria-label={art.label}
                      aria-pressed={selectedArt === art.src}
                      onClick={() => setSelectedArt(art.src)}
                    >
                      <img src={`${cleanBase}${art.src}`} alt="" />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h3>Fokus</h3>
                <ChoiceGroup value={selectedFocus} onChange={setSelectedFocus} options={FOCUS_OPTIONS} columns={2} ariaLabel="Startfokus wählen" />
                <p className="ui-choice-detail"><RichGameText>{`Der Fokus gibt ${STAT_META[selectedFocus].label} einen Startbonus von 5. Die rote Akzentfarbe ist rein kosmetisch.`}</RichGameText></p>
              </div>
            </div>
          )}

          {error && <p className="agent-editorial__error" role="alert">{error}</p>}

          <footer className="agent-editorial__actions">
            <Button variant="ghost" icon={<ArrowLeft size={17} />} onClick={() => {
              if (createStep > 1) setCreateStep(step => step - 1);
              else if (startInCreate) onBack();
              else setView('selection');
            }}>Zurück</Button>
            <Button
              variant="primary"
              icon={<ArrowRight size={17} />}
              disabled={createStep === 1 && !name.trim()}
              onClick={() => createStep < 4 ? setCreateStep(step => step + 1) : handleCreate()}
            >
              {createStep < 4 ? 'Weiter' : 'Agent erstellen'}
            </Button>
          </footer>
        </section>
      </div>
      {exitGuard}
    </Screen>
  );
}
