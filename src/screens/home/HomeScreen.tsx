import { Platform, StyleSheet, View } from 'react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  BannerAd,
  BannerAdSize,
  TestIds,
} from 'react-native-google-mobile-ads';
import { useMediaPermissions } from '../../hooks/useMediaPermissions';
import { useDailyReminder } from '../../hooks/useDailyReminder';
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
  useDailyReminder();

  useEffect(() => {
    const timeout = setTimeout(() => setIsLoading(false), LOAD_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, []);

  /**
   * Hands the safe area to the page as CSS variables.
   *
   * The WebView fills the screen so the page's background reaches the status bar, which
   * makes the inset the page's problem - it has to pad its own content off the notch. CSS
   * `env(safe-area-inset-*)` would be the obvious source, but Android's WebView leaves it
   * at zero regardless of viewport-fit, so the values are pushed in from here instead. The
   * page keeps `env()` as its fallback, for when it is served as a plain website.
   */
  const safeAreaScript = useMemo(
    () =>
      `(function () {
        var root = document.documentElement;
        if (!root) { return; }
        root.style.setProperty('--safe-area-top', '${insets.top}px');
        root.style.setProperty('--safe-area-bottom', '${insets.bottom}px');
        root.style.setProperty('--safe-area-left', '${insets.left}px');
        root.style.setProperty('--safe-area-right', '${insets.right}px');
      })();
      true;`,
    [insets.top, insets.bottom, insets.left, insets.right],
  );

  const injectSafeArea = useCallback(() => {
    webViewRef.current?.injectJavaScript(safeAreaScript);
  }, [safeAreaScript]);

  // Insets arrive after the first render and change on rotation, both of which land after
  // the page has loaded - `injectedJavaScriptBeforeContentLoaded` alone would leave the
  // page holding whatever was measured before it had a WebView to measure.
  useEffect(injectSafeArea, [injectSafeArea]);

  /**
   * Answers an ad request from the page. The page owns the daily cap and pays out coins, so
   * it needs to know whether an ad actually reached the screen - a request that found no
   * fill, or one the SDK accepted and then failed to present, must cost the user nothing.
   *
   * Async because that answer is only trustworthy once the ad is up: `show` waits out a load
   * in flight and then the presentation itself, which together stay inside the page's own
   * reply timeout.
   */
  const handleMessage = useCallback(
    async (event: WebViewMessageEvent) => {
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
        type: (await show()) ? 'ad:shown' : 'ad:unavailable',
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
      <View style={styles.webViewArea}>
        <WebView
          ref={webViewRef}
          source={{ uri: WEB_APP_URI }}
          style={styles.container}
          originWhitelist={['*']}
          onMessage={handleMessage}
          // The page draws its own background edge to edge, so WKWebView must not inset
          // the content on top of the padding the page already applies.
          contentInsetAdjustmentBehavior="never"
          injectedJavaScriptBeforeContentLoaded={safeAreaScript}
          onLoadProgress={({ nativeEvent }) =>
            setProgress(nativeEvent.progress)
          }
          // Only ever hides the splash, never re-shows it: onLoadEnd also fires for
          // in-page navigations, and covering a running game would be worse than useless.
          // Fires on failure too, so a broken load reveals the WebView's own error page.
          onLoadEnd={() => {
            setIsLoading(false);
            // Belt and braces: the before-content injection runs against a document that
            // barely exists, and this effect's own first run predates the load entirely.
            // A navigation within the page also lands here, with the variables reset.
            injectSafeArea();
          }}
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
