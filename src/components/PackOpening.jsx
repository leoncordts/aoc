import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Layers2, SkipForward, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { formatApexYears } from '../logic/apexDisplay';
import { PACK_TYPES } from '../logic/packs';
import Card from './Card';
import TeamPlanMark from './TeamPlanMark';
import { isSpecial, playPackScene } from './packEffects';

function Seal({ card }) {
  const special = isSpecial(card.type);
  const faction = Array.isArray(card.faction) ? card.faction[0] : card.faction;
  const year = formatApexYears(card.moment || card.name).match(/\b\d{4}\b/)?.[0];
  return (
    <div className="bm-back" aria-hidden="true">
      <svg className="bm-etch" viewBox="-156 -156 312 312" fill="none">
        {Array.from({ length: 72 }, (_, i) =>
          <ellipse key={i} cx="0" cy="0" rx="72" ry="116" transform={'rotate(' + 2.5 * i + ')'} />)}
        {[69, 66, 121, 124].map(r => <circle key={r} r={r} />)}
        <circle r="128" strokeWidth="5" strokeDasharray=".9 3.2" />
      </svg>
      <svg className="bm-mark" viewBox="0 0 42 38">
        <path fill="currentColor" fillRule="evenodd" d="M21 0 42 37H29L21 23 17 30H22L26 37H0L21 0ZM21 13 11 31H6L21 5 36 31H31Z" />
      </svg>
      {special && <>
        <div className="bm-seal">{faction}</div>
        <div className="bm-clue">{year || 'GTI ' + card.gti}</div>
      </>}
    </div>
  );
}

function PulledCard({ entry, revealAction }) {
  const [seen, setSeen] = useState(false);
  const dismiss = entry.card.isNew && !seen ? () => setSeen(true) : undefined;
  return (
    <div className="bm-card"
      data-new-glow={entry.card.isNew ? !seen : undefined}
      onPointerMove={dismiss && (event => { if (event.pointerType !== 'touch') dismiss(); })}
      onClickCapture={dismiss}
      onFocus={dismiss}>
      <Card card={entry.card} context="reveal" revealAction={revealAction} disableLongPress />
      {entry.planned && <TeamPlanMark />}
    </div>
  );
}

function Ownership({ entry }) {
  const fresh = entry.card.isNew;
  const Icon = fresh ? Sparkles : Layers2;
  return (
    <span className={fresh ? 'bm-status is-new' : 'bm-status'}
      title={fresh ? undefined : `${entry.owned}× in deiner Sammlung`}>
      <Icon size={15} aria-hidden="true" />{fresh ? 'Neu' : 'Duplikat'}
    </span>
  );
}

function Reveal({ opening, index, ready, revealAction }) {
  const { entries, artwork } = opening;
  const { card } = entries[index];
  const text = PACK_TYPES[card.type] || '';
  const left = entries.length - index - 1;
  return (
    <>
      {isSpecial(card.type) && <div className="bm-word" aria-hidden="true">
        <span>{text.slice(0, text.length / 2)}</span><span>{text.slice(text.length / 2)}</span>
      </div>}
      <div className="bm-rays" aria-hidden="true" />
      {index === 0 && (
        <div className="bm-case" aria-hidden="true" style={{ '--pack': 'url(' + artwork + ')' }}>
          <div className="bm-strip" /><div className="bm-sleeve" />
          <div className="bm-shine" /><div className="bm-seam" />
        </div>
      )}
      <div className="bm-deck" inert={!ready}>
        {left > 1 && <div className="bm-plate" style={{ '--offset': '6deg' }} />}
        {left > 0 && <div className="bm-plate" style={{ '--offset': '-6deg' }} />}
        <Seal card={card} />
        {entries.map((entry, i) => {
          // Keep the previous artwork mounted until its slide out finishes.
          const leaving = !ready && i === index - 1;
          if (i !== index && !leaving) return null;
          return (
            <div key={i} className={leaving ? 'bm-leaving' : 'bm-front'} inert={leaving}>
              <PulledCard entry={entry} revealAction={revealAction} />
              {!leaving && <div className="bm-polish" aria-hidden="true"><div className="bm-sheen" /></div>}
            </div>
          );
        })}
      </div>
      <canvas className="bm-sparks" aria-hidden="true" />
    </>
  );
}

export default function PackOpening({ opening, muted, onMute, onClose }) {
  const dialog = useRef(null);
  const advance = useRef(null);
  const skip = useRef(null);
  const { entries, sound } = opening;
  const [index, setIndex] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate ? null : 0);
  const [readyIndex, setReadyIndex] = useState(null);
  const summary = index === null;
  const ready = summary || readyIndex === index;
  const last = index === entries.length - 1;
  const action = summary ? 'Fertig' : last ? 'Zur Übersicht' : 'Nächste Karte';

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    function interrupt() {
      if (media.matches || document.hidden) setIndex(null);
    }
    media.addEventListener('change', interrupt);
    document.addEventListener('visibilitychange', interrupt);
    return () => {
      media.removeEventListener('change', interrupt);
      document.removeEventListener('visibilitychange', interrupt);
      element.close();
    };
  }, []);

  useLayoutEffect(() => {
    if (index === null) {
      dialog.current.style.setProperty('--glow', '#b6ab8e');
      advance.current.focus({ preventScroll: true });
      return;
    }
    skip.current.focus({ preventScroll: true });
    return playPackScene(dialog.current, opening, index, () => {
      setReadyIndex(index);
    });
  }, [opening, index]);

  useLayoutEffect(() => {
    if (ready && document.activeElement === skip.current) advance.current.focus({ preventScroll: true });
  }, [ready]);

  function next() {
    if (!ready) return;
    if (summary) onClose();
    else setIndex(last ? null : index + 1);
  }

  return (
    <dialog className="bm-stage" ref={dialog} aria-label={opening.name}
      onClick={event => event.stopPropagation()}
      onCancel={event => {
        event.preventDefault();
        if (summary) onClose();
        else setIndex(null);
      }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.code === 'ArrowRight' || (event.code === 'Space' && !event.target.closest('button,[role="button"]'))) {
          event.preventDefault();
          if (!event.repeat) next();
        }
      }}>
      <div className="bm-aura" aria-hidden="true" />
      <div className="bm-scene">
        <header>
          <span className="bm-packName">{opening.name}</span>
          <div className="bm-actions">
            <button type="button" className="bm-button" aria-label={muted ? 'Packton einschalten' : 'Packton ausschalten'}
              onClick={() => { sound?.mute(!muted); onMute(!muted); }}>
              {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
            {!summary && <button type="button" className="bm-skipAll bm-button" ref={skip} onClick={() => setIndex(null)}>
              <SkipForward size={17} /> Alle zeigen
            </button>}
          </div>
        </header>
        <div className="bm-field">
          {summary ? (
            <div className="bm-summary" style={{ '--total': entries.length }}>
              {entries.map((entry, i) => (
                <div className="bm-result" key={i}>
                  <PulledCard entry={entry} />
                  <div className="bm-owned"><Ownership entry={entry} /></div>
                </div>
              ))}
            </div>
          ) : (
            <Reveal opening={opening} index={index} ready={ready}
              revealAction={{ label: action, onActivate: next }} />
          )}
        </div>
        <div className="bm-controls">
          <div className="bm-index" aria-live="polite">
            {summary ? entries.length + (entries.length === 1 ? ' Karte' : ' Karten') : ready && <>
              {index + 1} / {entries.length} · {PACK_TYPES[entries[index].card.type] || 'Karte'} · <Ownership entry={entries[index]} />
            </>}
          </div>
          <button type="button" ref={advance} className="bm-advance bm-button" onClick={next} disabled={!ready}>
            {action} <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </dialog>
  );
}
