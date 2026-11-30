/** The three setup screens, each lit up over a sample of the system's share screens. */
export const SETUP_STEPS = ['setup1', 'setup2', 'setup3'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** The screens of the first-run tutorial, in order. */
export type TutorialStep = 'intro' | SetupStep | 'try' | 'done';

export type TutorialEvent =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'skip' }
  | { type: 'later' }
  | { type: 'imported'; count: number }
  | { type: 'home' };

/** What follows a step: another step, or `null` when the tutorial is over. */
export function nextStep(step: TutorialStep, event: TutorialEvent): TutorialStep | null {
  if (step === 'intro' && event.type === 'start') return SETUP_STEPS[0];
  const setup = SETUP_STEPS.indexOf(step as SetupStep);
  if (setup >= 0 && event.type === 'next') return SETUP_STEPS[setup + 1] ?? 'try';
  if (setup >= 0 && event.type === 'skip') return 'try';
  if ((step === 'intro' || step === 'try') && event.type === 'later') return null;
  if (step === 'try' && event.type === 'imported') return event.count >= 1 ? 'done' : 'try';
  if (step === 'done' && event.type === 'home') return null;
  return step;
}

/** The tutorial opens by itself only until `onboarded` has been recorded. */
export function shouldAutoShow(onboarded: string | null): boolean {
  return onboarded !== '1';
}

/** The activity type that iOS reports when the share extension of this app was chosen. */
export const SHARE_EXTENSION_ACTIVITY = 'com.yjn279.mitakke.share';

/** The imported items matter only when the share extension of this app was chosen; closing the sheet or choosing anything else saves nothing. */
export function shouldImportAfterShare(result: { action: string; activityType?: string | null }): boolean {
  return result.action === 'sharedAction' && result.activityType === SHARE_EXTENSION_ACTIVITY;
}
