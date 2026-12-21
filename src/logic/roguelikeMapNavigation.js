/** Match an interrupted encounter against the current deterministic map. */
export function findPendingEncounterNodeId(currentColumn, pendingEncounter) {
  if (!Array.isArray(currentColumn) || !pendingEncounter) return null;

  const pendingStep = Number(pendingEncounter.step);
  const candidates = Number.isFinite(pendingStep)
    ? currentColumn.filter(node => Number(node.step) === pendingStep)
    : currentColumn;
  if (candidates.length === 0) return null;

  const sameId = candidates.find(node => node.id === pendingEncounter.id
    && (!pendingEncounter.type || node.type === pendingEncounter.type));
  if (sameId) return sameId.id;

  const sameSignature = candidates.find(node => node.type === pendingEncounter.type
    && pendingEncounter.target
    && node.target === pendingEncounter.target);
  if (sameSignature) return sameSignature.id;

  const sameUniqueType = candidates.filter(node => node.type === pendingEncounter.type);
  if (sameUniqueType.length === 1) return sameUniqueType[0].id;

  return null;
}
