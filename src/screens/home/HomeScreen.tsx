import { Platform, StyleSheet, View } from 'react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
} from 'react-native-google-mobile-ads';
import { useMediaPermissions } from '../../hooks/useMediaPermissions';
import { useInterstitialAd } from '../../hooks/useInterstitialAd';
import WebViewLoader from '../../components/WebViewLoader';

const adUnitId = __DEV__
  ? TestIds.ADAPTIVE_BANNER
  : Platform.select({
      ios: 'ca-app-pub-3012411444875177/5657045530',
      android: 'ca-app-pub-3012411444875177/4594575809',
    })!;

const WEB_APP_URI = 'https://pet-simulator-sigma.vercel.app';

/**
 * Ad bridge contract. The page half lives in the `pet-simulator` repo, in
 * `src/utils/helpers/native-bridge.helper.ts`; these strings are duplicated there and
 * must be changed in both places together.
 */
const BRIDGE_SOURCE = 'pet-simulator';
const AD_EVENT = 'petshell:ad';

type AdRequest = {
  source: string;
  type: string;
  trigger?: string;
};

/**
 * Backstop for the splash. A WebView that never finishes - captive wifi, a dead host - fires
 * no load event at all, and a splash with no exit would be indistinguishable from a hang.
 */
const LOAD_TIMEOUT_MS = 15_000;

const HomeScreen = () => {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView>(null);
  const { show } = useInterstitialAd();
  const [isLoading, setIsLoading] = useState(true);
  const [progress, setProgress] = useState(0);

  useMediaPermissions();

  useEffect(() => {
    const timeout = setTimeout(() => setIsLoading(false), LOAD_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, []);

  /**
   * Answers an ad request from the page. The page owns the daily cap, so it needs to know
   * whether an ad actually ran - a request that found no fill must not cost the user a slot.
   */
  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let request: AdRequest;
      try {
        request = JSON.parse(event.nativeEvent.data);
      } catch {
        // The postMessage channel is shared with any script on the page.
        return;
      }

      if (request?.source !== BRIDGE_SOURCE || request.type !== 'ad:show') {
        return;
      }

      const detail = {
        type: show() ? 'ad:shown' : 'ad:unavailable',
        trigger: request.trigger,
      };

      if (__DEV__) {
        console.log('[ads] bridge request', request.trigger, '->', detail.type);
      }

      webViewRef.current?.injectJavaScript(
        `window.dispatchEvent(new CustomEvent('${AD_EVENT}', { detail: ${JSON.stringify(
          detail,
        )} })); true;`,
      );
    },
    [show],
  );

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
          ref={webViewRef}
          source={{ uri: WEB_APP_URI }}
          style={styles.container}
          originWhitelist={['*']}
          onMessage={handleMessage}
          onLoadProgress={({ nativeEvent }) =>
            setProgress(nativeEvent.progress)
          }
          // Only ever hides the splash, never re-shows it: onLoadEnd also fires for
          // in-page navigations, and covering a running game would be worse than useless.
          // Fires on failure too, so a broken load reveals the WebView's own error page.
          onLoadEnd={() => setIsLoading(false)}
          // javaScriptEnabled
          // domStorageEnabled
        />
        <WebViewLoader visible={isLoading} progress={progress} />
      </View>
      <View style={[styles.bannerArea]}>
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
