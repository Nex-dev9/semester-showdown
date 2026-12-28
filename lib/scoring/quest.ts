// Approximate road distances from Calgary, in km.
const STOPS = [
  ["Calgary", 0], ["Canmore", 105], ["Banff", 128], ["Lake Louise", 185], ["Golden", 265], ["Revelstoke", 413],
  ["Kamloops", 625], ["Vancouver", 975], ["Seattle", 1205], ["Portland", 1485], ["San Francisco", 2505],
  ["Los Angeles", 3120], ["San Diego", 3315], ["Cabo San Lucas", 4980],
] as const;
const KM_PER_STEP = 0.00076;
export function quest(totalSteps: number) {
  const km = totalSteps * KM_PER_STEP;
  const i = STOPS.findLastIndex(([, at]) => at <= km);
  const [from, fromKm] = STOPS[i];
  const next = STOPS[i + 1] ?? null;
  return {
    km, last: from, next: next?.[0] ?? null, kmToNext: next ? next[1] - km : 0,
    share: next ? (km - fromKm) / (next[1] - fromKm) : 1,
  };
}
