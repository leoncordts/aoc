import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import cardsData from '../data/cards.json';
import { getSmartImageName } from '../logic/imageNames';

const BACKDROP_EXTS = ['.png', '.jpg', '.jpeg'];

// Zufälliges Kartenportrait als ruhiger Hintergrund rechts (wie auf der Startseite, nur zurückhaltender).
function HubBackdrop() {
  const [card] = useState(() => {
    const characters = cardsData.characters || [];
    return characters.length ? characters[Math.floor(Math.random() * characters.length)] : null;
  });
  const [extIndex, setExtIndex] = useState(0);
  if (!card || extIndex >= BACKDROP_EXTS.length) return null;
  const src = `${import.meta.env.BASE_URL}photos/${getSmartImageName(card.name)}${BACKDROP_EXTS[extIndex]}`;
  return (
    <div className="nav-hub-backdrop" aria-hidden="true">
      <img src={src} alt="" onError={() => setExtIndex(index => index + 1)} />
      <span className="nav-hub-backdrop__name">{card.name}</span>
    </div>
  );
}

export default function NavigationHub({ area, eyebrow, title, items, aside }) {
  return (
    <main className={`nav-hub nav-hub-${area}`}>
      <HubBackdrop />
      <div className="nav-hub-heading">
        <span>{eyebrow}</span>
        <h1>{title}</h1>
      </div>

      <div className="nav-hub-layout">
        <section className="nav-hub-list" aria-label={title}>
          {items.map((item, index) => (
            <button
              key={item.id}
              className={`nav-hub-row ${item.primary ? 'primary' : ''} ${item.disabled ? 'disabled' : ''}`}
              onClick={item.disabled ? undefined : item.onClick}
              aria-disabled={item.disabled || undefined}
            >
              <span className="nav-hub-index">0{index + 1}</span>
              <span className="nav-hub-row-copy">
                <strong>{item.label}</strong>
                {item.meta && <small>{item.meta}</small>}
              </span>
              {item.badge && <span className="nav-hub-badge">{item.badge}</span>}
              {item.disabled ? <LockKeyhole size={16} /> : <ArrowRight size={18} />}
            </button>
          ))}
        </section>
        {aside && <aside className="nav-hub-aside">{aside}</aside>}
      </div>
    </main>
  );
}
