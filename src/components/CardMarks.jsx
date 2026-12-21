import { Banknote, Cpu, Drama, Eye, Swords, Zap } from 'lucide-react';

const factionPaths = {
  'FINANCE ELITE': 'M12 1 21 12 12 23 3 12Z M12 1V23M4 12H20M8 7H16M8 17H16',
  'INTELLIGENCE SYNDICATE': 'M12 2 23 20H1ZM6 14Q12 7 18 14Q12 20 6 14ZM12 13v2',
  'TECH CARTEL': 'M12 1 22 6.5V17.5L12 23 2 17.5V6.5ZM2 6.5 12 12 22 6.5M12 12V23M7 4 17 9.5V15',
  'BUREAUCRACY APPARATUS': 'M1 8 12 2 23 8ZM3 19H21M1 22H23M5 11V16M10 11V16M14 11V16M19 11V16',
  'NARRATIVE MATRIX': 'M12 1Q12 12 23 12Q12 12 12 23Q12 12 1 12Q12 12 12 1ZM18 3V7M16 5H20',
  'HEGEMONY': 'M2 6 8 11 12 3 16 11 22 6 19 17H5ZM5 21H19M12 11V14',
  'SHADOW POWER': 'M12 1 23 12 12 23 1 12ZM12 5V19L6 12Z',
  'MEGAMINDS': 'M12 11v2M5 5C14 -3 28 16 19 19S-3 11 5 5ZM19 5C28 14 7 27 5 19S11 -3 19 5Z',
  'ENERGY OLIGARCHS': 'M12 1Q20 11 20 15A8 8 0 0 1 4 15Q4 11 12 1ZM8 15Q8 19 12 19',
  'FANATICS': 'M17 12A5 5 0 1 0 7 12A5 5 0 1 0 17 12ZM12 1V4M12 20V23M1 12H4M20 12H23M4 4 6 6M18 18 20 20M4 20 6 18M18 6 20 4',
};

const statIcons = { tech: Cpu, capital: Banknote, influence: Eye, intrigue: Drama, sabotage: Zap, force: Swords };

export function StatIcon({ stat }) {
  const Icon = statIcons[stat];
  return Icon ? <Icon className="card-stat-icon" aria-hidden="true" size={14} /> : null;
}

export function FactionMark({ name, color, active }) {
  const path = factionPaths[name.trim().toUpperCase()] || 'M12 1 22 7V17L12 23 2 17V7Z';
  return (
    <span className={active ? 'faction-mark is-active' : 'faction-mark'} style={{ '--ink': color }}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
      {name}
    </span>
  );
}

export function EditionFrame({ type, fullArt }) {
  const label = type.toUpperCase();
  return (
    <>
      {type === 'anomaly' && <div className="eclipse-ring" aria-hidden="true" />}
      <div className="edition-frame" aria-hidden="true" />
      <div className={`edition-mark ${fullArt ? type + '-fullart-wordmark' : ''}`}>
        <span>{label}</span>
      </div>
    </>
  );
}
