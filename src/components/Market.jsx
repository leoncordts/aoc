import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChartColumn, Hexagon, X } from 'lucide-react';
import cardsData from '../data/cards.json';
import { cardArtUrl, prepareArt } from '../logic/cardArt';
import { getPackSound } from '../logic/packSound';
import { OFFERS, PACK_TYPES, describePull, drawPack, revealOrder, stackRewards } from '../logic/packs';
import { dust } from './packEffects';
import PackOpening from './PackOpening';
import './MarketPacks.css';

const pool = [...cardsData.characters, ...cardsData.effects];
const art = id => import.meta.env.BASE_URL + 'packs/' + id + '.webp';
const number = new Intl.NumberFormat('de-DE');

function Offer({ offer, credits, onOpen }) {
  const foil = useRef(null);
  const canvas = useRef(null);
  const affordable = credits >= offer.cost;
  const price = number.format(offer.cost);
  useEffect(() => { dust(canvas.current, offer.ink); }, [offer]);

  function tilt(event) {
    if (event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    foil.current.style.setProperty('--ry', ((event.clientX - rect.left) / rect.width - .5) * 24 + 'deg');
    foil.current.style.setProperty('--rx', -((event.clientY - rect.top) / rect.height - .5) * 19 + 'deg');
  }

  return (
    <article className="bm-product" style={{
      '--tint': offer.ink, '--angle': offer.angle + 'deg', '--pack': 'url(' + art(offer.id) + ')',
    }}>
      <div className="bm-plinth" aria-hidden="true" onPointerMove={tilt}
        onPointerLeave={() => {
          foil.current.style.removeProperty('--rx');
          foil.current.style.removeProperty('--ry');
        }}>
        <canvas width="600" height="600" ref={canvas} />
        <span className="bm-foil" ref={foil}><img src={art(offer.id)} alt="" draggable={false} /></span>
      </div>
      <h2>{offer.name}</h2>
      <p>{offer.count} {offer.count === 1 ? 'Karte' : 'Karten'} · {offer.description}</p>
      <button type="button" className="bm-buy bm-button" disabled={!affordable}
        aria-label={offer.name + ' für ' + price + ' Credits öffnen'}
        onClick={event => {
          event.stopPropagation();
          onOpen(offer, foil.current);
        }}>
        <span><Hexagon size={17} /> {price} CR</span>
        <span>{affordable ? <>Öffnen <ArrowRight size={18} /></> : number.format(offer.cost - credits) + ' CR fehlen'}</span>
      </button>
    </article>
  );
}

function PackOdds({ dialog }) {
  return (
    <dialog className="bm-odds" aria-labelledby="market-odds-title" ref={dialog}
      onKeyDown={event => event.stopPropagation()}>
      <div className="bm-headline">
        <h2 id="market-odds-title">Dropraten</h2>
        <button type="button" className="bm-button" aria-label="Schließen" onClick={() => dialog.current.close()}><X /></button>
      </div>
      <p>Wahrscheinlichkeit pro Karte im Kaufpack</p>
      <table>
        <thead><tr><th>Typ</th>{OFFERS.map(offer => <th key={offer.id}>{offer.short}</th>)}</tr></thead>
        <tbody>
          {Object.entries(PACK_TYPES).reverse().map(([type, label]) => (
            <tr key={type}>
              <th scope="row">{label}</th>
              {OFFERS.map(offer => <td key={offer.id}>
                {offer.rates[type] ? number.format(offer.rates[type] / 10) + ' %' : '–'}
              </td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p>Jede Karte wird unabhängig gezogen. Black Market Override enthält keine Taktikkarten.</p>
    </dialog>
  );
}

export default function Market({
  credits, setCredits, inventory, setInventory, rewardPacks, setRewardPacks, onPackBought, restoreCard, plannedNames,
}) {
  const [opening, setOpening] = useState(null);
  const [muted, setMuted] = useState(false);
  const locked = useRef(false);
  const odds = useRef(null);
  const stacks = stackRewards(rewardPacks);

  function openPack(pack, element) {
    if (locked.current) return;
    const reward = pack.pack;
    if (reward ? !rewardPacks.includes(reward) : credits < pack.cost) return;
    const cards = reward ? reward.cards.map(card => restoreCard(card)).filter(Boolean) : drawPack(pack, pool);
    if (!cards.length) return;
    const entries = describePull(cards, inventory).map(entry => ({
      ...entry, planned: plannedNames?.has(entry.card.name),
    }));
    const from = element.getBoundingClientRect();
    locked.current = true;

    // Settle once on activation. No animation callback or skip can grant cards.
    if (reward) {
      setRewardPacks(previous => {
        const index = previous.indexOf(reward);
        return previous.filter((_, i) => i !== index);
      });
    } else {
      setCredits(previous => previous - pack.cost);
      onPackBought();
    }
    setInventory(previous => [...previous, ...entries.map(entry => entry.card)]);
    const ordered = revealOrder(entries);
    for (const { card } of ordered) prepareArt(cardArtUrl(card));
    setOpening({
      name: reward ? reward.name : pack.name, artwork: art(pack.id), ink: pack.ink, angle: pack.angle,
      entries: ordered, from, sound: getPackSound(muted),
    });
  }

  return (
    <main className="bm-market">
      <div className="bm-rail">
        <div className="bm-headline">
          <h1>Black Market</h1>
          <button type="button" className="bm-rates bm-button" onClick={() => odds.current.showModal()}>
            <ChartColumn size={17} /> Dropraten
          </button>
        </div>
        <section className="bm-products" aria-label="Kaufpacks">
          {OFFERS.map(pack => <Offer key={pack.id} offer={pack} credits={credits} onOpen={openPack} />)}
        </section>
        {stacks.length > 0 && (
          <section className="bm-rewards" aria-labelledby="earned-packs">
            <div className="bm-rewardTitle">
              <h2 id="earned-packs">Belohnungen</h2>
              <span className="bm-amount" aria-live="polite">{rewardPacks.length}</span>
            </div>
            <div className="bm-stacks">
              {stacks.map(stack => (
                <button key={stack.key} className="bm-stack bm-button" type="button"
                  style={{ '--tint': stack.ink }} aria-label={stack.pack.name + ' öffnen, ' + stack.amount + ' verfügbar'}
                  onClick={event => {
                    event.stopPropagation();
                    openPack(stack, event.currentTarget.querySelector('.bm-mini'));
                  }}>
                  <span className="bm-mini" aria-hidden="true">
                    {Array.from({ length: Math.min(stack.amount, 3) }, (_, i) =>
                      <img key={i} alt="" draggable={false} src={art(stack.id)} />)}
                  </span>
                  <span><b>{stack.pack.name}</b>
                    <small>{stack.amount} × {stack.pack.cards.length} {stack.pack.cards.length === 1 ? 'Karte' : 'Karten'}</small>
                  </span>
                  <ArrowRight size={20} />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <PackOdds dialog={odds} />
      {opening && <PackOpening opening={opening} muted={muted} onMute={setMuted} onClose={() => {
        locked.current = false;
        setOpening(null);
      }} />}
    </main>
  );
}
