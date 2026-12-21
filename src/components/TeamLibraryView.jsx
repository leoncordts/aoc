import { useState } from 'react';
import { ArrowRight, ClipboardPaste, Ellipsis, LockKeyhole, Plus } from 'lucide-react';
import { TEAM_CHARACTER_SLOTS, TEAM_TACTIC_SLOTS } from '../logic/teamPlan.js';

function shareCode(team) {
  return JSON.stringify({ aocTeam: 1, name: team.name, characterKeys: team.characterKeys, tacticKeys: team.tacticKeys });
}

function parseCode(value, byKey) {
  const data = JSON.parse(value);
  if (data?.aocTeam !== 1 || typeof data.name !== 'string' || !data.name.trim()) throw new Error();
  for (const [field, type, limit] of [['characterKeys', 'agents', TEAM_CHARACTER_SLOTS], ['tacticKeys', 'tactics', TEAM_TACTIC_SLOTS]]) {
    const keys = data[field];
    if (!Array.isArray(keys) || keys.length > limit || new Set(keys).size !== keys.length ||
      keys.some(key => byKey.get(key)?.type !== type)) throw new Error();
  }
  return { name: data.name.trim().slice(0, 40), characterKeys: data.characterKeys, tacticKeys: data.tacticKeys };
}

export default function TeamLibraryView({ teams, activeId, avatar, byKey, portraitUrl, onOpen, onCreate, onToggle, onDelete, onSnapshot }) {
  const [sort, setSort] = useState('recent');
  const [menu, setMenu] = useState(null);
  const [panel, setPanel] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const sorted = [...teams].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'de') : b.updatedAt - a.updatedAt);
  function openPanel(kind, team) {
    setMenu(null); setPanel({ kind, team }); setCode(kind === 'export' ? shareCode(team) : ''); setError('');
  }
  function importTeam(event) {
    event.preventDefault();
    let team;
    try { team = parseCode(code, byKey); }
    catch { setError('Der Teamcode ist ungültig oder enthält unbekannte Karten.'); return; }
    onCreate(team, team.name);
  }

  return <section className="tp-library" aria-label="Gespeicherte Teams">
    <div className="tp-library-tools">
      <select aria-label="Teams sortieren" value={sort} onChange={event => setSort(event.target.value)}>
        <option value="recent">Zuletzt geöffnet</option><option value="name">Name A–Z</option>
      </select>
      <div>
        <button onClick={() => openPanel('import')}><ClipboardPaste size={17}/>Team einfügen</button>
        <button className="tp-new" onClick={() => onCreate()}><Plus size={18}/>Neues Team</button>
      </div>
    </div>
    {panel && <form className="tp-library-panel" onSubmit={panel.kind === 'import' ? importTeam : event => event.preventDefault()}>
      {panel.kind === 'delete' ? <>
        <strong>„{panel.team.name}“ aus deinen Teams löschen?</strong>
        <button type="button" onClick={() => { if (onDelete(panel.team.id)) setPanel(null); }}>Team löschen</button>
      </> : <>
        <label>{panel.kind === 'import' ? 'Teamcode einfügen' : 'Teamcode kopieren'}
          <textarea aria-label="Teamcode" autoFocus maxLength={8192} rows={2} value={code} readOnly={panel.kind === 'export'}
            onFocus={event => { if (panel.kind === 'export') event.target.select(); }}
            onChange={event => setCode(event.target.value)} />
        </label>
        {panel.kind === 'import' && <button type="submit" disabled={!code.trim()}>Importieren</button>}
        {error && <span role="alert">{error}</span>}
      </>}
      <button type="button" onClick={() => setPanel(null)}>{panel.kind === 'export' ? 'Schließen' : 'Abbrechen'}</button>
    </form>}
    <div className="tp-team-list">
      {sorted.map(team => {
        const active = activeId === team.id;
        const portraits = [avatar, ...Array.from({ length: TEAM_CHARACTER_SLOTS }, (_, i) => byKey.get(team.characterKeys[i])?.card),
          ...Array.from({ length: TEAM_TACTIC_SLOTS }, (_, i) => byKey.get(team.tacticKeys[i])?.card)];
        return <article className="tp-team-row" key={team.id} data-active={active || undefined}>
          <button className="tp-team-open" aria-label={team.name + ' bearbeiten'} onClick={() => onOpen(team.id)}>
            <strong>{team.name} <ArrowRight size={17}/></strong>
            <span className="tp-lineup" aria-hidden="true">
              {portraits.map((card, i) => <span key={i} className="tp-mini" data-pilot={i === 0 || undefined} data-support={i === TEAM_CHARACTER_SLOTS + 1 || undefined} title={card?.name}>
                {card || i === 0 ? <img src={portraitUrl(card)} alt="" loading="lazy" decoding="async"/> : <span>·</span>}
                {i === 0 && <LockKeyhole size={13}/>}
              </span>)}
            </span>
          </button>
          <div className="tp-row-actions">
            <button className="tp-toggle" aria-label={team.name + ' im Run'} aria-pressed={active} onClick={() => onToggle(team.id)}><i/>{active ? 'Im Run aktiv' : 'Aktivieren'}</button>
            <button className="tp-close" aria-label={'Optionen für ' + team.name} aria-expanded={menu === team.id}
              onClick={() => setMenu(menu === team.id ? null : team.id)}><Ellipsis size={18}/></button>
          </div>
          {menu === team.id && <div className="tp-row-menu">
            <button onClick={() => onCreate(team, (team.name.slice(0, 31) + ' (Kopie)'))}>Duplizieren</button>
            <button onClick={() => openPanel('export', team)}>Teamcode anzeigen</button>
            <button onClick={() => openPanel('delete', team)}>Löschen</button>
          </div>}
        </article>;
      })}
      {!sorted.length && <p>Noch keine Teams gespeichert.</p>}
    </div>
    <button className="tp-run-copy" onClick={onSnapshot}>Aus aktuellem Run-Team erstellen</button>
  </section>;
}
