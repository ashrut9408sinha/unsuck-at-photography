// The product events Unsuck records. Shared by the tracker (browser), /api/t (server) and Studio's Go live.
// Each event is counted per day and per anonymous device, so Go live can show usage, funnels and retention.
export const EVENTS = {
  app_open: 'Opened the app',
  welcome_view: 'Saw the welcome page',
  welcome_start: 'Welcome: Add your first shot',
  welcome_skip: 'Welcome: Skip',
  shot_added: 'Added a shot',
  swipe_challenge: 'Swiped to challenge',
  swipe_compare: 'Swiped to compare',
  swipe_roast: 'Swiped to roast',
  battle_sent: 'Challenge sent',
  friend_open: 'Friend opened a battle link',
  friend_played: 'Friend added their shot',
  verdict_view: 'Saw a battle verdict',
  share_result: 'Shared a result',
  rematch: 'Rematch / challenge back',
  compare_done: 'Got a compare verdict',
  compare_to_battle: 'Battled with the compare winner',
  roast_card: 'Got a roast card',
  roast_answered: 'Answered the roast question',
  roast_skipped: 'Skipped the roast question',
  voice_switch: 'Switched Judge voice',
  more_fixes: 'Opened more fixes',
  roast_to_battle: 'Challenged a friend from a roast',
  wait_roast_open: 'Opened the full wait-screen roast',
  stats_view: 'Opened You (stats)',
  theme_toggle: 'Toggled dark mode',
  photo_error: 'A photo failed to open',
} as const;
export type EventName = keyof typeof EVENTS;

// The main funnel, in order: each step counts devices that did it in the window
export const FUNNEL: EventName[] = ['app_open', 'shot_added', 'swipe_challenge', 'battle_sent', 'verdict_view', 'share_result'];
export const RESULT_EVENTS: EventName[] = ['verdict_view', 'compare_done', 'roast_card'];

// Days are India time, so 'today' matches the users' day
export const istDay = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
