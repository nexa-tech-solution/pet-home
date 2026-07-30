import { StyleSheet, View } from 'react-native';
import React from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
} from 'react-native-google-mobile-ads';

const adUnitId = __DEV__
  ? TestIds.ADAPTIVE_BANNER
  : 'ca-app-pub-3012411444875177/4594575809';

const HomeScreen = () => {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.webViewArea,
          {
            paddingTop: insets.top,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <WebView
          source={{ uri: 'https://pet-simulator-sigma.vercel.app' }}
          style={styles.container}
          originWhitelist={['*']}
          // javaScriptEnabled
          // domStorageEnabled
        />
      </View>
      <View style={[styles.bannerArea, { paddingBottom: insets.bottom }]}>
        <BannerAd
          unitId={adUnitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webViewArea: {
    flex: 1,
  },
  bannerArea: {
    backgroundColor: '#fff',
  },
});
export default HomeScreen;
