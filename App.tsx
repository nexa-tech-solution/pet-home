// App.tsx
import React from 'react';
import { StatusBar } from 'react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';
import HomeScreen from './src/screens/home/HomeScreen';

const App = () => {
  return (
    <SafeAreaProvider>
      {/* Translucent so the page's background reaches the top of the screen on Android;
          HomeScreen hands the resulting inset to the page to pad its content off. */}
      <StatusBar
        barStyle="dark-content"
        backgroundColor="transparent"
        translucent
      />
      <HomeScreen />
    </SafeAreaProvider>
  );
};

export default App;
