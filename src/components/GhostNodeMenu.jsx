import React from 'react';
import Card from './Card';

// ── Glitch title ──────────────────────────────────────────────────────────
function GlitchTitle({ text }) {
  return (
    <>
      <style>{`
        @keyframes gnGlitch {
          0%,92%{transform:translate(0);clip-path:none;}
          93%{transform:translate(-3px,0);clip-path:polygon(0 20%,100% 20%,100% 40%,0 40%);}
          95%{transform:translate(3px,0);clip-path:polygon(0 60%,100% 60%,100% 80%,0 80%);}
          97%{transform:translate(-2px,0);clip-path:polygon(0 10%,100% 10%,100% 30%,0 30%);}
          100%{transform:translate(0);clip-path:none;}
        }
        @keyframes gnScan{0%,100%{transform:translateY(-100%);opacity:0;}50%{opacity:0.6;}100%{transform:translateY(300%);opacity:0;}}
        .gn-scanbeam{position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,rgba(188,19,254,0.4),transparent);animation:gnScan 4s ease-in-out infinite;pointer-events:none;}
      `}</style>
      <div style={{position:'relative',overflow:'hidden',display:'inline-block'}}>
        <div className="gn-scanbeam"/>
        <div className="gn-title" style={{fontFamily:"'Barlow Condensed',sans-serif",fontSize:'clamp(2rem,5vw,3.2rem)',fontWeight:900,letterSpacing:'8px',color:'#fff',textShadow:'0 0 30px #bc13fe, 0 0 60px rgba(188,19,254,0.3)',animation:'gnGlitch 7s infinite'}}>{text}</div>
      </div>
    </>
  );
}

// ── 3-Button hub card ─────────────────────────────────────────────────────
function HubCard({ icon, title, color='var(--win)', onClick, badge }) {
  return (
    <button className="gn-hub-card" onClick={onClick}
      style={{
        flex: 1,
        minWidth: 0,
        position: 'relative',
        padding: '18px 12px 14px',
        background: `${color}08`,
        border: `1px solid ${color}55`,
        borderTop: `3px solid ${color}`,
        color: color,
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'all 0.2s',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        minHeight: '80px',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = `${color}16`; }}
      onMouseLeave={e => { e.currentTarget.style.background = `${color}08`; }}
    >
      {badge != null && (
        <span className="gn-sp-badge" style={{
          position: 'absolute',
          top: '6px',
          right: '6px',
          background: color,
          color: '#000',
          fontFamily: "'IBM Plex Mono', monospace",
          fontWeight: 900,
          fontSize: '0.75rem',
          letterSpacing: '1px',
          padding: '2px 6px',
          borderRadius: '20px',
          lineHeight: 1.4,
          boxShadow: `0 0 8px ${color}`,
        }}>SP: {badge}</span>
      )}
      <div style={{ fontSize: '1.5rem', lineHeight: 1 }}>{icon}</div>
      <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontWeight: 700, fontSize: '0.85rem', letterSpacing: '3px', lineHeight: 1.2 }}>{title}</div>
    </button>
  );
}

// ── Sub-view wrapper ──────────────────────────────────────────────────────
function SubView({ title, onBack, children }) {
  return (
    <div className="gn-subview">
      <div className="gn-subview-header">
        <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', letterSpacing: '3px' }}>▸ {title}</div>
        <button className="gn-subview-back mono" onClick={onBack}>[ ZURÜCK ]</button>
      </div>
      <div className="gn-subview-body">
        {children}
      </div>
    </div>
  );
}

// ── Action button inside sub-view ─────────────────────────────────────────
function SubBtn({ label, color = 'var(--win)', onClick, disabled }) {
  return (
    <button
      className="gn-sub-btn"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        width: '100%',
        padding: '14px 20px',
        background: disabled ? 'rgba(0,0,0,0.2)' : `${color}10`,
        border: `1px solid ${disabled ? '#2a3a4a' : color}`,
        borderLeft: `4px solid ${disabled ? '#2a3a4a' : color}`,
        color: disabled ? '#3a4a5a' : color,
        fontFamily: "'Barlow Condensed',sans-serif",
        fontWeight: 700,
        fontSize: '1rem',
        letterSpacing: '2px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        textAlign: 'left',
        transition: 'all 0.2s',
        minHeight: '48px',
      }}
    >{label}</button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────
export default function GhostNodeMenu({ avatarCard, roguelikeRun, allRuns = {}, rogueProgress, nextRogueUnlock, onGoToLab, onGoToSquad, onStartDaily, onStartAscension, onGoToMap, onBack, friends = [], onInviteDirect, onDeleteCoop }) {
  const hasRun = !!roguelikeRun;

  // 'solo' | 'coop' | null
  const [activePanel, setActivePanel] = React.useState(null);

  // Co-op multi-step state
  // coopStep: null | 'mode' | 'invite'
  const [coopStep, setCoopStep] = React.useState(null);
  // coopMode: null | 2 | 3
  const [coopMode, setCoopMode] = React.useState(null);
  // invitedPlayers: array of friend objects (max coopMode - 1)
  const [invitedPlayers, setInvitedPlayers] = React.useState([]);

  /* MOBILE OPTIMIZATION START */
  const [isMobile, setIsMobile] = React.useState(false);
  React.useEffect(() => {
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

  const skillPoints = avatarCard?.sp ?? 0;

  return (
    <div className="screen active" style={{ display: 'block', padding: '0', position: 'relative', overflow: 'hidden' }}>
      <div className="gn-inner-wrapper" style={{ position: 'relative', zIndex: 2, padding: '24px 28px', height: '100%', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div className="top-bar" style={{ marginBottom: '28px' }}>
          <div>
            <GlitchTitle text="GHOST NODE"/>
            <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(188,19,254,0.5)', letterSpacing: '4px', marginTop: '4px' }}>
              RUN CONTROL
            </div>
          </div>
          <button className="btn-back" onClick={onBack}>ZURÜCK</button>
        </div>

        {rogueProgress && (
          <div className="gn-rank-strip" style={{ marginBottom: 18, padding: '10px 14px', border: '1px solid rgba(188,19,254,0.28)', background: 'rgba(188,19,254,0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 7 }}>
              <span className="mono" style={{ color: '#d58aff', fontSize: '0.75rem', letterSpacing: 2 }}>GHOST RANK {rogueProgress.level}</span>
              <span className="mono" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.75rem' }}>{rogueProgress.xp} XP // NEXT {rogueProgress.nextFloor}</span>
            </div>
            <div role="progressbar" aria-label="Ghost-Rang Fortschritt" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(rogueProgress.progress * 100)} style={{ height: 5, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, rogueProgress.progress * 100))}%`, background: 'linear-gradient(90deg,#7b2cff,#00e5ff)', boxShadow: '0 0 12px #bc13fe', transition: 'width .35s ease' }} />
            </div>
            {nextRogueUnlock && <div className="mono" style={{ marginTop: 7, fontSize: '0.75rem', color: 'rgba(255,255,255,0.38)', letterSpacing: 1 }}>NEXT UNLOCK // RANK {nextRogueUnlock.level}: {nextRogueUnlock.name}</div>}
          </div>
        )}

        <div className="gn-main-layout" style={{
          flexDirection: isMobile ? 'column' : undefined,
          alignItems: isMobile ? 'center' : undefined,
          gap: isMobile ? '20px' : undefined,
        }}>
          {/* Left: Avatar card */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', flexShrink: 0,
            width: '100%',
            maxWidth: isMobile ? '260px' : '380px',
          }}>
            {avatarCard ? (
              <>
                <div className="gn-card-wrapper" style={{
                  filter: 'drop-shadow(0 0 24px rgba(188,19,254,0.45))',
                  position: 'relative',
                  zIndex: 50,
                  width: '100%', aspectRatio: '5/7', height: 'auto'
                }}>
                  <Card card={avatarCard} context="deck" />
                </div>
              </>
            ) : (
              <div className="gn-empty-avatar" style={{ width: '100%', aspectRatio: '5/7', height: 'auto', background: 'rgba(188,19,254,0.03)', border: '2px dashed rgba(188,19,254,0.2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
                <div style={{ fontSize: '4rem', opacity: 0.3 }}>⬡</div>
                <div className="mono" style={{ fontSize: '0.8rem', color: 'rgba(188,19,254,0.4)', letterSpacing: '4px', textAlign: 'center' }}>KEIN AGENT<br/>INITIALISIERT</div>
              </div>
            )}
          </div>

          {/* Right: Operations */}
          <div className="gn-ops-column" style={{
            flex: 1,
            minWidth: isMobile ? 'unset' : '300px',
            width: '100%',
            maxWidth: isMobile ? '100%' : '560px',
            display: 'flex', flexDirection: 'column', gap: '16px'
          }}>

            {/* 3-button hub row */}
            {activePanel === null && (
              <div className="gn-hub-row">
                {/* AVATAR LAB */}
                <HubCard
                  icon="01"
                  title="AVATAR LAB"
                  color="#bc13fe"
                  badge={skillPoints}
                  onClick={onGoToLab}
                />
                {/* SOLO RUN */}
                <HubCard
                  icon="02"
                  title="SOLO RUN"
                  color="var(--win)"
                  onClick={() => setActivePanel('solo')}
                />
                {/* CO-OP RUN */}
                <HubCard
                  icon="03"
                  title="CO-OP RUN"
                  color="var(--apex-pink)"
                  onClick={() => {
                    if (avatarCard) {
                      setActivePanel('coop');
                      setCoopStep('mode');
                      setCoopMode(null);
                      setInvitedPlayers([]);
                    }
                  }}
                />
              </div>
            )}

            {/* SOLO RUN sub-view */}
            {activePanel === 'solo' && (
              <SubView title="SOLO RUN" onBack={() => setActivePanel(null)}>
                {hasRun && (
                  <div className="gn-run-status mono" style={{ padding: '10px 14px', background: 'rgba(0,255,100,0.05)', border: '1px solid rgba(0,255,100,0.15)', borderLeft: '3px solid var(--win)', marginBottom: '4px' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--apex-pink)', letterSpacing: '2px', marginBottom: '4px' }}>▸ AKTIVER RUN</div>
                    <div style={{ fontSize: '0.85rem', color: '#fff' }}>SEKTOR {roguelikeRun.sector} // NODE {roguelikeRun.node}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--win)', marginTop: '4px' }}>HP: {roguelikeRun.currentHP} / {roguelikeRun.maxHP}</div>
                    {roguelikeRun.mode === 'daily' && <div style={{ fontSize: '0.75rem', color: '#ffd700', marginTop: 4 }}>DAILY BREACH // {roguelikeRun.dailyId}</div>}
                    {roguelikeRun.mode === 'ascension' && <div style={{ fontSize: '0.75rem', color: 'var(--lose)', marginTop: 4 }}>ASCENSION {roguelikeRun.ascension || 1} // +25% THREAT</div>}
                  </div>
                )}
                {hasRun && (
                  <SubBtn
                    label="▶  Run fortsetzen"
                    color="var(--win)"
                    onClick={onGoToMap}
                  />
                )}
                <SubBtn
                  label="⬡  Neuen Run starten"
                  color="var(--win)"
                  disabled={!avatarCard}
                  onClick={() => avatarCard && onGoToSquad()}
                />
                <SubBtn
                  label={rogueProgress?.level >= 5 ? '◈  Daily Breach starten' : '🔒  Daily Breach — Rank 5'}
                  color="#ffd700"
                  disabled={!avatarCard || rogueProgress?.level < 5}
                  onClick={() => avatarCard && onStartDaily?.()}
                />
                <SubBtn
                  label={rogueProgress?.level >= 8 ? '⚠  Ascension I starten' : '🔒  Ascension — Rank 8'}
                  color="var(--lose)"
                  disabled={!avatarCard || rogueProgress?.level < 8}
                  onClick={() => avatarCard && onStartAscension?.()}
                />
                {hasRun && (
                  <SubBtn
                    label="✕  Run löschen"
                    color="var(--lose)"
                    onClick={() => {
                      if (window.confirm('Solo Run wirklich abbrechen? Permadeath.'))
                        window.dispatchEvent(new CustomEvent('abortRun'));
                    }}
                  />
                )}
              </SubView>
            )}

            {/* CO-OP RUN sub-view — Step 1: Mode select */}
            {activePanel === 'coop' && coopStep === 'mode' && (
              <SubView title="CO-OP MODUS" onBack={() => { setActivePanel(null); setCoopStep(null); setCoopMode(null); setInvitedPlayers([]); }}>
                <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(188,19,254,0.5)', letterSpacing: '3px', marginBottom: '10px' }}>
                  ANZAHL AGENTEN WÄHLEN
                </div>
                <div className="gn-coop-mode-row">
                  <button
                    className="gn-coop-mode-btn"
                    onClick={() => { setCoopMode(2); setInvitedPlayers([]); setCoopStep('invite'); }}
                  >
                    2ER<br/>CO-OP
                  </button>
                  <button
                    className="gn-coop-mode-btn"
                    onClick={() => { setCoopMode(3); setInvitedPlayers([]); setCoopStep('invite'); }}
                  >
                    3ER<br/>CO-OP
                  </button>
                </div>
              </SubView>
            )}

            {/* CO-OP RUN sub-view — Step 2: Invite */}
            {activePanel === 'coop' && coopStep === 'invite' && (
              <SubView
                title={coopMode === 2 ? '2ER CO-OP // INVITE' : '3ER CO-OP // INVITE'}
                onBack={() => { setCoopStep('mode'); setInvitedPlayers([]); }}
              >
                {/* Invited chips */}
                {invitedPlayers.length > 0 && (
                  <div className="gn-coop-invited-chips">
                    {invitedPlayers.map(p => (
                      <div key={p.id} className="gn-coop-chip">
                        <span>{p.username}</span>
                        <button
                          className="gn-coop-chip-remove"
                          onClick={() => setInvitedPlayers(prev => prev.filter(x => x.id !== p.id))}
                          title="Entfernen"
                        >✕</button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Slot indicator */}
                <div className="mono" style={{ fontSize: '0.75rem', color: 'rgba(188,19,254,0.45)', letterSpacing: '2px', marginBottom: '4px' }}>
                  SLOTS: {invitedPlayers.length} / {coopMode - 1} BELEGT
                </div>

                {/* Friend list */}
                {friends.length === 0 ? (
                  <div className="mono" style={{ color: '#444', fontSize: '0.75rem', padding: '20px', textAlign: 'center', border: '1px dashed #222' }}>KEINE AKTIVEN AGENTEN GEFUNDEN</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto', width: '100%', overflowX: 'hidden' }}>
                    {friends.map(f => {
                      const hasCoopRun = allRuns && allRuns['coop_' + f.id];
                      const isInvited = invitedPlayers.some(p => p.id === f.id);
                      const slotsFull = invitedPlayers.length >= coopMode - 1;
                      return (
                        <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: isInvited ? 'rgba(188,19,254,0.12)' : 'rgba(188,19,254,0.05)', border: `1px solid ${isInvited ? 'rgba(188,19,254,0.5)' : 'rgba(188,19,254,0.15)'}`, borderLeft: `3px solid ${isInvited ? '#bc13fe' : 'rgba(188,19,254,0.4)'}`, width: '100%', boxSizing: 'border-box', minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0, overflow: 'hidden' }}>
                            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#bc13fe', boxShadow: '0 0 8px #bc13fe', flexShrink: 0 }} />
                            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                              <div className="mono" style={{ fontSize: '0.75rem', color: isInvited ? '#bc13fe' : '#fff', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.username}</div>
                              {hasCoopRun && <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--win)', marginTop: '2px' }}>AKTIVER RUN GESPEICHERT</div>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexShrink: 0, marginLeft: '8px' }}>
                            {hasCoopRun && !isInvited && (
                              <button
                                onClick={() => onDeleteCoop(f.id)}
                                title="Co-Op Run löschen"
                                style={{ background: 'rgba(255,0,50,0.2)', border: '1px solid var(--lose)', color: 'var(--lose)', padding: '4px 8px', fontSize: '0.75rem', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace", fontWeight: 900, minHeight: '44px', minWidth: '44px', flexShrink: 0 }}
                              >✕</button>
                            )}
                            {coopMode === 2 ? (
                              /* 2ER: direct invite like original */
                              <button
                                onClick={() => onInviteDirect(f.id)}
                                style={{ background: 'rgba(188,19,254,0.2)', border: '1px solid #bc13fe', color: '#bc13fe', padding: '4px 10px', fontSize: '0.75rem', cursor: 'pointer', fontFamily: "'IBM Plex Mono', monospace", fontWeight: 900, minHeight: '44px', minWidth: '64px', flexShrink: 0 }}
                              >
                                {hasCoopRun ? 'FORTSETZEN' : 'INVITE'}
                              </button>
                            ) : (
                              /* 3ER: toggle invite into array */
                              <button
                                onClick={() => {
                                  if (isInvited) {
                                    setInvitedPlayers(prev => prev.filter(x => x.id !== f.id));
                                  } else if (!slotsFull) {
                                    setInvitedPlayers(prev => [...prev, f]);
                                  }
                                }}
                                disabled={!isInvited && slotsFull}
                                style={{
                                  background: isInvited ? 'rgba(188,19,254,0.35)' : slotsFull ? 'rgba(0,0,0,0.15)' : 'rgba(188,19,254,0.2)',
                                  border: `1px solid ${isInvited ? '#bc13fe' : slotsFull ? '#2a3a4a' : '#bc13fe'}`,
                                  color: isInvited ? '#fff' : slotsFull ? '#3a4a5a' : '#bc13fe',
                                  padding: '4px 10px', fontSize: '0.75rem',
                                  cursor: (!isInvited && slotsFull) ? 'not-allowed' : 'pointer',
                                  fontFamily: "'IBM Plex Mono', monospace", fontWeight: 900,
                                  minHeight: '44px', minWidth: '64px', flexShrink: 0
                                }}
                              >
                                {isInvited ? 'INVITED' : 'INVITE'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Step 3 inlined: start/delete actions shown when at least 1 invited (3ER) */}
                {coopMode === 3 && invitedPlayers.length > 0 && (
                  <div className="gn-coop-start-box">
                    <SubBtn
                      label="▶  Run starten"
                      color="var(--apex-pink)"
                      onClick={() => {
                        invitedPlayers.forEach(p => onInviteDirect(p.id));
                      }}
                    />
                    {invitedPlayers.some(p => allRuns && allRuns['coop_' + p.id]) && (
                      <SubBtn
                        label="✕  Run löschen"
                        color="var(--lose)"
                        onClick={() => {
                          if (window.confirm('Co-Op Run wirklich abbrechen?'))
                            invitedPlayers.forEach(p => { if (allRuns && allRuns['coop_' + p.id]) onDeleteCoop(p.id); });
                        }}
                      />
                    )}
                  </div>
                )}
              </SubView>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
