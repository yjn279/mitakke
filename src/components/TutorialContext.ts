import { createContext, useContext } from 'react';

/** Opens the tutorial from anywhere in the app. */
export const TutorialContext = createContext<{ open: () => void } | null>(null);

export function useTutorial() {
  const value = useContext(TutorialContext);
  if (!value) throw new Error('useTutorial must be used inside TutorialContext');
  return value;
}
