import { useState } from 'react';
import CardView from './CardView';
import {
  Button,
  ChoiceGroup,
  PageHeader,
  Resource,
  Screen,
  Section,
  SegmentedControl,
  Stat,
  StatusBadge,
  StepIndicator,
  TextField,
} from './index';

export default function UiGallery({ sampleCard }) {
  const [choice, setChoice] = useState('solo');
  const [segment, setSegment] = useState('standard');

  return (
    <Screen className="ui-gallery">
      <PageHeader eyebrow="Interne Referenz" title="UI-System 2026" actions={<StepIndicator step={2} total={4} label="Fraktion" />}>
        <p>Verbindliche Bausteine für neue und migrierte Screens.</p>
      </PageHeader>
      <div className="ui-gallery__grid">
        <div>
          <Section title="Aktionen" description="Pro Ansicht gibt es genau eine dominante Hauptaktion.">
            <div className="ui-gallery__row">
              <Button variant="primary">Run starten</Button>
              <Button>Zurück</Button>
              <Button variant="danger">Run abbrechen</Button>
            </div>
          </Section>
          <Section title="Auswahl">
            <ChoiceGroup
              value={choice}
              onChange={setChoice}
              options={[
                { value: 'solo', label: 'Solo', meta: 'Eigener Run' },
                { value: 'coop', label: 'Co-op', meta: 'Gemeinsames Team' },
              ]}
              ariaLabel="Modus"
            />
            <SegmentedControl
              value={segment}
              onChange={setSegment}
              options={[{ value: 'standard', label: 'Standard' }, { value: 'daily', label: 'Daily' }]}
              label="Run-Typ"
            />
          </Section>
          <Section title="Eingabe und Status">
            <TextField label="Codename" placeholder="CODENAME" hint="Maximal 20 Zeichen." />
            <div className="ui-gallery__row">
              <Resource label="Integrität" value="500 / 500" />
              <StatusBadge label="Synergie" value="2 / 3" tone="var(--ui-accent)" />
            </div>
            <Stat label="Tech" value="85" />
          </Section>
        </div>
        <CardView card={sampleCard} />
      </div>
    </Screen>
  );
}
