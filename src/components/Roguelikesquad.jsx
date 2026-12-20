import React, { useState, useMemo } from 'react';
import { ArrowDownUp, Check, Info, Search, X } from 'lucide-react';
import Card, { getFactionIcon, CAT_CONFIG } from './Card';
import { playSound } from '../logic/audio'; // FIX: Importiert die Sound-Engine
import { STAT_META } from '../logic/gameTerms';
import { getFactionBuffs } from '../logic/combatEngine';
import { Button, Tooltip } from '../ui';

// â”€â”€ Type colour helper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// ── Empty slot placeholder (SLIM CHIP STYLE) ─────────────────────────────
function EmptySlot({ label, onClick }) {
  return (
    <button type="button" className="loadout-slot is-empty" onClick={onClick} disabled={!onClick}>
      <span>{label}</span>
    </button>
  );
}

// ── Filled slot (SLIM CHIP STYLE) ────────────────────────────────────────
function FilledSlot({ card, locked, onRemove }) {
  const isTactic = card?.type === 'effect' || card?.buff !== undefined;
  const factions = Array.isArray(card?.faction) ? card.faction : (card?.faction ? [card.faction] : []);
  const factionName = factions.join(' / ');
  const slotIcon = isTactic ? '◇' : getFactionIcon(card?.faction);

  return (
    <div className={`loadout-slot is-filled${locked ? ' is-locked' : ''}${isTactic ? ' is-tactic' : ''}`}>
      <span className="loadout-slot__mark" aria-hidden="true">{slotIcon}</span>
      <span className="loadout-slot__identity">
        <strong>{card.name}</strong>
        {locked && factionName && <small>{factionName}</small>}
      </span>
      <small className="loadout-slot__meta">{isTactic ? 'Taktik' : `GTI ${card.gti || '—'}`}</small>
      {locked
        ? null
        : <button type="button" className="loadout-slot__remove" onClick={onRemove} aria-label={`${card.name} entfernen`}><X size={15} /></button>
      }
    </div>
  );
}

// â”€â”€ New Visual Draft Card (PERFORMANCE OPTIMIZED) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// ── New Visual Draft Card (PERFORMANCE OPTIMIZED) ────────────────────────
const DraftCard = React.memo(function DraftCard({ card, selected, disabled, onToggle, activeFactions = [], isSynergyHint = false, isEffectSynergyHint = false }) {
  return (
    <div
      className={`loadout-draft-card${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}${isSynergyHint || isEffectSynergyHint ? ' has-synergy' : ''}`}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={card.name}
      aria-pressed={selected}
      aria-disabled={disabled}
      onClick={() => !disabled && onToggle()}
      onKeyDown={event => {
        if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onToggle();
        }
      }}
    >
      <Card card={card} context="inventory" activeFactions={activeFactions} isSynergyHint={isSynergyHint} isEffectSynergyHint={isEffectSynergyHint} />
      {selected && (
        <span className="loadout-card-selection" aria-label="Im Loadout"><Check size={17} /></span>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  // CUSTOM EQUALITY CHECK
  return (
    prevProps.card.name === nextProps.card.name &&
    prevProps.selected === nextProps.selected &&
    prevProps.disabled === nextProps.disabled &&
    JSON.stringify(prevProps.activeFactions) === JSON.stringify(nextProps.activeFactions) &&
    prevProps.isSynergyHint === nextProps.isSynergyHint &&
    prevProps.isEffectSynergyHint === nextProps.isEffectSynergyHint &&
    prevProps.onToggle === nextProps.onToggle
  );
});

// â”€â”€ Main Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export default function RoguelikeSquad({ avatarCard, inventory = [], ghostPresets = [], setGhostPresets, onConfirm, onBack, isCoop, isHost, partnerReady, mySquadReady, initialSelection, onSelectionChange, confirmLabel, setupMode = false }) {
  const [selChars, setSelChars] = useState(() => initialSelection?.chars || []);  // 5 Charaktere (Immer, auch im Co-Op)
  const [selEffs,  setSelEffs]  = useState(() => initialSelection?.effs || []);  // 2 Effekte
  const [search,   setSearch]   = useState('');
  const [tab,      setTab]      = useState('chars');
  const [factionFilter, setFactionFilter] = useState('ALL');
  const [statFilter, setStatFilter] = useState('ALL');
  const [gtiSort, setGtiSort] = useState('desc'); // 'asc' | 'desc'

  // NEU: Preset States & Logic
  const [newPresetName, setNewPresetName] = useState('');
  const selectionChangeRef = React.useRef(onSelectionChange);

  React.useEffect(() => {
    selectionChangeRef.current = onSelectionChange;
  }, [onSelectionChange]);

  React.useEffect(() => {
    selectionChangeRef.current?.({ chars: selChars, effs: selEffs });
  }, [selChars, selEffs]);

  const uniqueInventory = useMemo(() => {
    return Object.values((inventory || []).reduce((acc, card) => {
      if (!acc[card.name] || (card.level || 1) > (acc[card.name].level || 1)) {
        acc[card.name] = card;
      }
      return acc;
    }, {}));
  }, [inventory]);

  // NEU: Liste aller verfügbaren Fraktionen für das Dropdown (Array-sicher für Anomalien)
  const availableFactions = useMemo(() => {
    const facs = new Set();
    uniqueInventory.forEach(c => {
      if (c.type !== 'effect' && c.buff === undefined && c.faction) {
        const fArray = Array.isArray(c.faction) ? c.faction : [c.faction];
        fArray.forEach(f => facs.add(f.trim()));
      }
    });
    return Array.from(facs).sort();
  }, [uniqueInventory]);

  const matchesSearch = (c, q) => {
    if (!q) return true;
    const n = (c.name || '').toLowerCase();
    const t = (c.type || '').toLowerCase();
    // FIX: Wenn faction ein Array ist (z.B. bei Anomalien), verbinden wir die Begriffe erst zu einem String
    const f = Array.isArray(c.faction) ? c.faction.join(' ').toLowerCase() : (c.faction || '').toLowerCase();
    const synStr = Array.isArray(c.syn) ? c.syn.join(' ') : (c.syn || '');
    const s = synStr.toLowerCase();
    return n.includes(q) || t.includes(q) || f.includes(q) || s.includes(q);
  };

  const invChars = useMemo(() => {
    const q = search.toLowerCase();
    return uniqueInventory
      .filter(c => c.type !== 'effect' && c.buff === undefined && c.id !== 'avatar' && c.name !== avatarCard?.name)
      .filter(c => matchesSearch(c, q))
      .filter(c => {
        if (factionFilter === 'ALL') return true;
        // Array-sicher checken, ob die Karte zur gewählten Fraktion gehört
        const fArray = Array.isArray(c.faction) ? c.faction : (c.faction ? [c.faction] : []);
        return fArray.some(f => f.trim().toUpperCase() === factionFilter.toUpperCase());
      })
      .sort((a,b) => gtiSort === 'asc' ? (a.gti||0) - (b.gti||0) : (b.gti||0) - (a.gti||0));
  }, [uniqueInventory, avatarCard, search, factionFilter, gtiSort]);

  // Collect stat keys from effect cards via card.stat and card.passiveBuff.stat
  const availableStats = useMemo(() => {
    const statKeys = new Set();
    uniqueInventory.filter(c => c.type === 'effect').forEach(c => {
      if (c.stat && CAT_CONFIG[c.stat]) statKeys.add(c.stat);
      if (c.passiveBuff?.stat && CAT_CONFIG[c.passiveBuff.stat]) statKeys.add(c.passiveBuff.stat);
    });
    // Sort by display name
    return Array.from(statKeys).sort((a, b) => CAT_CONFIG[a].name.localeCompare(CAT_CONFIG[b].name));
  }, [uniqueInventory]);

  const invEffs = useMemo(() => {
    const q = search.toLowerCase();
    return uniqueInventory
      .filter(c => c.type === 'effect')
      .filter(c => matchesSearch(c, q))
      .filter(c => {
        if (statFilter === 'ALL') return true;
        return c.stat === statFilter || c.passiveBuff?.stat === statFilter;
      });
  }, [uniqueInventory, search, statFilter]);

  const toggleChar = (card) => {
    playSound('click');
    const already = selChars.some(c => c.name === card.name);
    if (already) {
      setSelChars(selChars.filter(c => c.name !== card.name));
      return;
    }
    if (selChars.length >= 5) return;
    const next = [...selChars, card];
    setSelChars(next);
  };
  const toggleEff = (card) => {
    playSound('click');
    setSelEffs(prev => {
      const already = prev.some(c => c.name === card.name);
      if (already) return prev.filter(c => c.name !== card.name);
      if (prev.length >= 2) return prev;
      return [...prev, card];
    });
  };

  // NEU: Preset Funktionen
  const handleSavePreset = () => {
    if (!newPresetName.trim()) return alert('Bitte einen Namen für das Preset eingeben.');
    if (selChars.length === 0 && selEffs.length === 0) return alert('Dein Squad ist leer!');
    
    const newPreset = {
      id: Date.now().toString(),
      name: newPresetName.trim(),
      chars: selChars.map(c => c.name),
      effs: selEffs.map(c => c.name)
    };
    
    const updated = [...ghostPresets, newPreset];
    setGhostPresets(updated); // App.jsx übernimmt den Cloud Sync!
    setNewPresetName('');
  };

  const handleLoadPreset = (preset) => {
    // Sucht die Karten im aktuellen Inventar, behält dabei die höchsten verfügbaren Level
    const loadedChars = preset.chars.map(name => uniqueInventory.find(c => c.name === name)).filter(Boolean).slice(0, 5);
    const loadedEffs = preset.effs.map(name => uniqueInventory.find(c => c.name === name)).filter(Boolean).slice(0, 2);
    
    setSelChars(loadedChars);
    setSelEffs(loadedEffs);
  };

  const handleDeletePreset = (id) => {
    const updated = ghostPresets.filter(p => p.id !== id);
    setGhostPresets(updated); // App.jsx übernimmt den Cloud Sync!
  };

  const handleSuggest = () => {
    const characters = uniqueInventory
      .filter(card => card.type !== 'effect' && card.buff === undefined && card.id !== 'avatar' && card.name !== avatarCard?.name)
      .sort((left, right) => (right.gti || 0) - (left.gti || 0));
    const suggested = [];
    let total = 0;
    for (const card of characters) {
      if (suggested.length === 5) break;
      if (total + (card.gti || 0) <= 450) {
        suggested.push(card);
        total += card.gti || 0;
      }
    }
    if (suggested.length < 5) {
      const fallback = [...characters].sort((left, right) => (left.gti || 0) - (right.gti || 0)).slice(0, 5);
      suggested.splice(0, suggested.length, ...fallback);
    }
    const tactics = uniqueInventory.filter(card => card.type === 'effect').slice(0, 2);
    setSelChars(suggested);
    setSelEffs(tactics);
    playSound('upgrade');
  };

  // NEU: Fraktions-Synergie Check für Squad Draft (inkl. Avatar) (Array-sicher)
  const activeFactions = useMemo(() => {
    const counts = {};
    const allSquadChars = [...selChars, ...(avatarCard ? [avatarCard] : [])];
    allSquadChars.forEach(c => {
      if (c && c.faction && c.type !== 'effect') {
          const facs = Array.isArray(c.faction) ? c.faction : [c.faction];
          facs.forEach(f => {
              const fac = f.trim().toUpperCase();
              counts[fac] = (counts[fac] || 0) + 1;
          });
      }
    });
    return Object.keys(counts).filter(f => counts[f] >= 3);
  }, [selChars, avatarCard]);

  const factionProgress = useMemo(() => {
    const counts = {};
    [...selChars, ...(avatarCard ? [avatarCard] : [])].forEach(card => {
      const factions = Array.isArray(card?.faction) ? card.faction : (card?.faction ? [card.faction] : []);
      factions.forEach(name => { counts[name] = (counts[name] || 0) + 1; });
    });
    return Object.entries(counts).sort((left, right) => right[1] - left[1]);
  }, [selChars, avatarCard]);

  const GTI_CAP  = 450; 
  const charsDone = selChars.length === 5;
  const effsDone  = selEffs.length  === 2;
  
  const totalGTI  = selChars.reduce((s,c) => s+(c.gti||0), 0);
  const overCap   = charsDone && totalGTI > GTI_CAP;
  const ready     = charsDone && effsDone && !overCap && !!avatarCard; // FIX: Avatar ist jetzt zwingend!
  const handleConfirm = () => {
    if (!ready) return;
    onConfirm(selChars, selEffs);
  };

  const missingChars = Math.max(0, 5 - selChars.length);
  const missingEffs = Math.max(0, 2 - selEffs.length);
  const confirmDisabled = !ready || mySquadReady || (isCoop && isHost && !partnerReady);
  const readinessMessage = !avatarCard
    ? 'Agent fehlt'
    : overCap
      ? `GTI-Limit um ${totalGTI - GTI_CAP} überschritten`
      : missingChars > 0
        ? `${missingChars} ${missingChars === 1 ? 'Agent' : 'Agenten'} noch wählen`
        : missingEffs > 0
          ? `${missingEffs} ${missingEffs === 1 ? 'Taktik' : 'Taktiken'} noch wählen`
          : mySquadReady
            ? 'Bereit · warte auf Host'
            : isCoop && isHost && !partnerReady
              ? 'Loadout bereit · warte auf Gruppe'
              : 'Loadout vollständig';
  const confirmActionLabel = mySquadReady
    ? 'Bereit'
    : isCoop && !isHost
      ? 'Bereit melden'
      : setupMode
        ? 'Weiter'
        : confirmLabel || 'Run starten';

  return (
    <div className={`screen active loadout-screen${setupMode ? ' setup-mode ui-motion-panel' : ''}`}>
      <div className="loadout-shell">
        <header className="loadout-header">
          <div>
            <span>Run vorbereiten</span>
            <h1>Loadout</h1>
            {setupMode && <p>Wähle fünf Begleiter und zwei Taktiken. Das GTI-Limit gilt für die Begleiter.</p>}
          </div>
        </header>

        <div className="loadout-workspace">
          <aside className="loadout-roster" aria-label="Gewähltes Loadout">
            <section className="loadout-agent">
              <span>Agent</span>
              {avatarCard
                ? <FilledSlot card={avatarCard} locked />
                : <EmptySlot label="Agent fehlt" />}
            </section>

            <section className="loadout-roster__section">
              <header>
                <h2>Squad</h2>
                <span>{selChars.length}/5</span>
              </header>
              <div className="loadout-slots">
                {Array.from({ length: 5 }).map((_, index) => (
                  selChars[index]
                    ? <FilledSlot key={selChars[index].name} card={selChars[index]} onRemove={() => setSelChars(current => current.filter((_, itemIndex) => itemIndex !== index))} />
                    : <EmptySlot key={index} label="Freier Platz" onClick={() => setTab('chars')} />
                ))}
              </div>
            </section>

            <section className="loadout-roster__section">
              <header>
                <h2>Taktiken</h2>
                <span>{selEffs.length}/2</span>
              </header>
              <div className="loadout-slots">
                {Array.from({ length: 2 }).map((_, index) => (
                  selEffs[index]
                    ? <FilledSlot key={selEffs[index].name} card={selEffs[index]} onRemove={() => setSelEffs(current => current.filter((_, itemIndex) => itemIndex !== index))} />
                    : <EmptySlot key={index} label="Freier Platz" onClick={() => setTab('effs')} />
                ))}
              </div>
            </section>

            <section className={`loadout-budget${overCap ? ' is-over' : ''}`} style={{ '--budget-progress': `${Math.min(100, (totalGTI / GTI_CAP) * 100)}%` }}>
              <div>
                <span>GTI</span>
                <strong>{totalGTI} / {GTI_CAP}</strong>
                <Tooltip text="Das GTI-Limit gilt nur für die fünf Squad-Agenten. Dein eigener Agent und Taktiken zählen nicht mit.">
                  <Info size={14} aria-label="GTI erklären" />
                </Tooltip>
              </div>
              <i aria-hidden="true"><b /></i>
            </section>

            {factionProgress.length > 0 && (
              <section className="loadout-synergy">
                <header>
                  <span>Synergie</span>
                  <Tooltip text="Drei Karten derselben Fraktion aktivieren deren Bonus. Dein Agent zählt mit.">
                    <Info size={14} aria-label="Fraktionssynergie erklären" />
                  </Tooltip>
                </header>
                {factionProgress.slice(0, 2).map(([name, count]) => {
                  const effect = Object.entries(getFactionBuffs(name))
                    .map(([stat, value]) => `+${value} ${STAT_META[stat]?.short || stat}`)
                    .join(' und ');
                  return (
                    <Tooltip
                      key={name}
                      text={count >= 3 ? `${name} ist aktiv: ${effect}.` : `${3 - count} weitere ${name}-Karte aktiviert ${effect}.`}
                    >
                      <span className={count >= 3 ? 'is-active' : ''}>
                        <b>{name}</b>
                        <strong>{Math.min(count, 3)}/3</strong>
                      </span>
                    </Tooltip>
                  );
                })}
              </section>
            )}

            <Button className="loadout-suggest" variant="ghost" onClick={handleSuggest}>Vorschlag verwenden</Button>
          </aside>

          <main className="loadout-browser">
            <nav className="loadout-tabs" aria-label="Loadout-Inhalt">
              <button type="button" aria-current={tab === 'chars' ? 'page' : undefined} onClick={() => { playSound('click'); setTab('chars'); setStatFilter('ALL'); }}>
                Agenten <span>{selChars.length}/5</span>
              </button>
              <button type="button" aria-current={tab === 'effs' ? 'page' : undefined} onClick={() => { playSound('click'); setTab('effs'); setFactionFilter('ALL'); }}>
                Taktiken <span>{selEffs.length}/2</span>
              </button>
              <button type="button" aria-current={tab === 'presets' ? 'page' : undefined} onClick={() => { playSound('click'); setTab('presets'); }}>
                Presets
              </button>
            </nav>

            {tab !== 'presets' && (
              <div className="loadout-toolbar">
                <label className="loadout-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" aria-label="Karten suchen" placeholder={tab === 'chars' ? 'Agent suchen' : 'Taktik suchen'} value={search} onChange={event => setSearch(event.target.value)} />
                </label>

                {tab === 'chars' ? (
                  <>
                    <label className="loadout-filter">
                      <span>Fraktion</span>
                      <select value={factionFilter} onChange={event => { playSound('click'); setFactionFilter(event.target.value); }}>
                        <option value="ALL">Alle</option>
                        {availableFactions.map(faction => <option key={faction} value={faction}>{faction}</option>)}
                      </select>
                    </label>
                    <button type="button" className="loadout-sort" onClick={() => { playSound('click'); setGtiSort(current => current === 'desc' ? 'asc' : 'desc'); }} aria-label={gtiSort === 'desc' ? 'GTI absteigend sortiert' : 'GTI aufsteigend sortiert'}>
                      <ArrowDownUp size={15} />
                      GTI
                    </button>
                  </>
                ) : (
                  <label className="loadout-filter">
                    <span>Stat</span>
                    <select value={statFilter} onChange={event => { playSound('click'); setStatFilter(event.target.value); }}>
                      <option value="ALL">Alle</option>
                      {availableStats.map(stat => <option key={stat} value={stat}>{CAT_CONFIG[stat]?.name ?? stat}</option>)}
                    </select>
                  </label>
                )}
              </div>
            )}

            <div key={tab} className={`loadout-content ui-motion-panel${tab === 'presets' ? ' is-presets' : ''}`}>
              {tab === 'presets' ? (
                <div className="loadout-presets">
                  <div className="loadout-preset-create">
                    <input type="text" aria-label="Preset-Name" placeholder="Preset benennen" value={newPresetName} onChange={event => setNewPresetName(event.target.value)} />
                    <Button variant="secondary" onClick={handleSavePreset}>Speichern</Button>
                  </div>
                  {ghostPresets.length === 0 ? (
                    <p className="loadout-empty">Noch keine Presets gespeichert.</p>
                  ) : ghostPresets.map(preset => (
                    <div className="loadout-preset" key={preset.id}>
                      <div>
                        <strong>{preset.name}</strong>
                        <span>{preset.chars.length} Agenten · {preset.effs.length} Taktiken</span>
                      </div>
                      <div>
                        <button type="button" onClick={() => handleDeletePreset(preset.id)}>Löschen</button>
                        <Button variant="secondary" onClick={() => handleLoadPreset(preset)}>Laden</Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : tab === 'chars' ? (
                invChars.length === 0 ? (
                  <p className="loadout-empty">Keine Agenten gefunden.</p>
                ) : (() => {
                  const allSelected = [...selChars, ...(avatarCard ? [avatarCard] : [])];
                  const factionCounts = {};
                  allSelected.forEach(card => {
                    if (!card?.faction || card.type === 'effect') return;
                    const factions = Array.isArray(card.faction) ? card.faction : [card.faction];
                    factions.forEach(faction => {
                      const key = faction.trim().toUpperCase();
                      factionCounts[key] = (factionCounts[key] || 0) + 1;
                    });
                  });
                  const factionsWithHint = Object.keys(factionCounts).filter(faction => factionCounts[faction] >= 2);
                  return invChars.map((card, index) => {
                    const isSelected = selChars.some(selected => selected.name === card.name);
                    const isDisabled = !isSelected && (charsDone || totalGTI + (card.gti || 0) > GTI_CAP);
                    const cardFactions = Array.isArray(card.faction) ? card.faction : (card.faction ? [card.faction] : []);
                    const isHint = !isDisabled && cardFactions.some(faction => factionsWithHint.includes(faction.trim().toUpperCase()));
                    return (
                      <DraftCard
                        key={`char-${card.name}-${index}`}
                        card={card}
                        selected={isSelected}
                        disabled={isDisabled}
                        onToggle={() => toggleChar(card)}
                        activeFactions={activeFactions}
                        isSynergyHint={isHint}
                      />
                    );
                  });
                })()
              ) : invEffs.length === 0 ? (
                <p className="loadout-empty">Keine Taktiken gefunden.</p>
              ) : (() => {
                const activeKeywords = [...selChars, ...(avatarCard ? [avatarCard] : [])].flatMap(card => {
                  const factions = Array.isArray(card.faction) ? card.faction : (card.faction ? [card.faction] : []);
                  return [(card.name || '').toLowerCase(), ...factions.map(faction => faction.trim().toLowerCase()), (card.type || '').toLowerCase()].filter(Boolean);
                });
                return invEffs.map((card, index) => {
                  const isSelected = selEffs.some(selected => selected.name === card.name);
                  const isDisabled = !isSelected && effsDone;
                  const rawSynergy = Array.isArray(card.syn) ? card.syn.join(', ') : (card.syn || '');
                  const synergyParts = rawSynergy.split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
                  const isEffectHint = !isDisabled && synergyParts.length > 0 && activeKeywords.some(keyword =>
                    synergyParts.some(part => keyword.includes(part) || part.includes(keyword))
                  );
                  return (
                    <DraftCard
                      key={`eff-${card.name}-${index}`}
                      card={card}
                      selected={isSelected}
                      disabled={isDisabled}
                      onToggle={() => toggleEff(card)}
                      isEffectSynergyHint={isEffectHint}
                    />
                  );
                });
              })()}
            </div>
          </main>
        </div>

        <footer className="loadout-footer">
          {setupMode && <Button variant="ghost" onClick={onBack}>Zurück zum Agenten</Button>}
          {setupMode && charsDone && !effsDone && <Button variant="secondary" onClick={() => setTab('effs')}>Taktiken wählen</Button>}
          <span className={ready ? 'is-ready' : ''} aria-live="polite">
            {ready && <Check size={15} aria-hidden="true" />}
            {readinessMessage}
          </span>
          <Button variant="primary" disabled={confirmDisabled} onClick={handleConfirm}>
            {confirmActionLabel}
          </Button>
        </footer>
      </div>
    </div>
  );
}
