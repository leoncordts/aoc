import { useId, useState } from 'react';
import { ChevronDown, Shield, Sword } from 'lucide-react';

function VersusMark() {
  return (
    <svg className="clash-recap__vs" viewBox="0 0 158 108" fill="currentColor" role="img" aria-label="VS">
      <path d="M8 14H35L32 69L54 14H81L45 94H11Z" />
      <path transform="translate(6)" d="M144 40H118L119 35Q120 30 114 30Q108 30 107 36Q106 40 112 43L128 52Q141 59 137 73Q132 95 102 95Q68 95 73 70L74 65H100L99 70Q98 78 105 78Q111 78 112 73Q114 68 108 65L91 55Q78 48 82 34Q87 12 118 12Q151 12 145 36Z" />
      <path fill="var(--match-red)" d="M94 0H99L52 108H47Z" />
    </svg>
  );
}

function DamageFormula({ row, breakdown }) {
  if (row.key === 'stats') {
    return (
      <>
        <span className="clash-step__attack">{breakdown.attacker}<Sword aria-label="Angriff" /></span>
        <span className="clash-step__operator"> − </span>
        <span className="clash-step__block">{breakdown.defender}<Shield aria-label="Abwehr" /></span>
      </>
    );
  }
  return row.parts.map(({ value, tone }, index) => (
    <span key={index} className={`clash-step__term--${tone}`}>{value}</span>
  ));
}

export default function ClashRecap({ clash, defense, hpLost }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const { damageBreakdown: breakdown, dmgP, dmgA } = clash;
  if (!breakdown?.rows) return <VersusMark />;

  // Use the combat snapshot, including its rounding, even after the HP bars have updated.
  const { margin, damage, afterAllIn, afterCrisis, baseDamage } = breakdown;
  const rows = breakdown.rows.filter(({ key }) => {
    if (key === 'stats') return true;
    if (!damage) return false;
    if (key === 'base') return true;
    if (key === 'allin') return afterAllIn !== baseDamage;
    if (key === 'crisis') return afterCrisis !== afterAllIn;
    return key === 'defense' && margin > 0;
  });
  const target = dmgP ? 'Du verlierst' : dmgA ? 'Gegner verliert' : margin === 0 ? 'Gleichstand' : 'Block hält';
  const before = Math.floor(dmgP ? clash.oldPHP : clash.oldAHP);
  const after = Math.floor(dmgP ? clash.newPHP : clash.newAHP);

  return (
    <section className="clash-recap">
      <VersusMark />
      <div className="clash-recap__outcome">
        {target} <strong>{hpLost} HP</strong>
        {damage > hpLost && <small>Treffer mit {damage} Schaden</small>}
      </div>
      <button
        type="button"
        className="clash-recap__toggle"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded(open => !open)}
      >
        Rechenweg <ChevronDown size={15} aria-hidden="true" />
      </button>
      <div id={detailsId} className="clash-recap__details" aria-hidden={!expanded}>
        <table aria-label="Schadensberechnung">
          <tbody>
            {rows.map(row => (
              <tr key={row.key}>
                <th scope="row">{row.key === 'stats' ? 'Differenz' : row.key === 'defense' ? defense : row.label}</th>
                <td className={row.parts.length > 5 ? 'is-long' : undefined}>
                  <DamageFormula row={row} breakdown={breakdown} />
                </td>
                <td className="clash-step__operator">=</td>
                <td className={row.key === 'stats' ? 'clash-recap__margin' : undefined}>{row.result.replace('-', '−')}</td>
              </tr>
            ))}
          </tbody>
          {damage > 0 && (
            <tfoot>
              <tr>
                <th scope="row">{dmgP ? 'Du' : 'Gegner'}</th>
                <td colSpan={3}>{breakdown.damageToAttacker > 0 && 'Konter · '}{before} → {after} HP</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
