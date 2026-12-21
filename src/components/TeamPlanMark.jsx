import { UsersRound } from 'lucide-react';
import './TeamPlanHighlight.css';

export function TeamPlanIcon({ size = 20 }) {
  return <UsersRound size={size} strokeWidth={2.25} aria-hidden="true" />;
}

export default function TeamPlanMark() {
  return (
    <span className="team-plan-mark" role="img" aria-label="Im aktiven Teamplan" title="Im aktiven Teamplan">
      <TeamPlanIcon size={21} />
    </span>
  );
}
