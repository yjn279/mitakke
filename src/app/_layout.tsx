import { Stack } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Tutorial } from '../components/Tutorial';
import { TutorialContext } from '../components/TutorialContext';
import { shouldAutoShow } from '../lib/tutorial';
import { limitImageMemory } from '../meta/imageCache';

const ONBOARDED_KEY = 'onboarded';

limitImageMemory();

export default function RootLayout() {
  // Read synchronously so the first frame is already the right screen.
  const [tutorialOpen, setTutorialOpen] = useState(() => shouldAutoShow(Storage.getItemSync(ONBOARDED_KEY)));
  const context = useMemo(() => ({ open: () => setTutorialOpen(true) }), []);

  // The home screen is not mounted while the tutorial is open, so that nothing but the tutorial imports what the share extension saved.
  const finish = () => {
    Storage.setItemSync(ONBOARDED_KEY, '1');
    setTutorialOpen(false);
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <TutorialContext.Provider value={context}>
        {tutorialOpen ? <Tutorial onDone={finish} /> : <Stack screenOptions={{ headerShown: false }} />}
      </TutorialContext.Provider>
    </GestureHandlerRootView>
  );
}
