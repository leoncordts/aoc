import React, { useEffect, useRef, useState } from 'react';
import { Expand } from 'lucide-react';
import { cardArtUrl, isArtReady, prepareArt } from '../logic/cardArt';
import Card from './Card';

function HandCard({ card, selected, onSelect, target, fan, tactic, cardProps }) {
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  useEffect(() => () => cancelAnimationFrame(gesture.current?.frame), []);

  const finish = (event, dropped) => {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    gesture.current = null;
    cancelAnimationFrame(drag.frame);
    const button = event.currentTarget;
    button.style.removeProperty('transform');
    delete button.dataset.dragging;
    if (button.hasPointerCapture(drag.id)) button.releasePointerCapture(drag.id);
    suppressClick.current = drag.moved;
    if (!dropped || !drag.moved) return;
    const box = target.current?.getBoundingClientRect();
    if (box && event.clientX >= box.left && event.clientX <= box.right
      && event.clientY >= box.top && event.clientY <= box.bottom) onSelect();
  };
  return <button type="button" className="phone-hand-card" aria-label={tactic ? 'Taktik ' + card.name : card.name}
    aria-pressed={selected} style={{ '--fan': fan }}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick.current = false;
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, frame: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const drag = gesture.current;
      if (drag?.id !== event.pointerId) return;
      drag.dx = event.clientX - drag.x;
      drag.dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(drag.dx, drag.dy) < 8) return;
      drag.moved = true;
      const button = event.currentTarget;
      button.dataset.dragging = 'true';
      if (!drag.frame) drag.frame = requestAnimationFrame(() => {
        drag.frame = 0;
        button.style.transform = 'translate3d(' + drag.dx + 'px,' + drag.dy + 'px,0)';
      });
    }}
    onPointerUp={event => finish(event, true)}
    onPointerCancel={event => finish(event, false)}
    onLostPointerCapture={event => finish(event, false)}
    onClick={event => { if (!suppressClick.current || event.detail === 0) onSelect(); }}>
      <div className="phone-hand-face" aria-hidden="true" inert>
        <Card card={card} context="hand" disableLongPress {...cardProps} />
      </div>
      <span className="phone-hand-caption" aria-hidden="true">{card.name}</span>
    </button>;
}

export function PhoneHand({ hand, activeIndex, selectCard, tactic, tacticActive, toggleTactic,
  target, reload, recycleCost, energy, canRecycle, activeFactions, apexBuffs, activeEffect }) {
  const count = hand.length + Number(Boolean(tactic || canRecycle));
  return (
    <div className="phone-hand" role="group" aria-label="Kartenhand">
      {hand.map((card, index) => (
        <HandCard key={card.id + '-' + index} card={card} selected={index === activeIndex}
          fan={index - (count - 1) / 2} target={target} onSelect={() => selectCard(index)}
          cardProps={{ activeFactions, apexBuffs, activeEffect }} />
      ))}
      {tactic ? (
        <HandCard card={tactic} selected={!!tacticActive} tactic fan={(count - 1) / 2}
          target={target} onSelect={toggleTactic} cardProps={{ activeFactions }} />
      ) : canRecycle && (
        <button type="button" className="phone-recycle" onClick={reload} disabled={energy < recycleCost}>Mischen · {recycleCost} ⚡</button>
      )}
    </div>
  );
}

export default function PhoneBattleCard({ card, target, selectedStat, children }) {
  const url = cardArtUrl(card);
  const [loading, setLoading] = useState(() => Boolean(url && !isArtReady(url)));
  const dialog = useRef(null);
  const touchStart = useRef(null);
  const [inspecting, setInspecting] = useState(false);
  useEffect(() => {
    let active = true;
    if (loading) prepareArt(url).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [url, loading]);
  const inspect = () => {
    if (dialog.current.open) return;
    setInspecting(true);
    dialog.current.showModal();
  };
  if (!card) return null;
  return (
    <div className="phone-table">
      <div ref={target} className="phone-facecard" data-selected-stat={selectedStat || ''}>
        {children}
        {loading && <span className="phone-card-back" aria-label="Kartenbild wird geladen">AOC</span>}
        <button type="button" className="phone-art-inspect" aria-label={card.name + ' · Kartendetails öffnen'}
          onPointerDown={event => {
            touchStart.current = event.isPrimary && event.pointerType === 'touch'
              ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
          }}
          onPointerCancel={() => { touchStart.current = null; }}
          onPointerUp={event => {
            const start = touchStart.current;
            touchStart.current = null;
            if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) {
              event.preventDefault();
              inspect();
            }
          }}
          onClick={inspect}>
          <Expand size={16} aria-hidden="true" />
        </button>
      </div>
      <dialog ref={dialog} className="phone-card-dialog" aria-label="Kartendetails" onClose={() => setInspecting(false)}>
        {inspecting && <>
          <button type="button" onClick={() => dialog.current.close()}>Schließen</button>
          <div className="phone-detail-card"><Card card={card} context="inventory" isInspecting disableLongPress /></div>
          <h2>{card.name}</h2><p>{card.bio || card.title}</p>
          {card.backText && <p>{card.backText}</p>}
        </>}
      </dialog>
    </div>
  );
}
