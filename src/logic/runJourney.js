// Checkpoints contain only data needed to reopen an interrupted run.
export function getRunCheckpoint(run) {
  if (!run) return 'none';
  if (run.pendingReward) return 'reward';
  if (run.pendingEvent) return 'event';
  if (run.pendingEncounter) return 'encounter';
  return 'map';
}

export function getInitialRunSelection(inventory = [], presets = [], avatar = null) {
  const byName = new Map();
  for (const card of inventory) {
    if (card && (!byName.has(card.name) || (card.level || 1) > (byName.get(card.name).level || 1))) {
      byName.set(card.name, card);
    }
  }
  for (const preset of [...presets].reverse()) {
    const chars = [...new Set(preset.chars || [])].map(name => byName.get(name)).filter(card =>
      card && card.type !== 'effect' && card.buff === undefined && card.id !== 'avatar' && card.name !== avatar?.name);
    const effs = [...new Set(preset.effs || [])].map(name => byName.get(name)).filter(card => card?.type === 'effect');
    if (chars.length === 5 && effs.length === 2 && chars.reduce((sum, card) => sum + (card.gti || 0), 0) <= 450) {
      return { chars, effs };
    }
  }
  return { chars: [], effs: [] };
}

export function restoreRunSelection(inventory = [], saved = {}, avatar = null) {
  const byName = new Map(inventory.filter(Boolean).map(card => [card.name, card]));
  const chars = [...new Set(saved.chars || [])].map(name => byName.get(name)).filter(card =>
    card && card.type !== 'effect' && card.buff === undefined && card.id !== 'avatar' && card.name !== avatar?.name).slice(0, 5);
  const effs = [...new Set(saved.effs || [])].map(name => byName.get(name)).filter(card => card?.type === 'effect').slice(0, 2);
  return { chars, effs };
}
