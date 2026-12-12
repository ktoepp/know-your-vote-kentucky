// Labels are human-first but keep click-scent with the browse filter's topic values
// (the words should survive the click to /bills?topic=X).
export const LANDING_TOPICS = [
  { label: 'Schools & education', topic: 'Education' },
  { label: 'Health care', topic: 'Healthcare' },
  { label: 'Roads & transportation', topic: 'Transportation' },
  { label: 'Budget & taxes', topic: 'Budget' },
  { label: 'Farms & agriculture', topic: 'Agriculture' },
  { label: 'Land, water & environment', topic: 'Environment' },
  { label: 'Crime & criminal justice', topic: 'Criminal Justice' },
] as const;

/**
 * Curated keyword searches ("Try searching") under the topic chips on /bills,
 * drawn from resident requests rather than search volume. These issues are
 * not classifier topics (KY_TOPICS), so they open /search instead of filtering in
 * place. Keep the list issue-neutral and balanced; edit freely. Labels are display
 * text, `q` is the search string.
 */
export const POPULAR_SEARCHES = [
  { label: 'Medicaid', q: 'Medicaid' },
  { label: "Women's health", q: "women's health" },
  { label: 'Child care', q: 'child care' },
  { label: 'Housing', q: 'housing' },
  { label: 'Data centers', q: 'data centers' },
  { label: 'Broadband', q: 'broadband' },
  { label: 'Energy', q: 'energy' },
  { label: 'Firearms', q: 'firearms' },
  { label: 'Elections', q: 'elections' },
  { label: 'Opioids', q: 'opioid' },
] as const;

export const LANDING_FEATURE_CARDS = [
  {
    title: 'Find your reps',
    body: 'Enter your address, see your House + Senate rep',
    href: '/members/map',
  },
  {
    title: 'Track bills',
    body: 'Browse and search bills & resolutions by topic',
    href: '/bills',
  },
  {
    title: 'Get notified',
    body: 'Email alerts when followed bills move',
    href: '/auth/login',
  },
] as const;
