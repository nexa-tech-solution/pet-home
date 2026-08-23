import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import {
  AdEventType,
  InterstitialAd,
  TestIds,
} from 'react-native-google-mobile-ads';
import { adsReady } from '../services/ads';

// INTERSTITIAL_VIDEO is optional in the library's typings, so fall back to the plain
// interstitial test unit rather than passing `undefined` to createForAdRequest.
const adUnitId = __DEV__
  ? TestIds.INTERSTITIAL_VIDEO ?? TestIds.INTERSTITIAL
  : Platform.select({
      ios: 'ca-app-pub-3012411444875177/6586983822',
      android: 'ca-app-pub-3012411444875177/8924997856',
    })!;

/**
 * Keeps one interstitial preloaded and shows it on demand.
 *
 * An interstitial instance is single-use, so the next request starts as soon as the
 * current ad is dismissed. `show` never blocks: with nothing loaded it reports failure
 * and warms the next request instead of making the user wait on a network round trip.
 */
export const useInterstitialAd = () => {
  const adRef = useRef<InterstitialAd | null>(null);
  const isLoadedRef = useRef(false);

  if (adRef.current === null) {
    adRef.current = InterstitialAd.createForAdRequest(adUnitId, {
      requestNonPersonalizedAdsOnly: true,
    });
  }

  useEffect(() => {
    const ad = adRef.current;
    if (!ad) {
      return;
    }

    const unsubscribers = [
      ad.addAdEventListener(AdEventType.LOADED, () => {
        isLoadedRef.current = true;
        if (__DEV__) {
          console.log('[ads] interstitial ready');
        }
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => {
        // Spent: the same instance cannot be shown twice. The library clears its own
        // load guard on CLOSED before notifying us, so requesting again here works.
        isLoadedRef.current = false;
        ad.load();
      }),
      ad.addAdEventListener(AdEventType.ERROR, error => {
        // No fill and network failures both land here. Staying unloaded is the correct
        // outcome - the next show() will retry rather than surfacing an error.
        isLoadedRef.current = false;
        console.warn('[ads] interstitial failed to load', error);
      }),
    ];

    // Requesting before the SDK is initialized silently never completes.
    let isActive = true;
    adsReady.then(() => {
      if (isActive) {
        ad.load();
      }
    });

    return () => {
      isActive = false;
      unsubscribers.forEach(unsubscribe => unsubscribe());
    };
  }, []);

  /** Shows the preloaded ad. Returns false when none was ready, having queued a fetch. */
  const show = useCallback(() => {
    const ad = adRef.current;
    if (!ad) {
      return false;
    }

    if (!isLoadedRef.current) {
      if (__DEV__) {
        console.log(
          '[ads] show() skipped - nothing loaded yet, requesting one',
        );
      }
      ad.load();
      return false;
    }

    // Cleared up front so a double tap cannot call show() twice on a spent instance;
    // CLOSED is what schedules the reload.
    isLoadedRef.current = false;
    ad.show();

    return true;
  }, []);

  return { show };
};
