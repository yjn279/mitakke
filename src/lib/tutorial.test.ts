import { SETUP_STEPS, nextStep, shouldAutoShow, shouldImportAfterShare, SHARE_EXTENSION_ACTIVITY } from './tutorial';

describe('nextStep', () => {
  it('start goes from the intro to the first setup screen, and next walks through all three to the try', () => {
    expect(nextStep('intro', { type: 'start' })).toBe('setup1');
    expect(nextStep('setup1', { type: 'next' })).toBe('setup2');
    expect(nextStep('setup2', { type: 'next' })).toBe('setup3');
    expect(nextStep('setup3', { type: 'next' })).toBe('try');
  });

  it('skip goes from any setup screen to the try', () => {
    for (const step of SETUP_STEPS) expect(nextStep(step, { type: 'skip' })).toBe('try');
  });

  it('skip and next do nothing outside the setup screens', () => {
    expect(nextStep('intro', { type: 'next' })).toBe('intro');
    expect(nextStep('try', { type: 'skip' })).toBe('try');
    expect(nextStep('done', { type: 'next' })).toBe('done');
  });

  it('later ends the tutorial from the intro and from the try', () => {
    expect(nextStep('intro', { type: 'later' })).toBeNull();
    expect(nextStep('try', { type: 'later' })).toBeNull();
  });

  it('one imported item or more completes the try; none keeps it', () => {
    expect(nextStep('try', { type: 'imported', count: 1 })).toBe('done');
    expect(nextStep('try', { type: 'imported', count: 3 })).toBe('done');
    expect(nextStep('try', { type: 'imported', count: 0 })).toBe('try');
  });

  it('home ends the tutorial from the done screen', () => {
    expect(nextStep('done', { type: 'home' })).toBeNull();
  });

  it('events that do not belong to a step change nothing', () => {
    expect(nextStep('intro', { type: 'imported', count: 1 })).toBe('intro');
    expect(nextStep('intro', { type: 'home' })).toBe('intro');
    expect(nextStep('try', { type: 'start' })).toBe('try');
    expect(nextStep('setup1', { type: 'later' })).toBe('setup1');
    expect(nextStep('done', { type: 'later' })).toBe('done');
    expect(nextStep('done', { type: 'imported', count: 1 })).toBe('done');
  });
});

describe('shouldAutoShow', () => {
  it('shows only when onboarded is not recorded as 1', () => {
    expect(shouldAutoShow(null)).toBe(true);
    expect(shouldAutoShow('')).toBe(true);
    expect(shouldAutoShow('0')).toBe(true);
    expect(shouldAutoShow('1')).toBe(false);
  });
});

describe('shouldImportAfterShare', () => {
  it('imports when this app\'s share extension was chosen', () => {
    expect(shouldImportAfterShare({ action: 'sharedAction', activityType: SHARE_EXTENSION_ACTIVITY })).toBe(true);
    expect(SHARE_EXTENSION_ACTIVITY).toBe('com.yjn279.mitakke.share');
  });

  it('does not import for other activities or when the sheet was only closed', () => {
    expect(shouldImportAfterShare({ action: 'sharedAction', activityType: 'com.apple.UIKit.activity.CopyToPasteboard' })).toBe(false);
    expect(shouldImportAfterShare({ action: 'sharedAction' })).toBe(false);
    expect(shouldImportAfterShare({ action: 'sharedAction', activityType: null })).toBe(false);
    expect(shouldImportAfterShare({ action: 'dismissedAction' })).toBe(false);
    expect(shouldImportAfterShare({ action: 'dismissedAction', activityType: SHARE_EXTENSION_ACTIVITY })).toBe(false);
  });
});
