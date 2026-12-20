import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, RichGameText, Screen, TextField } from '../ui';
import './FirstRunPrologue.css';

// Abschluss des Prologs: Die drei Clashes laufen im echten Kampfbildschirm
// (MatchEngine mit tutorialClashes), danach wählt der Spieler hier seinen Codenamen.
export default function FirstRunPrologue({ onComplete }) {
  const [codename, setCodename] = useState('');
  const cleanName = codename.trim().replace(/\s+/g, ' ').slice(0, 20);

  return (
    <Screen immersive className="prologue prologue--identity">
      <div className="prologue-identity ui-motion-panel">
        <p className="prologue-kicker">Einsatzbereit</p>
        <h1>Wie nennen wir dich?</h1>
        <p><RichGameText>Dein Codename wird für den Startagenten verwendet. Im nächsten Schritt kannst du deinen Agenten und dein Team prüfen.</RichGameText></p>
        <TextField
          label="Codename"
          value={codename}
          onChange={event => setCodename(event.target.value.toUpperCase())}
          onKeyDown={event => event.key === 'Enter' && cleanName && onComplete?.(cleanName)}
          placeholder="CODENAME"
          maxLength={20}
          autoFocus
        />
        <Button variant="primary" icon={<ArrowRight size={18} />} disabled={!cleanName} onClick={() => onComplete?.(cleanName)}>
          Run vorbereiten
        </Button>
      </div>
    </Screen>
  );
}
