import { useState } from 'react';
import { STAT_META } from '../logic/gameTerms';
import { getPortraitName } from '../logic/imageNames';
import { formatApexYears } from '../logic/apexDisplay';
import { Stat } from './index';

const EXTENSIONS = ['.png', '.jpg', '.jpeg'];

export default function CardView({ card, size = 'full', className = '' }) {
  const [extensionIndex, setExtensionIndex] = useState(0);
  const [artFailed, setArtFailed] = useState(false);
  const base = import.meta.env?.BASE_URL || '/';
  const customArt = card?.customArt;
  const image = customArt
    ? `${base.replace(/\/$/, '')}${customArt.startsWith('.') ? customArt.slice(1) : customArt}`
    : `${base}photos/${getPortraitName(card)}${EXTENSIONS[extensionIndex]}`;
  const faction = Array.isArray(card?.faction) ? card.faction.join(' · ') : card?.faction;

  return (
    <article className={`ui-card-view ui-card-view--${size} ${className}`.trim()} aria-label={card?.name || 'Karte'}>
      {!artFailed && (
        <img
          className="ui-card-view__art"
          src={image}
          alt=""
          onError={() => setExtensionIndex(index => {
            if (customArt || index >= EXTENSIONS.length - 1) {
              setArtFailed(true);
              return index;
            }
            return index + 1;
          })}
        />
      )}
      <div className="ui-card-view__veil" aria-hidden="true" />
      <header className="ui-card-view__top">
        <span className="ui-card-view__faction">{faction || card?.title || 'Ghost Network'}</span>
        <h3>{card?.type === 'apex' ? formatApexYears(card.name) : card?.name || 'Unbekannt'}</h3>
      </header>
      <footer className="ui-card-view__bottom">
        <div className="ui-card-view__stats">
          {Object.entries(STAT_META).map(([key, meta]) => (
            <Stat key={key} label={meta.label} value={card?.stats?.[key] ?? card?.[key] ?? 0} />
          ))}
        </div>
      </footer>
    </article>
  );
}

