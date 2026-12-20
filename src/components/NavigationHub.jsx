import { ArrowRight, LockKeyhole } from 'lucide-react';

export default function NavigationHub({ area, eyebrow, title, items, aside }) {
  return (
    <main className={`nav-hub nav-hub-${area}`}>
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
