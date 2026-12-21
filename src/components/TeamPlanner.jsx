import { useEffect, useMemo, useState } from 'react';
import cardsData from '../data/cards.json';
import { hasEffectSynergy } from '../logic/combatEngine.js';
import { getCardImageName } from '../logic/imageNames.js';
import {
  TEAM_CHARACTER_SLOTS,
  TEAM_TACTIC_SLOTS,
  createDefaultTeamPlan,
  getTeamPlanCardKey,
  loadTeamPlan,
  loadTeamPlanPresets,
  saveTeamPlan,
  saveTeamPlanPresets,
} from '../logic/teamPlan.js';
import './TeamPlanner.css';

const STAT_ROWS = [
  ['tech', 'TECH'],
  ['capital', 'KAPITAL'],
  ['influence', 'EINFLUSS'],
  ['intrigue', 'INTRIGE'],
  ['sabotage', 'SABOTAGE'],
  ['force', 'GEWALT'],
];

const isTactic = card => card?.type === 'effect' || card?.buff !== undefined;

function getFactions(card) {
  const raw = Array.isArray(card?.faction) ? card.faction : String(card?.faction || '').split(',');
  return raw.map(name => String(name).trim()).filter(Boolean);
}

function CardPortrait({ card, className = '', loading = 'lazy', fetchPriority = 'low' }) {
  const imageName = card?.customArt || card?.photo;
  const [fallback, setFallback] = useState({ source: '', index: 0 });
  const extensions = ['png', 'jpg', 'jpeg', 'webp'];

  if (imageName) {
    return <img className={className} src={imageName} alt="" loading={loading} decoding="async" fetchPriority={fetchPriority} />;
  }

  const safeName = getCardImageName(card);
  const folder = isTactic(card) ? 'effects/' : '';
  const extensionIndex = fallback.source === safeName ? fallback.index : 0;
  const path = `./photos/${folder}${safeName}.${extensions[extensionIndex]}`;

  return (
    <img
      className={className}
      src={path}
      alt=""
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      onError={() => setFallback(previous => ({
        source: safeName,
        index: Math.min(previous.source === safeName ? previous.index + 1 : 1, extensions.length - 1),
      }))}
    />
  );
}

function getCardLabel(card) {
  return card?.name || card?.title || 'Unbekannte Karte';
}

export default function TeamPlanner({ run, avatarCard, onClose, onSaved }) {
  const [plan, setPlan] = useState(() => loadTeamPlan(run, avatarCard));
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('agents');
  const [draggedCard, setDraggedCard] = useState(null);
  const [presets, setPresets] = useState(() => loadTeamPlanPresets());
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [presetName, setPresetName] = useState('Neuer Teamplan');
  const [notice, setNotice] = useState('');
  const [storageFailed, setStorageFailed] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = event => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [run, avatarCard, onClose]);

  const catalog = useMemo(() => {
    const deck = run?.runDeck || {};
    const cards = [
      ...(cardsData.characters || []),
      ...(cardsData.effects || []),
      ...(deck.chars || []),
      ...(deck.effs || []),
    ].filter(card => card && card.id !== 'avatar' && card.sp === undefined && card.name !== avatarCard?.name);
    const byKey = new Map();
    for (const card of cards) byKey.set(getTeamPlanCardKey(card), card);
    return [...byKey.entries()].map(([key, card]) => ({ key, card }));
  }, [run?.runDeck, avatarCard?.name]);

  const cardByKey = useMemo(() => new Map(catalog.map(entry => [entry.key, entry.card])), [catalog]);
  const plannedCharacters = plan.characterKeys.map(key => cardByKey.get(key)).filter(Boolean);
  const plannedTactics = plan.tacticKeys.map(key => cardByKey.get(key)).filter(Boolean);
  const allTeamCharacters = [avatarCard, ...plannedCharacters].filter(Boolean);
  const teamGti = plannedCharacters.reduce((total, card) => total + (Number(card.gti) || 0), 0);

  const factionCountMap = new Map();
  for (const card of allTeamCharacters) {
    for (const faction of getFactions(card)) factionCountMap.set(faction, (factionCountMap.get(faction) || 0) + 1);
  }
  const factionCounts = [...factionCountMap.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));

  const statAverages = STAT_ROWS.map(([stat]) => {
    const values = allTeamCharacters.map(card => Number(card?.stats?.[stat] ?? card?.gameStats?.[stat]) || 0).filter(Boolean);
    return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  });
  const linkedTactics = plannedTactics.filter(tactic => allTeamCharacters.some(card => hasEffectSynergy(tactic, card))).length;

  const persistPlan = nextPlan => {
    const saved = saveTeamPlan(run?.seed, nextPlan);
    setPlan(nextPlan);
    setStorageFailed(!saved);
    setNotice(saved ? 'TEAMPLAN GESPEICHERT' : 'SPEICHERN IM BROWSER NICHT VERFÜGBAR');
    if (saved) onSaved?.(nextPlan);
  };

  const loadPreset = () => {
    const preset = presets.find(item => item.id === selectedPresetId);
    if (!preset) return;
    setPresetName(preset.name);
    persistPlan({ active: true, characterKeys: preset.characterKeys, tacticKeys: preset.tacticKeys });
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) {
      setNotice('GIB DEM TEAMPLAN EINEN NAMEN');
      return;
    }
    const id = selectedPresetId || `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const nextPreset = {
      id,
      name,
      characterKeys: plan.characterKeys,
      tacticKeys: plan.tacticKeys,
      updatedAt: Date.now(),
    };
    const nextPresets = [nextPreset, ...presets.filter(item => item.id !== id)];
    if (!saveTeamPlanPresets(nextPresets)) {
      setStorageFailed(true);
      setNotice('TEAMPLAN-VORLAGE KONNTE NICHT GESPEICHERT WERDEN');
      return;
    }
    setPresets(nextPresets);
    setSelectedPresetId(id);
    setStorageFailed(false);
    setNotice('TEAMPLAN-VORLAGE GESPEICHERT');
  };

  const snapshotRunDeck = () => {
    const snapshot = createDefaultTeamPlan(run, avatarCard);
    snapshot.active = plan.active;
    persistPlan(snapshot);
    setSelectedPresetId('');
    setPresetName('Neuer Teamplan');
  };

  const updateSlot = (type, index, card) => {
    const key = getTeamPlanCardKey(card);
    if (!key) return;
    const field = type === 'agents' ? 'characterKeys' : 'tacticKeys';
    const limit = type === 'agents' ? TEAM_CHARACTER_SLOTS : TEAM_TACTIC_SLOTS;
    const current = [...(plan[field] || [])];
    const existingIndex = current.indexOf(key);
    if (index === null) {
      if (existingIndex >= 0) return;
      if (current.length >= limit) {
        setNotice(type === 'agents' ? 'ALLE AGENT-SLOTS SIND BELEGT' : 'BEIDE TAKTIK-SLOTS SIND BELEGT');
        return;
      }
      current.push(key);
    } else {
      if (existingIndex >= 0 && existingIndex !== index) current[existingIndex] = current[index] || '';
      current[index] = key;
    }
    persistPlan({ ...plan, active: true, [field]: current.filter(Boolean).slice(0, limit) });
  };

  const removeSlot = (type, index) => {
    const field = type === 'agents' ? 'characterKeys' : 'tacticKeys';
    const next = [...(plan[field] || [])];
    next.splice(index, 1);
    persistPlan({ ...plan, [field]: next });
  };

  const toggleActive = () => persistPlan({ ...plan, active: !plan.active });

  const filteredCards = catalog.filter(({ card }) => {
    if (tab === 'agents' && isTactic(card)) return false;
    if (tab === 'tactics' && !isTactic(card)) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [card.name, card.title, ...getFactions(card)].some(value => String(value || '').toLowerCase().includes(query));
  });

  const renderSlot = (type, index, key) => {
    const card = key ? cardByKey.get(key) : null;
    const label = type === 'agents' ? `AGENT ${index + 1}` : `TAKTIK ${index + 1}`;
    return (
      <div
        key={`${type}-${index}`}
        className={`team-planner__slot${card ? ' is-filled' : ''}`}
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault();
          if (draggedCard && draggedCard.type === type) updateSlot(type, index, draggedCard.card);
          setDraggedCard(null);
        }}
        aria-label={card ? `${label}: ${card.name}` : `${label}: leer`}
      >
        <span className="team-planner__slot-index">{label}</span>
        {card ? (
          <>
            <CardPortrait card={card} className={`team-planner__slot-art${isTactic(card) ? ' is-tactic' : ' is-agent'}`} loading="eager" fetchPriority="high" />
            <span className="team-planner__slot-name" title={card.title || card.name}>{getCardLabel(card)}</span>
            <button type="button" className="team-planner__remove" onClick={() => removeSlot(type, index)} aria-label={`${card.name} aus dem Plan entfernen`}>×</button>
          </>
        ) : (
          <span className="team-planner__empty-mark">＋</span>
        )}
      </div>
    );
  };

  return (
    <div className="team-planner-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="team-planner" role="dialog" aria-modal="true" aria-labelledby="team-planner-title">
        <header className="team-planner__header">
          <div>
            <span className="team-planner__eyebrow">RUN-LOADOUT // SEKTOREINSATZ</span>
            <h1 id="team-planner-title">TEAM PLANNER</h1>
          </div>
          <div className="team-planner__header-actions">
            <button
              type="button"
              className={`team-planner__active-toggle${plan.active ? ' is-active' : ''}`}
              aria-pressed={plan.active}
              onClick={toggleActive}
            >
              <span className="team-planner__toggle-dot" />
              {plan.active ? 'PLAN AKTIV' : 'PLAN PAUSIERT'}
            </button>
            <button type="button" className="team-planner__close" onClick={onClose} aria-label="Team Planner schließen">×</button>
          </div>
        </header>

        <div className="team-planner__content">
          <section className="team-planner__board" aria-label="Aktives Team">
            <div className="team-planner__shadow-agent">
              <div className="team-planner__shadow-art-wrap">
                <CardPortrait card={avatarCard} className="team-planner__shadow-art" loading="eager" fetchPriority="high" />
                <span className="team-planner__lock">FIX</span>
              </div>
              <div className="team-planner__shadow-copy">
                <span className="team-planner__section-kicker">PILOT // IMMER DABEI</span>
                <strong>SHADOW AGENT</strong>
                <span>{avatarCard?.name || 'Dein Agent'}</span>
                <small>GTI {avatarCard?.gti ?? '—'} <i>·</i> SP {avatarCard?.sp ?? 0}</small>
              </div>
            </div>

            <div className="team-planner__preset-bar" aria-label="Gespeicherte Teampläne">
              <div className="team-planner__preset-load">
                <select
                  value={selectedPresetId}
                  onChange={event => {
                    const id = event.target.value;
                    setSelectedPresetId(id);
                    const preset = presets.find(item => item.id === id);
                    if (preset) setPresetName(preset.name);
                  }}
                  aria-label="Gespeicherte Teamplan-Vorlage auswählen"
                >
                  <option value="">TEAMPLAN-VORLAGEN ({presets.length})</option>
                  {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
                </select>
                <button type="button" onClick={loadPreset} disabled={!selectedPresetId}>LADEN</button>
              </div>
              <div className="team-planner__preset-save">
                <input value={presetName} onChange={event => setPresetName(event.target.value)} maxLength={40} aria-label="Name des Teamplans" />
                <button type="button" onClick={savePreset}>SPEICHERN</button>
              </div>
              <button type="button" className="team-planner__snapshot" onClick={snapshotRunDeck}>↻ SNAPSHOT AUS RUN-TEAM</button>
            </div>

            <div className="team-planner__section-head">
              <div>
                <span className="team-planner__section-kicker">OPERATIVE EINHEIT</span>
                <h2>AGENTS <small>{plan.characterKeys.length}/{TEAM_CHARACTER_SLOTS}</small></h2>
              </div>
              <span className="team-planner__gti">TEAM GTI <b>{teamGti}</b><small> / 450</small></span>
            </div>
            <div className="team-planner__agent-slots">
              {Array.from({ length: TEAM_CHARACTER_SLOTS }, (_, index) => renderSlot('agents', index, plan.characterKeys[index]))}
            </div>

            <div className="team-planner__section-head team-planner__section-head--tactics">
              <div>
                <span className="team-planner__section-kicker">SUPPORT-SLOTS</span>
                <h2>TAKTIKEN <small>{plan.tacticKeys.length}/{TEAM_TACTIC_SLOTS}</small></h2>
              </div>
              <span className="team-planner__link-count">SYN-LINKS <b>{linkedTactics}/{plannedTactics.length || 0}</b></span>
            </div>
            <div className="team-planner__tactic-slots">
              {Array.from({ length: TEAM_TACTIC_SLOTS }, (_, index) => renderSlot('tactics', index, plan.tacticKeys[index]))}
            </div>
            <p className="team-planner__hint">Karte antippen für den nächsten freien Slot oder auf einen Slot ziehen.</p>
          </section>

          <aside className="team-planner__inspector" aria-label="Teamprofil">
            <section>
              <span className="team-planner__section-kicker">TEAMPROFIL</span>
              <h2>STAT-ABDECKUNG</h2>
              <div className="team-planner__stats">
                {STAT_ROWS.map(([stat, label], index) => (
                  <div className="team-planner__stat" key={stat}>
                    <span>{label}</span>
                    <div className="team-planner__stat-track"><i style={{ width: `${Math.min(100, statAverages[index])}%` }} /></div>
                    <b>{statAverages[index]}</b>
                  </div>
                ))}
              </div>
            </section>
            <section className="team-planner__factions">
              <span className="team-planner__section-kicker">FRAKTIONS-SYNERGIE</span>
              <h2>3 AGENTS AKTIVIEREN</h2>
              {factionCounts.length ? factionCounts.map(([name, count]) => (
                <div className={`team-planner__faction${count >= 3 ? ' is-active' : ''}`} key={name}>
                  <span>{name}</span><b>{Math.min(count, 3)}/3</b>
                </div>
              )) : <p className="team-planner__empty-note">Füge Agents hinzu, um Fraktionen zu prüfen.</p>}
            </section>
            {notice && <div className={`team-planner__notice${storageFailed ? ' is-error' : ''}`} role="status">{notice}</div>}
          </aside>

          <section className="team-planner__catalog" aria-label="Kartenkatalog">
            <header className="team-planner__catalog-head">
              <div>
                <span className="team-planner__section-kicker">KARTENKATALOG</span>
                <h2>TEAM ZUSAMMENSTELLEN</h2>
              </div>
              <label className="team-planner__search">
                <span>⌕</span>
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Name oder Fraktion" aria-label="Karten suchen" />
              </label>
            </header>
            <div className="team-planner__tabs" role="tablist" aria-label="Kartentyp">
              <button type="button" role="tab" aria-selected={tab === 'agents'} className={tab === 'agents' ? 'is-selected' : ''} onClick={() => setTab('agents')}>AGENTS <span>{cardsData.characters?.length || 0}</span></button>
              <button type="button" role="tab" aria-selected={tab === 'tactics'} className={tab === 'tactics' ? 'is-selected' : ''} onClick={() => setTab('tactics')}>TAKTIKEN <span>{cardsData.effects?.length || 0}</span></button>
            </div>
            <div className="team-planner__catalog-grid">
              {filteredCards.map(({ key, card }) => {
                const selected = (isTactic(card) ? plan.tacticKeys : plan.characterKeys).includes(key);
                const current = (run?.runDeck?.chars || []).some(item => getTeamPlanCardKey(item) === key)
                  || (run?.runDeck?.effs || []).some(item => getTeamPlanCardKey(item) === key);
                return (
                  <button
                    type="button"
                    key={key}
                    className={`team-planner__catalog-card${selected ? ' is-selected' : ''}`}
                    draggable={!selected}
                    onDragStart={() => setDraggedCard({ card, type: isTactic(card) ? 'tactics' : 'agents' })}
                    onDragEnd={() => setDraggedCard(null)}
                    onClick={() => updateSlot(isTactic(card) ? 'tactics' : 'agents', null, card)}
                    aria-pressed={selected}
                    title={selected ? `${card.name} ist bereits im Teamplan` : `Zu ${isTactic(card) ? 'Taktiken' : 'Agents'} hinzufügen`}
                  >
                    <CardPortrait card={card} className="team-planner__catalog-art" />
                    <span className="team-planner__catalog-copy">
                      <strong>{card.name}</strong>
                      <small>{card.title || (isTactic(card) ? card.stat || 'TAKTIK' : card.type || 'AGENT')}</small>
                    </span>
                    <span className={`team-planner__catalog-state${selected ? ' is-selected' : ''}`}>{selected ? '✓' : current ? 'RUN' : '+'}</span>
                  </button>
                );
              })}
              {!filteredCards.length && <p className="team-planner__no-results">Keine Karten für diese Suche gefunden.</p>}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
