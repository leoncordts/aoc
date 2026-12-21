import CardArt from '../components/CardArt';
import { STAT_META } from '../logic/gameTerms';
import { formatApexYears } from '../logic/apexDisplay';
import { Stat } from './index';

export default function CardView({ card, size = 'full', className = '' }) {
  const faction = Array.isArray(card?.faction) ? card.faction.join(' · ') : card?.faction;

  return (
    <article className={`ui-card-view ui-card-view--${size} ${className}`.trim()} aria-label={card?.name || 'Karte'}>
      <CardArt card={card} className="ui-card-view__art" alt="" />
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

