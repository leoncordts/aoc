import React, { useMemo, useState } from 'react';
import { ArrowRight, Pause, Shield, Swords } from 'lucide-react';
import {
  ACTION_COSTS,
  STARTING_ENERGY,
  calculateCombatValue,
  getEnergyAfterPhase,
  resolveClashDamage,
} from '../logic/combatEngine';
import { STAT_META } from '../logic/gameTerms';
import Card from './Card';
import {
  Button,
  IconButton,
  Resource,
  RichGameText,
  Screen,
  SegmentedControl,
  StepIndicator,
  TextField,
} from '../ui';
import './FirstRunPrologue.css';

const PLAYER_HP = 120;
const CLASHES = [
  {
    title: 'Dein erster Angriff',
    instruction: 'Wähle unten eine Karte und tippe auf der Karte eine ihrer Stärken an.',
    role: 'attack',
    forcedAction: 'std',
    enemyAction: 'block',
  },
  {
    title: 'Der Gegner greift an',
    instruction: 'Er greift mit Tech an. Wähle unten deine Abwehrkarte, dann blocke sicher oder riskiere einen Konter.',
    role: 'defend',
    category: 'tech',
  },
  {
    title: 'Deine Entscheidung',
    instruction: 'Wähle Karte, Stärke und Aktion. Die Gegnerkarte bleibt bis zum Clash verdeckt.',
    role: 'attack',
    enemyAction: 'konter',
  },
];

const actionLabel = action => ({ std: 'Standardangriff', allin: 'All-in', block: 'Blocken', konter: 'Kontern' }[action] || action);

function strongestStat(card) {
  return Object.keys(STAT_META).reduce((best, stat) => (
    Number(card?.stats?.[stat] || 0) > Number(card?.stats?.[best] || 0) ? stat : best
  ), 'tech');
}

export default function FirstRunPrologue({
  initialStep = 0,
  playerCards = [],
  enemyCards = [],
  onProgress,
  onComplete,
}) {
  const startingClash = Math.max(0, Math.min(3, Number(initialStep) || 0));
  const [clashIndex, setClashIndex] = useState(startingClash);
  const [phase, setPhase] = useState(startingClash >= 3 ? 'identity' : 'choose');
  const [selectedCardId, setSelectedCardId] = useState(playerCards[0]?.id);
  const [selectedStat, setSelectedStat] = useState('tech');
  const [selectedAction, setSelectedAction] = useState(startingClash === 1 ? 'block' : 'std');
  const [playerHP, setPlayerHP] = useState(PLAYER_HP);
  const [enemyHP, setEnemyHP] = useState(PLAYER_HP);
  const [playerEnergy, setPlayerEnergy] = useState(STARTING_ENERGY);
  const [enemyEnergy, setEnemyEnergy] = useState(STARTING_ENERGY);
  const [result, setResult] = useState(null);
  const [codename, setCodename] = useState('');

  const clash = CLASHES[Math.min(clashIndex, CLASHES.length - 1)];
  const selectedCard = playerCards.find(card => String(card.id) === String(selectedCardId)) || playerCards[0];
  const enemyCard = enemyCards[clashIndex % Math.max(1, enemyCards.length)] || playerCards[1] || selectedCard;
  const category = clash?.category || selectedStat;
  const playerValue = calculateCombatValue({ card: selectedCard, category });
  const enemyValue = calculateCombatValue({ card: enemyCard, category });
  const playerAttacks = clash?.role === 'attack';
  const playerAction = clash?.forcedAction || selectedAction;
  const enemyAction = playerAttacks ? clash?.enemyAction : 'std';
  const outcome = useMemo(() => {
    if (!selectedCard || !enemyCard || !clash) return null;
    return playerAttacks
      ? resolveClashDamage({
          attackerValue: playerValue,
          defenderValue: enemyValue,
          attackerAction: playerAction,
          defenderAction: enemyAction,
        })
      : resolveClashDamage({
          attackerValue: enemyValue,
          defenderValue: playerValue,
          attackerAction: enemyAction,
          defenderAction: playerAction,
        });
  }, [selectedCard, enemyCard, clash, playerAttacks, playerValue, enemyValue, playerAction, enemyAction]);

  const cost = playerAttacks ? ACTION_COSTS[playerAction] : ACTION_COSTS[playerAction];
  const canResolve = selectedCard && category && playerEnergy >= cost;
  const damageToPlayer = playerAttacks ? outcome?.damageToAttacker : outcome?.damageToDefender;
  const damageToEnemy = playerAttacks ? outcome?.damageToDefender : outcome?.damageToAttacker;

  const resetChoiceForClash = nextIndex => {
    const next = CLASHES[nextIndex];
    setSelectedCardId(playerCards[nextIndex % Math.max(1, playerCards.length)]?.id || playerCards[0]?.id);
    setSelectedStat(next?.category || 'tech');
    setSelectedAction(next?.role === 'defend' ? 'block' : 'std');
    setResult(null);
  };

  const resolveCurrentClash = () => {
    if (!canResolve || !outcome) return;
    const nextPlayerHP = Math.max(1, playerHP - (damageToPlayer || 0));
    const nextEnemyHP = Math.max(1, enemyHP - (damageToEnemy || 0));
    setPlayerHP(nextPlayerHP);
    setEnemyHP(nextEnemyHP);
    setPlayerEnergy(current => getEnergyAfterPhase({ energy: current, spent: cost }));
    setEnemyEnergy(current => getEnergyAfterPhase({ energy: current, spent: ACTION_COSTS[enemyAction] || 0 }));
    setResult({
      playerDamage: damageToPlayer || 0,
      enemyDamage: damageToEnemy || 0,
      playerAction,
      enemyAction,
    });
    setPhase('result');
  };

  const continueAfterResult = () => {
    const completed = clashIndex + 1;
    onProgress?.(completed);
    if (completed >= CLASHES.length) {
      setClashIndex(completed);
      setPhase('identity');
      return;
    }
    setClashIndex(completed);
    resetChoiceForClash(completed);
    setPhase('choose');
  };

  const skipToIdentity = () => {
    onProgress?.(3);
    setClashIndex(3);
    setPhase('identity');
  };

  if (phase === 'identity') {
    const cleanName = codename.trim().replace(/\s+/g, ' ').slice(0, 20);
    return (
      <Screen immersive className="prologue prologue--identity">
        <div className="prologue-identity ui-motion-panel">
          <p className="prologue-kicker">Einsatzbereit</p>
          <h1>Wie nennen wir dich?</h1>
          <p><RichGameText>Der Codename ist alles, was du für deinen ersten Run brauchst.</RichGameText></p>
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
            Ersten Run starten
          </Button>
        </div>
      </Screen>
    );
  }

  const handCards = playerCards.slice(0, 3);
  const canPickStat = phase === 'choose' && !clash.category;
  const actionOptions = playerAttacks
    ? [{ value: 'std', label: 'Standard', meta: '2 Energie' }, { value: 'allin', label: 'All-in', meta: '5 Energie' }]
    : [{ value: 'block', label: 'Blocken', meta: 'Sicher · 0 Energie' }, { value: 'konter', label: 'Kontern', meta: 'Riskant · 3 Energie' }];

  return (
    <Screen immersive className="prologue">
      <header className="prologue-topbar">
        <div className="prologue-brand">AOC</div>
        <StepIndicator step={clashIndex + 1} total={3} label="Prolog" />
        <IconButton label="Prolog überspringen" onClick={skipToIdentity}><Pause size={18} /></IconButton>
      </header>

      <div className="prologue-resources" aria-label="Kampfstatus">
        <Resource label="Deine Integrität" value={`${playerHP} / ${PLAYER_HP}`} />
        <Resource label="Energie" value={playerEnergy} />
        <Resource label="Gegner" value={`${enemyHP} / ${PLAYER_HP}`} />
      </div>

      <div className="prologue-stage">
        <section key={`${clashIndex}-${phase}`} className="prologue-decision ui-motion-panel" aria-live="polite">
          <span className="prologue-kicker">Clash {clashIndex + 1} von 3</span>
          <h1>{clash.title}</h1>
          <p><RichGameText>{phase === 'result' ? 'Der Clash ist entschieden.' : clash.instruction}</RichGameText></p>

          {phase === 'choose' && (
            <>
              <div className="prologue-attack">
                <span className="prologue-attack__stat">{STAT_META[category]?.label}</span>
                <div className="prologue-attack__values">
                  <span>{playerAttacks ? 'Dein Wert' : 'Deine Abwehr'}</span>
                  <strong>{playerValue}</strong>
                </div>
                <p className="prologue-attack__outcome">
                  {playerAttacks ? <Swords size={16} aria-hidden="true" /> : <Shield size={16} aria-hidden="true" />}
                  <RichGameText>{playerAttacks ? 'Der Gegnerwert ist verdeckt bis zum Clash.' : 'Wie stark sein Angriff ist, siehst du erst im Clash.'}</RichGameText>
                </p>
              </div>

              {!clash.forcedAction && (
                <div className="prologue-control">
                  <span>Aktion</span>
                  <SegmentedControl value={selectedAction} onChange={setSelectedAction} options={actionOptions} label="Aktion wählen" />
                </div>
              )}

              <Button variant="primary" icon={<ArrowRight size={18} />} disabled={!canResolve} onClick={resolveCurrentClash}>
                {clashIndex === 0 ? 'Standardangriff ausführen' : `${actionLabel(playerAction)} bestätigen`}
              </Button>
            </>
          )}

          {phase === 'result' && result && (
            <div className="prologue-result">
              <div className="prologue-attack">
                <span className="prologue-attack__stat">{STAT_META[category]?.label}</span>
                <div className="prologue-attack__values">
                  <strong>{playerValue}</strong>
                  <span>gegen</span>
                  <strong className="is-enemy">{enemyValue}</strong>
                </div>
                <div className="prologue-attack__meter" aria-hidden="true">
                  <span style={{ width: `${Math.round((playerValue / Math.max(1, playerValue + enemyValue)) * 100)}%` }} />
                  <span className="is-enemy" style={{ width: `${Math.round((enemyValue / Math.max(1, playerValue + enemyValue)) * 100)}%` }} />
                </div>
              </div>
              <div className="prologue-result__score">
                <span>{actionLabel(result.playerAction)}</span>
                <strong>{result.enemyDamage > 0 ? `${result.enemyDamage} Schaden verursacht` : `${result.playerDamage} Schaden erhalten`}</strong>
              </div>
              <p><RichGameText>{clashIndex === 0 ? 'Höherer Kartenwert bedeutet mehr Schaden.' : clashIndex === 1 ? 'Ein Konter gewinnt Gleichstände, kostet aber Energie.' : 'Du kennst jetzt den Kern: Karte, Stärke, Konsequenz.'}</RichGameText></p>
              <Button variant="primary" icon={<ArrowRight size={18} />} onClick={continueAfterResult}>
                {clashIndex === 2 ? 'Agent benennen' : 'Nächster Clash'}
              </Button>
            </div>
          )}
        </section>

        <div className="prologue-focus">
          <span className="prologue-label">{canPickStat ? 'Deine Karte · Stärke antippen' : playerAttacks ? 'Deine Karte' : `Abwehr mit ${STAT_META[category]?.label}`}</span>
          <div key={selectedCard?.id} className="prologue-focus__card">
            <Card
              card={selectedCard}
              context="game"
              curCategory={category}
              isPlayerTurn={playerAttacks}
              onStatClick={canPickStat ? setSelectedStat : undefined}
            />
          </div>
        </div>

        <aside className="prologue-enemy" aria-label="Gegnerkarte">
          <span className="prologue-label">{playerAttacks ? 'Gegner verteidigt' : 'Gegner greift an'}</span>
          {phase === 'result' ? (
            <div key="revealed" className="prologue-enemy__card is-revealed">
              <Card card={enemyCard} context="game" curCategory={category} isPlayerTurn={false} />
            </div>
          ) : (
            <div className="prologue-enemy__card prologue-enemy__back" aria-label="Verdeckte Karte">
              <span className="prologue-enemy__mark">AOC</span>
              <span className="prologue-enemy__hidden">Verdeckt</span>
            </div>
          )}
        </aside>
      </div>

      <div className="prologue-hand" role="group" aria-label="Deine Hand">
        {handCards.map((card, index) => {
          const offset = index - (handCards.length - 1) / 2;
          const active = String(card.id) === String(selectedCard?.id);
          return (
            <button
              key={card.id ?? card.name}
              type="button"
              className={`prologue-hand__card${active ? ' is-active' : ''}`}
              style={{ '--fan': offset, '--fan-abs': Math.abs(offset) }}
              aria-pressed={active}
              aria-label={`${card.name}${active ? ', ausgewählt' : ''}`}
              disabled={phase !== 'choose'}
              onClick={() => setSelectedCardId(card.id)}
            >
              <Card card={card} context="hand" />
            </button>
          );
        })}
      </div>
    </Screen>
  );
}
