export const ONBOARDING_VERSION = 2;

export const DEFAULT_ONBOARDING = Object.freeze({
  version: ONBOARDING_VERSION,
  status: 'new',
  step: 0,
});

const hasActiveRun = runs => Object.values(runs || {}).some(Boolean);

export function isEstablishedPlayer({ avatarCard, allRuns, stats, metaStats } = {}) {
  const completedMatches = Number(stats?.wins || 0) + Number(stats?.losses || 0);
  const trackedMatches = Number(metaStats?.total_wins || 0) + Number(metaStats?.total_losses || 0);
  return Boolean(avatarCard) || hasActiveRun(allRuns) || completedMatches > 0 || trackedMatches > 0;
}

export function getOnboardingState(metaStats = {}, context = {}) {
  const stored = metaStats?.onboarding;
  if (stored?.version === ONBOARDING_VERSION && ['new', 'prologue', 'complete'].includes(stored.status)) {
    return {
      version: ONBOARDING_VERSION,
      status: stored.status,
      step: Math.max(0, Math.min(3, Number(stored.step) || 0)),
    };
  }
  if (isEstablishedPlayer({ ...context, metaStats })) {
    return { version: ONBOARDING_VERSION, status: 'complete', step: 3 };
  }
  return { ...DEFAULT_ONBOARDING };
}

export function shouldStartPrologue(context = {}) {
  return getOnboardingState(context.metaStats, context).status !== 'complete';
}

export function withOnboarding(metaStats = {}, patch = {}) {
  const current = getOnboardingState(metaStats);
  return {
    ...metaStats,
    onboarding: {
      ...current,
      ...patch,
      version: ONBOARDING_VERSION,
    },
  };
}
