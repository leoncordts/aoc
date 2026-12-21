import { Check, Plus } from 'lucide-react';
import RoguelikeSquad from './Roguelikesquad';
import { Button, StepIndicator } from '../ui';

const STEPS = ['AGENT', 'LOADOUT', 'BESTÄTIGEN'];

export default function RunSetupFlow({
  step,
  setStep,
  avatarCard,
  avatars,
  onSelectAvatar,
  onCreateAvatar,
  inventory,
  ghostPresets,
  setGhostPresets,
  selection,
  onSelectionChange,
  onStart,
  onBack,
  maxHP,
  modeLabel = 'STANDARD RUN',
  isCoop = false,
  isHost = false,
  partnerReady = false,
  mySquadReady = false,
}) {
  const selectedAvatars = (avatars || []).filter(Boolean);
  if (avatarCard && !selectedAvatars.some(agent => agent.name === avatarCard.name)) selectedAvatars.unshift(avatarCard);
  const loadoutReady = selection.chars.length === 5 && selection.effs.length === 2
    && selection.chars.reduce((sum, card) => sum + (card.gti || 0), 0) <= 450;

  const goBack = () => {
    if (step > 1) setStep(step - 1);
    else onBack();
  };

  return (
    <div className={`run-setup-flow run-setup-step-${step}`}>
      <div className="run-setup-progress" aria-label={`Schritt ${step} von 3`}>
        <StepIndicator step={step} total={3} label={STEPS[step - 1]} />
        {STEPS.map((label, index) => {
          const number = index + 1;
          return (
            <div key={label} className={number === step ? 'active' : number < step ? 'done' : ''}>
              <span>{number < step ? <Check size={13} /> : number}</span>
              <strong>{label}</strong>
            </div>
          );
        })}
      </div>

      {step === 1 && (
        <section className="run-setup-panel ui-motion-panel">
          <header>
            <span>01 // IDENTITÄT</span>
            <h1>AGENT WÄHLEN</h1>
          </header>
          <p>Dein Agent ist in jedem Kampf dabei und zählt für Fraktionsboni. {avatarCard ? 'Ein Agent ist bereits ausgewählt.' : 'Wähle einen Agenten oder erstelle einen neuen.'}</p>
          <div className="agent-choice-list">
            {selectedAvatars.map(agent => (
              <button
                key={agent.name}
                className={avatarCard?.name === agent.name ? 'selected' : ''}
                aria-pressed={avatarCard?.name === agent.name}
                onClick={() => onSelectAvatar(agent)}
              >
                <span className="agent-choice-mark">{avatarCard?.name === agent.name ? <Check size={16} /> : null}</span>
                <span><strong>{agent.name}</strong><small>{agent.title || agent.faction}</small></span>
                <b>GTI {agent.gti || '—'}</b>
              </button>
            ))}
            <button className="agent-choice-create" onClick={onCreateAvatar}>
              <Plus size={18} /><span><strong>NEUEN AGENTEN ERSTELLEN</strong><small>Avatar Lab öffnen</small></span>
            </button>
          </div>
          <Button className="run-setup-primary" variant="primary" disabled={!avatarCard} onClick={() => setStep(2)}>
            Weiter zum Loadout
          </Button>
          {!avatarCard && <p className="run-setup-guard">Wähle oder erstelle zuerst einen Agenten.</p>}
        </section>
      )}

      {step === 2 && (
        <RoguelikeSquad
          avatarCard={avatarCard}
          avatars={avatars}
          onChangeAvatar={onSelectAvatar}
          inventory={inventory}
          ghostPresets={ghostPresets}
          setGhostPresets={setGhostPresets}
          initialSelection={selection}
          onSelectionChange={onSelectionChange}
          onConfirm={(chars, effs) => {
            onSelectionChange({ chars, effs });
            setStep(3);
          }}
          onBack={goBack}
          confirmLabel="WEITER ZUR BESTÄTIGUNG"
          setupMode
        />
      )}

      {step === 3 && (
        <section className="run-setup-panel run-confirm-panel ui-motion-panel">
          <header>
            <span>03 // FREIGABE</span>
            <h1>RUN BEREIT</h1>
          </header>
          <p>Prüfe dein Team vor dem Start. Auf der Karte wählst du anschließend deinen nächsten Knoten.</p>
          <div className="run-confirm-summary">
            <div><span>MODUS</span><strong>{modeLabel}</strong></div>
            <div><span>AGENT</span><strong>{avatarCard?.name}</strong></div>
            <div><span>LOADOUT</span><strong>{selection.chars.length} AGENTEN · {selection.effs.length} TAKTIKEN</strong></div>
            <div><span>INTEGRITÄT</span><strong>{maxHP} HP</strong></div>
          </div>
          <div className="run-confirm-roster">
            {[avatarCard, ...selection.chars].filter(Boolean).map(card => <span key={card.name}>{card.name}</span>)}
            {selection.effs.map(card => <span key={card.name} className="tactic">{card.name}</span>)}
          </div>
          <Button
            className="run-setup-primary"
            variant="primary"
            disabled={!avatarCard || !loadoutReady || mySquadReady || (isCoop && isHost && !partnerReady)}
            onClick={() => onStart(selection.chars, selection.effs)}
          >
            {mySquadReady
              ? 'BEREIT · WARTE AUF HOST'
              : isCoop && isHost && !partnerReady
                ? 'WARTE AUF GRUPPE'
                : isCoop && !isHost
                  ? 'BEREIT MELDEN'
                  : 'RUN STARTEN'}
          </Button>
          <Button variant="ghost" onClick={goBack}>Loadout bearbeiten</Button>
        </section>
      )}
    </div>
  );
}
