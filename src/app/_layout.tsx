import { Stack } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Onboarding } from '../components/Onboarding';

const ONBOARDED_KEY = 'onboarded';

export default function RootLayout() {
  // Read synchronously so the first frame is already the right screen.
  const [onboarded, setOnboarded] = useState(() => Storage.getItemSync(ONBOARDED_KEY) === '1');

  const finish = () => {
    Storage.setItemSync(ONBOARDED_KEY, '1');
    setOnboarded(true);
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="dark" />
      {onboarded ? <Stack screenOptions={{ headerShown: false }} /> : <Onboarding onDone={finish} />}
    </GestureHandlerRootView>
  );
}
