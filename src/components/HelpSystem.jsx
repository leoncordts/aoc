/* eslint-disable react-refresh/only-export-components */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, Search, X } from 'lucide-react';
import { GAME_TERMS, HELP_SECTIONS, getRulesSnapshot, getTermDefinition } from '../logic/gameTerms';
import { useFocusTrap } from '../hooks/useFocusTrap';
import RichGameText from '../ui/RichGameText';

const HELP_EVENT = 'aoc:open-help';
const HINT_KEY = 'aoc_help_seen_v1';

export function openGameHelp(detail = {}) {
  window.dispatchEvent(new CustomEvent(HELP_EVENT, { detail }));
}

function readHints() {
  try { return JSON.parse(localStorage.getItem(HINT_KEY) || '{}'); } catch { return {}; }
}

export function resetGameHints() {
  localStorage.removeItem(HINT_KEY);
  window.dispatchEvent(new Event('aoc:help-reset'));
}

export function FirstHint({ id, title, children }) {
  const [visible, setVisible] = useState(() => !readHints()[id] && !readHints().all);
  useEffect(() => {
    const reset = () => setVisible(true);
    window.addEventListener('aoc:help-reset', reset);
    return () => window.removeEventListener('aoc:help-reset', reset);
  }, []);
  if (!visible) return null;
  const dismiss = (all = false) => {
    const next = { ...readHints(), [id]: true, ...(all ? { all: true } : {}) };
    localStorage.setItem(HINT_KEY, JSON.stringify(next));
    setVisible(false);
  };
  return (
    <aside className="first-hint" role="note">
      <HelpCircle size={15} />
      <span><strong>{title}</strong>{children}</span>
      <button onClick={() => dismiss(false)} aria-label="Hinweis schließen"><X size={14} /></button>
      <button className="first-hint-skip" onClick={() => dismiss(true)}>ALLE AUS</button>
    </aside>
  );
}

export function GameTerm({ term, context, children, className = '', onClick, pinOnClick = true, hoverDelay = 360, as: Tag = 'span' }) {
  const definition = getTermDefinition(term, context);
  const tooltipId = useId();
  const anchorRef = useRef(null);
  const timerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState({ left: 12, top: 12 });

  const place = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 310;
    const left = Math.min(window.innerWidth - width - 12, Math.max(12, rect.left + rect.width / 2 - width / 2));
    const top = rect.bottom + 10 + 150 > window.innerHeight ? Math.max(12, rect.top - 160) : rect.bottom + 10;
    setPosition({ left, top });
  };
  const showSoon = () => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { place(); setOpen(true); }, hoverDelay);
  };
  const hideSoon = () => {
    clearTimeout(timerRef.current);
    if (!pinned) timerRef.current = setTimeout(() => setOpen(false), 80);
  };

  useEffect(() => () => clearTimeout(timerRef.current), []);
  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (event.key === 'Escape') { setOpen(false); setPinned(false); }
    };
    const outside = event => {
      if (pinned && !anchorRef.current?.contains(event.target) && !event.target.closest?.(`#${CSS.escape(tooltipId)}`)) {
        setOpen(false); setPinned(false);
      }
    };
    window.addEventListener('keydown', close);
    window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', outside); };
  }, [open, pinned, tooltipId]);

  if (!definition) return <Tag className={className}>{children}</Tag>;
  return (
    <>
      <Tag
        ref={anchorRef}
        className={`game-term ${className}`}
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={showSoon}
        onMouseLeave={hideSoon}
        onFocus={() => { place(); setOpen(true); }}
        onBlur={hideSoon}
        onClick={event => {
          if (pinOnClick) {
            setPinned(value => !value);
            place(); setOpen(true);
          } else {
            clearTimeout(timerRef.current);
            setPinned(false);
            setOpen(false);
          }
          onClick?.(event);
        }}
      >{children ?? definition.label}</Tag>
      {open && createPortal(
        <div id={tooltipId} role="tooltip" className={`game-term-popover ${pinned ? 'pinned' : ''}`} style={position} onMouseEnter={() => clearTimeout(timerRef.current)} onMouseLeave={hideSoon}>
          <div className="game-term-popover-title">{definition.label}</div>
          <div><RichGameText>{definition.summary}</RichGameText></div>
          {definition.mechanic && <div className="game-term-popover-mechanic"><RichGameText>{definition.mechanic}</RichGameText></div>}
          {definition.context && <div className="game-term-popover-context"><RichGameText>{definition.context}</RichGameText></div>}
          <button onClick={() => openGameHelp({ termId: term, section: definition.category })}>DETAILS</button>
        </div>, document.body,
      )}
    </>
  );
}

export function HelpCenter() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('Kampf');
  const [selected, setSelected] = useState(null);
  const searchRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const dialogRef = useFocusTrap(open, close);

  useEffect(() => {
    const openHelp = event => {
      const detail = event.detail || {};
      setSection(detail.section || GAME_TERMS[detail.termId]?.category || 'Kampf');
      setSelected(detail.termId || null);
      setQuery('');
      setOpen(true);
      setTimeout(() => searchRef.current?.focus(), 0);
    };
    const keydown = event => {
      if (event.key === 'F1') { event.preventDefault(); openHelp({ detail: {} }); }
    };
    window.addEventListener(HELP_EVENT, openHelp);
    window.addEventListener('keydown', keydown);
    return () => { window.removeEventListener(HELP_EVENT, openHelp); window.removeEventListener('keydown', keydown); };
  }, []);

  const terms = useMemo(() => Object.entries(GAME_TERMS).filter(([, item]) => {
    const haystack = `${item.label} ${item.summary} ${item.mechanic || ''}`.toLowerCase();
    return (!query || haystack.includes(query.toLowerCase())) && (query || item.category === section);
  }), [query, section]);
  const rules = getRulesSnapshot();
  if (!open) return null;

  return createPortal(
    <div className="help-center-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}>
      <section ref={dialogRef} tabIndex={-1} className="help-center" role="dialog" aria-modal="true" aria-label="Spielhilfe">
        <header>
          <div><small>AOC // FIELD MANUAL</small><h2>SPIELHILFE</h2></div>
          <button onClick={close} aria-label="Spielhilfe schließen"><X size={19} /></button>
        </header>
        <div className="help-search"><Search size={15} /><input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="BEGRIFF SUCHEN" /></div>
        <nav aria-label="Hilfekategorien">{HELP_SECTIONS.map(item => <button key={item} className={!query && section === item ? 'active' : ''} onClick={() => { setSection(item); setQuery(''); setSelected(null); }}>{item}</button>)}</nav>
        {section === 'Kampf' && !query && (
          <div className="help-combat-summary">
            <div className="combat-reference">
              <span>V{rules.version}</span><b>{rules.energy.start} EP START</b><b>{rules.energy.max} EP MAX</b><b>+{rules.energy.phaseRegen} EP / PHASE</b><b>ERHOLEN +{rules.energy.recoverTotal}</b>
            </div>
            <div className="damage-reference" aria-label="Schadensmatrix">
              <span>m = ANGRIFF − VERTEIDIGUNG</span>
              <b>STANDARD / BLOCK <i>{rules.damage.standardBlock.base} + m · CAP {rules.damage.standardBlock.cap}</i></b>
              <b>ALL-IN / BLOCK <i>{rules.damage.allinBlock.base} + {rules.damage.allinBlock.margin}m · CAP {rules.damage.allinBlock.cap}</i></b>
              <b>STANDARD / KONTER <i>SIEG {rules.damage.standardCounterWin.base} + m · RECOIL {rules.damage.standardCounterLoss.base} − m</i></b>
              <b>ALL-IN / KONTER <i>SIEG {rules.damage.allinCounterWin.base} + {rules.damage.allinCounterWin.margin}m · RECOIL {rules.damage.allinCounterLoss.base} − {rules.damage.allinCounterLoss.margin}m</i></b>
            </div>
          </div>
        )}
        <div className="help-term-list">
          {terms.map(([id, item]) => (
            <article key={id} className={selected === id ? 'selected' : ''} onClick={() => setSelected(id)}>
              <div><strong>{item.label}</strong><small>{item.category}</small></div>
              <p><RichGameText>{item.summary}</RichGameText></p>
              {item.mechanic && <span><RichGameText>{item.mechanic}</RichGameText></span>}
            </article>
          ))}
          {!terms.length && <div className="help-empty">Kein passender Begriff.</div>}
        </div>
      </section>
    </div>, document.body,
  );
}
