import { ChevronLeft, CircleHelp, Layers3, Map, Play, Settings, Trophy, UserRound, Users } from 'lucide-react';

const AREAS = [
  ['play', 'SPIELEN', Play],
  ['arsenal', 'ARSENAL', Layers3],
  ['career', 'KARRIERE', Trophy],
  ['social', 'SOCIAL', Users],
];
const AREA_LABELS = Object.fromEntries(AREAS.map(([area, label]) => [area, label]));

const SCREEN_LABELS = {
  hub: 'ÜBERSICHT',
  'solo-setup': 'RUN START',
  decks: 'DECKS',
  agent: 'AGENT',
  archive: 'ARCHIV',
  market: 'MARKT',
  missions: 'MISSIONEN',
  achievements: 'ERFOLGE',
  ranking: 'RANGLISTE',
  summary: 'ÜBERSICHT',
  multiplayer: 'LOBBY',
  loadout: 'LOADOUT',
};

export default function GameShell({
  activeArea,
  activeScreen,
  credits = 0,
  username = 'UNKNOWN',
  canGoBack = false,
  onBack,
  onHome,
  onArea,
  onMarket,
  onProfile,
  onSettings,
  onHelp,
  runActionLabel,
  runActionMeta,
  onRunAction,
  actionable = {},
  variant = 'app',
}) {
  return (
    <header className={`game-shell game-shell-${variant}`}>
      <div className="game-shell-leading">
        <button className="game-shell-logo" onClick={onHome} aria-label="Zur Hauptseite">
          <span className="game-shell-logo-mark" aria-hidden="true">A</span>
          <span className="game-shell-logo-copy">
            <strong>ARCHITECTS</strong>
            <small>OF CHAOS</small>
          </span>
        </button>
        {canGoBack && (
          <button className="game-shell-back" onClick={onBack} aria-label="Zurück">
            <ChevronLeft size={18} />
            <span className="sr-only">ZURÜCK</span>
          </button>
        )}
        <span className="game-shell-breadcrumb">{AREA_LABELS[activeArea] || activeArea} / {SCREEN_LABELS[activeScreen] || activeScreen}</span>
      </div>

      <nav className="game-shell-tabs" aria-label="Hauptbereiche">
        {AREAS.map(([area, label, Icon]) => (
          <button
            key={area}
            className={activeArea === area ? 'active' : ''}
            onClick={() => onArea(area)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
            {actionable[area] && <i aria-label="Neue Aktion verfügbar" />}
          </button>
        ))}
      </nav>

      {runActionLabel && (
        <button className="game-shell-run" onClick={onRunAction} aria-label={runActionLabel}>
          <Map size={16} aria-hidden="true" />
          <strong>{runActionLabel}</strong>
          {runActionMeta && <small>{runActionMeta}</small>}
        </button>
      )}

      <div className="game-shell-status">
        <button className="shell-credit" onClick={onMarket} aria-label={`${credits} Credits – Markt öffnen`}>
          <span>CR</span><strong>{credits}</strong>
        </button>
        <button className="shell-profile" onClick={onProfile} aria-label="Profil und Netzwerk">
          <UserRound size={16} /><span>{username || 'UNKNOWN'}</span>
        </button>
        <button className="shell-help" onClick={onHelp} aria-label="Spielhilfe (F1)">
          <CircleHelp size={17} />
        </button>
        <button className="shell-icon" onClick={onSettings} aria-label="Einstellungen">
          <Settings size={17} />
        </button>
      </div>
    </header>
  );
}
