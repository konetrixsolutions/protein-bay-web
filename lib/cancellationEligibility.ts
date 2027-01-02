export const CANCELLATION_WINDOW_MS = 6 * 60 * 60 * 1000;

export const getCancellationCutoff = (createdAt?: string) => {
  if (!createdAt) return null;
  const createdTimestamp = Date.parse(createdAt);
  return Number.isFinite(createdTimestamp) ? createdTimestamp + CANCELLATION_WINDOW_MS : null;
};

export const isCancellationWindowOpen = (createdAt?: string, now = Date.now()) => {
  const cutoff = getCancellationCutoff(createdAt);
  return cutoff !== null && now < cutoff;
};
