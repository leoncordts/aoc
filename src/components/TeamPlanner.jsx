import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, CircuitBoard, Filter, LockKeyhole, Pencil, Plus, Search, Users, X } from 'lucide-react';
import { TeamPlanIcon } from './TeamPlanMark';
import TeamLibraryView from './TeamLibraryView';
import cardsData from '../data/cards.json';
import { getFactionBuffs, getTacticStat, hasEffectSynergy } from '../logic/combatEngine.js';
import { getCardImageName } from '../logic/imageNames.js';
import { formatApexYears } from '../logic/apexDisplay.js';
import { STAT_META } from '../logic/gameTerms.js';
import { getFactionIcon, getFactionColor } from './Card';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import {
  TEAM_CHARACTER_SLOTS, TEAM_TACTIC_SLOTS, createDefaultTeamPlan, getTeamPlanCardKey,
  activeTeamPlan, isShadowAgentCard, loadTeamLibrary, saveTeamLibrary, TEAM_LIBRARY_KEY,
} from '../logic/teamPlan.js';
import './TeamPlanner.css';

const GALLERY_GAP = 10;
const isTactic = card => card?.type === 'effect' || card?.buff !== undefined;
const cardName = card => formatApexYears(card?.name || card?.title || 'Shadow Agent');
const getFactions = card => [...new Set((Array.isArray(card?.faction) ? card.faction : String(card?.faction || '').split(','))
  .map(value => value.trim().toUpperCase()).filter(Boolean))];
const humanName = name => name.toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
const planField = type => type === 'agents' ? 'characterKeys' : 'tacticKeys';
const slotLimit = type => type === 'agents' ? TEAM_CHARACTER_SLOTS : TEAM_TACTIC_SLOTS;

function portraitUrl(card) {
  const custom = card?.customArt || card?.photo;
  if (custom) {
    const localAvatar = String(custom).match(/^(?:\.\/)?photos\/avatars\/([\w-]+)\.(?:png|jpe?g|webp)$/i);
    return localAvatar ? import.meta.env.BASE_URL + 'planner-art/avatars/' + localAvatar[1].toLowerCase() + '.webp' : custom;
  }
  if (!card || isShadowAgentCard(card)) return import.meta.env.BASE_URL + 'planner-art/avatars/avatar1.webp';
  return import.meta.env.BASE_URL + 'planner-art/' + (isTactic(card) ? 'effects/' : '') + getCardImageName(card) + '.webp';
}

function FactionIcon({ name }) {
  return <span className="tp-emblem" style={{ '--faction': getFactionColor(name) }} aria-label={humanName(name)} title={humanName(name)}>{getFactionIcon(name)}</span>;
}

const Artwork = memo(function Artwork({ card, eager = false }) {
  const url = portraitUrl(card);
  const [failedUrl, setFailedUrl] = useState('');
  const factions = getFactions(card);
  const stat = isTactic(card) && STAT_META[getTacticStat(card)];
  return <>
    {failedUrl !== url
      ? <img src={url} alt="" draggable={false} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedUrl(url)} />
      : <span className="tp-placeholder"><Users size={32} /></span>}
    <span className="tp-emblems">
      {factions.map(name => <FactionIcon key={name} name={name} />)}
      {stat && <span className="tp-emblem" title={stat.label} aria-label={stat.label}>{stat.icon}</span>}
    </span>
  </>;
});

function Catalog({ catalog, plan, onPick, faction, onFaction, tab, onTab, pending }) {
  const [search, setSearch] = useState('');
  const grid = useRef(null);
  const [viewport, setViewport] = useState({ width: 360, height: 600 });
  const [firstRow, setFirstRow] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setViewport({ width, height });
    });
    observer.observe(grid.current);
    return () => observer.disconnect();
  }, []);
  const eligible = useMemo(() => catalog.filter(entry => entry.type === tab), [catalog, tab]);
  const factions = useMemo(() => [...new Set(catalog.flatMap(entry => entry.factions))].sort(), [catalog]);
  const results = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return eligible.filter(entry => (!query || entry.search.includes(query)) && (tab !== 'agents' || !faction || entry.factions.includes(faction)));
  }, [eligible, search, faction, tab]);
  const columns = Math.max(1, Math.floor((viewport.width + GALLERY_GAP) / (112 + GALLERY_GAP)));
  const tileWidth = (viewport.width - (columns - 1) * GALLERY_GAP) / columns;
  const rowHeight = Math.round(tileWidth + 44) + GALLERY_GAP;
  const rows = Math.ceil(results.length / columns);
  const visibleRows = Math.ceil(viewport.height / rowHeight);
  const start = Math.max(0, Math.min(firstRow, rows - visibleRows) - 2);
  const end = Math.min(rows, start + visibleRows + 5);
  const resetScroll = () => { grid.current.scrollTop = 0; setFirstRow(0); };
  return <aside className="tp-catalog" aria-label="Kartenkatalog">
    <div className="tp-heading"><h2>Katalog</h2><span>{results.length} Karten</span></div>
    <div className="tp-tabs" aria-label="Kartentyp">
      {['agents', 'tactics'].map(type => <button key={type} aria-pressed={tab === type} onClick={() => { onTab(type); resetScroll(); }}>{type === 'agents' ? 'Agents' : 'Taktiken'}</button>)}
    </div>
    <div className="tp-filters">
      <label><Search size={16}/><input aria-label="Karten suchen" placeholder="Karte suchen" value={search} onChange={event => { setSearch(event.target.value); resetScroll(); }}/></label>
      {tab === 'agents' && <label><Filter size={15}/><select aria-label="Fraktion filtern" value={faction} onChange={event => { onFaction(event.target.value); resetScroll(); }}>
        <option value="">Alle Fraktionen</option>{factions.map(name => <option key={name} value={name}>{humanName(name)}</option>)}
      </select></label>}
    </div>
    <div className="tp-gallery" ref={grid} onScroll={event => setFirstRow(Math.floor(event.currentTarget.scrollTop / rowHeight))}>
      <div style={{ position: 'relative', height: Math.max(0, rows * rowHeight - GALLERY_GAP) }}>
      <div className="tp-gallery-rows" style={{ top: start * rowHeight, gap: GALLERY_GAP,
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: rowHeight - GALLERY_GAP }}>
      {results.slice(start * columns, end * columns).map(({ key, card, inRun }) => {
        const selected = plan[planField(tab)].includes(key);
        return <button className="tp-tile tp-choice" key={key} aria-pressed={selected} aria-label={cardName(card)} data-pending={pending === key || undefined}
          draggable={!selected} onDragStart={event => { event.dataTransfer.setData('text/aoc-plan-card', key); event.dataTransfer.effectAllowed = 'copy'; }}
          onClick={() => onPick(tab, key)}>
          <span className="tp-art"><Artwork card={card} />
            {selected ? <span className="tp-check" title="Im Plan"><Check size={16}/></span> : inRun && <small className="tp-run">Run</small>}
          </span>
          <strong>{cardName(card)}</strong>
        </button>;
      })}
      </div></div>
      {!results.length && <p>Keine passenden Karten gefunden.</p>}
    </div>
  </aside>;
}

function factionProgress(cards, augments) {
  const counts = new Map();
  for (const card of cards) for (const name of getFactions(card)) counts.set(name, (counts.get(name) || 0) + 1);
  const modules = new Set((augments || []).filter(item => item.type === 'synergy' && item.faction).map(item => item.faction.trim().toUpperCase()));
  return [...new Set([...counts.keys(), ...modules])].map(name => {
    const count = counts.get(name) || 0;
    const boosted = modules.has(name);
    return { name, count, boosted, active: boosted || count >= 3 };
  }).sort((a, b) => Number(b.active) - Number(a.active) || b.count - a.count || a.name.localeCompare(b.name));
}

export default function TeamPlanner({ run, avatarCard, onClose, onSaved }) {
  const avatar = avatarCard || run?.runDeck?.chars?.find(card => isShadowAgentCard(card));
  const [library, setLibrary] = useState(() => loadTeamLibrary(run, avatar));
  const [editingId, setEditingId] = useState(null);
  const plan = library.teams.find(item => item.id === editingId);
  const activeId = library.activeByRun[run.seed];
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState('');
  const [tab, setTab] = useState('agents');
  const [faction, setFaction] = useState('');
  const [view, setView] = useState('team');
  const dialog = useFocusTrap(true, onClose);
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [editingId]);
  useEffect(() => {
    function sync(event) {
      if (event.key !== TEAM_LIBRARY_KEY) return;
      const current = loadTeamLibrary(run, avatar);
      setLibrary(current);
      onSaved?.(activeTeamPlan(current, run.seed));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [run, avatar, onSaved]);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);

  const runCharacters = run.runDeck?.chars;
  const runTactics = run.runDeck?.effs;
  const catalog = useMemo(() => {
    const runCards = [...(runCharacters || []), ...(runTactics || [])].filter(Boolean);
    const inRun = new Set(runCards.map(getTeamPlanCardKey));
    const entries = new Map();
    for (const card of [...cardsData.characters, ...cardsData.effects, ...runCards]) {
      if (isShadowAgentCard(card, avatar)) continue;
      const key = getTeamPlanCardKey(card);
      const factions = getFactions(card);
      entries.set(key, { key, card, factions, type: isTactic(card) ? 'tactics' : 'agents', inRun: inRun.has(key),
        search: [cardName(card), card.name, card.title, ...factions].join(' ').toLocaleLowerCase() });
    }
    return [...entries.values()];
  }, [runCharacters, runTactics, avatar]);
  const byKey = useMemo(() => new Map(catalog.map(entry => [entry.key, entry])), [catalog]);
  const characters = (plan?.characterKeys || []).map(key => byKey.get(key)?.card).filter(Boolean);
  const team = [avatar, ...characters].filter(Boolean);
  const traits = factionProgress(team, run?.augments);
  const tactics = (plan?.tacticKeys || []).map(key => byKey.get(key)?.card).filter(Boolean);
  const linked = tactics.filter(tactic => team.some(card => hasEffectSynergy(tactic, card))).length;

  function commit(change) {
    const current = loadTeamLibrary(run, avatar);
    const next = change(current);
    if (!saveTeamLibrary(next)) {
      setNotice('Der Browser konnte die Änderung nicht speichern.');
      return false;
    }
    setLibrary(next);
    onSaved?.(activeTeamPlan(next, run.seed));
    setNotice('');
    return true;
  }
  function updateTeam(id, changes) {
    return commit(current => ({
      ...current, teams: current.teams.map(item => item.id === id ? { ...item, ...changes } : item),
    }));
  }
  function openTeam(id) {
    updateTeam(id, { updatedAt: Date.now() });
    setEditingId(id);
    setTab('agents'); setFaction(''); setView('team'); setPending('');
  }
  function createTeam(roster = {}, baseName = 'Neues Team') {
    let name = baseName;
    for (let suffix = 2; library.teams.some(team => team.name === name); suffix++) {
      name = baseName.slice(0, 38 - String(suffix).length) + ' ' + suffix;
    }
    const id = globalThis.crypto?.randomUUID?.() || 'plan-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    const team = { id, name, characterKeys: roster.characterKeys || [],
      tacticKeys: roster.tacticKeys || [], updatedAt: Date.now() };
    if (commit(current => ({ ...current, teams: [team, ...current.teams] }))) {
      setEditingId(team.id);
      setTab('agents'); setFaction(''); setView('team'); setPending('');
    }
  }
  function toggleTeam(id) {
    commit(current => ({ ...current, activeByRun: { ...current.activeByRun,
      [run.seed]: current.activeByRun[run.seed] === id ? null : id } }));
  }
  function deleteTeam(id) {
    return commit(current => ({
      teams: current.teams.filter(item => item.id !== id),
      activeByRun: Object.fromEntries(Object.entries(current.activeByRun).map(([seed, selected]) => [seed, selected === id ? null : selected])),
    }));
  }
  function persist(changes) {
    setPending('');
    updateTeam(editingId, changes);
  }
  function place(type, key, index) {
    if (byKey.get(key)?.type !== type) return;
    const field = planField(type);
    const keys = [...plan[field]];
    if (keys.includes(key)) return;
    if (index == null && keys.length >= slotLimit(type)) {
      setPending(key);
      setView('team');
      return;
    }
    keys[Math.min(index ?? keys.length, keys.length)] = key;
    persist({ [field]: keys });
  }
  function remove(type, index) {
    const field = planField(type);
    persist({ [field]: plan[field].filter((_, i) => i !== index) });
  }
  function slots(type) {
    const replacing = byKey.get(pending)?.type === type;
    return Array.from({ length: slotLimit(type) }, (_, index) => {
      const card = byKey.get(plan[planField(type)][index])?.card;
      const label = (type === 'agents' ? 'Agent ' : 'Taktik ') + (index + 1);
      return <div key={index} className={'tp-tile tp-slot' + (card ? '' : ' is-empty')} data-replacing={replacing || undefined}
        onDragOver={event => { if (event.dataTransfer.types.includes('text/aoc-plan-card')) event.preventDefault(); }}
        onDrop={event => { event.preventDefault(); place(type, event.dataTransfer.getData('text/aoc-plan-card'), index); }}>
        <div className="tp-art">{card ? <Artwork card={card} eager/> : <span className="tp-placeholder"><Plus size={24}/></span>}</div>
        <strong>{card ? cardName(card) : label}</strong>
        {replacing
          ? <button className="tp-replace" aria-label={label + ' ersetzen'} onClick={() => place(type, pending, index)}>Ersetzen</button>
          : card ? <button className="tp-remove" aria-label={cardName(card) + ' entfernen'} onClick={() => remove(type, index)}><X size={15}/></button>
          : <button className="tp-add" aria-label={label + ' hinzufügen'} onClick={() => { setView('catalog'); setTab(type); dialog.current?.querySelector('.tp-filters input')?.focus(); }}/>}
      </div>;
    });
  }

  return createPortal(<div className="team-planner-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="team-planner" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="team-planner-title" data-view={view}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault(); event.stopPropagation();
          if (plan) {
            if (event.target instanceof HTMLInputElement) event.target.blur();
            setEditingId(null);
          } else onClose();
        }
        if (event.code === 'Space') event.stopPropagation();
      }}>
      <header className="tp-header"><div>
        {plan ? <button className="tp-close" aria-label="Zurück zu Meine Teams" onClick={() => setEditingId(null)}><ArrowLeft size={20}/></button> : <TeamPlanIcon />}
        <h1 id="team-planner-title" ref={heading} tabIndex={-1}>{plan ? 'Team Planner' : 'Meine Teams'}</h1></div>
        <div>{plan && <button className="tp-toggle" aria-pressed={plan.id === activeId} onClick={() => toggleTeam(plan.id)}><i/>{plan.id === activeId ? 'Im Run aktiv' : 'Aktivieren'}</button>}
        <button className="tp-close" aria-label="Team Planner schließen" onClick={onClose}><X size={22}/></button></div>
      </header>
      {notice && <p className="tp-storage-error" role="alert">{notice}</p>}
      {!plan ? <TeamLibraryView teams={library.teams} activeId={activeId} avatar={avatar} byKey={byKey} portraitUrl={portraitUrl}
        onOpen={openTeam} onCreate={createTeam} onToggle={toggleTeam} onDelete={deleteTeam}
        onSnapshot={() => createTeam(createDefaultTeamPlan(run, avatar), 'Run-Team')} /> : <>
      <div className="tp-mobile-nav">{[['team', 'Mein Team'], ['catalog', 'Katalog']].map(([key, label]) => <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>)}</div>
      <div className="tp-layout">
        <Catalog key={faction + tab} catalog={catalog} plan={plan} tab={tab} onTab={setTab} faction={faction} onFaction={setFaction} pending={pending} onPick={place}/>
        <section className="tp-board" aria-label="Team-Aufstellung">
          <label className="tp-team-name"><Pencil size={17} aria-hidden="true"/>
            <input key={plan.id} aria-label="Teamname" defaultValue={plan.name} maxLength={40}
              onBlur={event => {
                const name = event.target.value.trim() || plan.name;
                event.target.value = name;
                if (name !== plan.name) updateTeam(plan.id, { name });
              }}
              onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
          </label>
          <div className="tp-heading"><h2>Fraktionen</h2><span>{traits.filter(item => item.active).length} aktiv</span></div>
          <div className="tp-traits">
            {traits.map(({ name, count, boosted, active }) => <button key={name} className="tp-trait" data-active={active || undefined}
              title={(boosted ? 'Durch Run-Modul aktiviert · ' : '') + Object.entries(getFactionBuffs(name)).map(([stat, value]) => '+' + value + ' ' + STAT_META[stat].label).join(' · ')}
              onClick={() => { setTab('agents'); setFaction(faction === name ? '' : name); setView('catalog'); }}>
              <FactionIcon name={name}/><b>{humanName(name)}</b><i>{count}/3</i>{boosted && <CircuitBoard size={14} aria-label="Durch Run-Modul aktiviert"/>}
            </button>)}
            {!traits.length && <span>Plane einen Agenten, um Fraktionen aufzubauen.</span>}
          </div>
          <div className="tp-heading"><h2>Agents <small>{characters.length} / 5</small></h2><span>Team-GTI <b>{characters.reduce((sum, card) => sum + (Number(card.gti) || 0), 0)}</b> / 450</span></div>
          {pending && <div className="tp-pending" role="status">Für {cardName(byKey.get(pending)?.card)} einen Slot wählen. <button onClick={() => setPending('')}>Abbrechen</button></div>}
          <div className="tp-agents">
            <div className="tp-tile tp-pilot"><div className="tp-art"><Artwork card={avatar} eager/><span className="tp-lock" title="Immer im Team"><LockKeyhole size={15}/></span>
              <small>Shadow Agent</small></div><strong>{cardName(avatar)}</strong></div>
            {slots('agents')}
          </div>
          <section className="tp-support"><div className="tp-heading"><h2>Taktiken <small>{tactics.length} / 2</small></h2><span title="Taktiken mit einem passenden Agenten">{linked} verknüpft</span></div>
              <div className="tp-tactics">{slots('tactics')}</div>
          </section>
          <details className="tp-details"><summary>Teamwerte</summary><div className="tp-stats">
            {Object.entries(STAT_META).map(([key, stat]) => {
              const values = team.map(card => Number(card.stats?.[key] ?? card.gameStats?.[key])).filter(Number.isFinite);
              const average = values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length) : 0;
              return <div key={key}><span>{stat.label}</span><meter min="0" max="100" value={average}/><b>{average}</b></div>;
            })}
          </div></details>
        </section>
      </div>
      </>}
    </section>
  </div>, document.body);
}
