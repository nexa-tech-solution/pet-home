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
 * Backoff between retries of a failed load: 2s, 4s, 8s... capped at a minute.
 *
 * A load that fails and is never retried leaves the app permanently ad-less, since nothing
 * else requests one until an ad is dismissed - and none can be dismissed if none ever loads.
 */
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 60_000;

/** How long `show` rides an in-flight load before giving up on this particular request. */
const LOAD_WAIT_MS = 3_000;

/**
 * How long to wait for OPENED after handing the ad to the SDK. Presentation is local, so
 * this only ever expires on a failure the SDK reports through neither OPENED nor ERROR.
 */
const PRESENT_TIMEOUT_MS = 5_000;

// Both budgets together stay under the web's own 10s reply timeout, so the page never
// times out on a request the shell is still honestly working on.

/**
 * Keeps one interstitial preloaded and shows it on demand.
 *
 * `show` resolves only once the ad is actually on screen, because the caller pays coins
 * against the answer: the library's `show()` rejects on iOS when there is no view controller
 * to present from, and a presentation that fails after that reports through ERROR. Both land
 * after a naive caller would already have counted the impression.
 *
 * An interstitial instance is single-use, so the next request starts as soon as the current
 * ad is dismissed, and a failed load is retried with backoff rather than left to rot.
 */
export const useInterstitialAd = () => {
  const adRef = useRef<InterstitialAd | null>(null);
  const isLoadedRef = useRef(false);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  /** Waiters for the next load outcome, so `show` can ride a request already in flight. */
  const loadWaitersRef = useRef<((loaded: boolean) => void)[]>([]);
  /** Settles the `show` in progress: true once the ad is on screen, false if it never got there. */
  const presentWaiterRef = useRef<((shown: boolean) => void) | null>(null);

  if (adRef.current === null) {
    adRef.current = InterstitialAd.createForAdRequest(adUnitId, {
      requestNonPersonalizedAdsOnly: true,
    });
  }

  const settleLoadWaiters = useCallback((loaded: boolean) => {
    const waiters = loadWaitersRef.current;
    loadWaitersRef.current = [];
    waiters.forEach(waiter => waiter(loaded));
  }, []);

  const settlePresentWaiter = useCallback((shown: boolean) => {
    const waiter = presentWaiterRef.current;
    presentWaiterRef.current = null;
    waiter?.(shown);
  }, []);

  /**
   * Requests an ad now, cancelling any pending retry. The library ignores this while a load
   * is already in flight or an ad is banked, so callers do not have to track that themselves.
   */
  const requestLoad = useCallback(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    // Requesting before the SDK is initialized silently never completes.
    adsReady.then(() => adRef.current?.load());
  }, []);

  const scheduleRetry = useCallback(() => {
    if (retryTimerRef.current !== null) {
      return;
    }

    const delay = Math.min(
      RETRY_BASE_MS * 2 ** retryCountRef.current,
      RETRY_MAX_MS,
    );
    retryCountRef.current += 1;

    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      requestLoad();
    }, delay) as unknown as number;
  }, [requestLoad]);

  useEffect(() => {
    const ad = adRef.current;
    if (!ad) {
      return;
    }

    const unsubscribers = [
      ad.addAdEventListener(AdEventType.LOADED, () => {
        isLoadedRef.current = true;
        retryCountRef.current = 0;
        settleLoadWaiters(true);
        if (__DEV__) {
          console.log('[ads] interstitial ready');
        }
      }),
      ad.addAdEventListener(AdEventType.OPENED, () => {
        // The impression the caller is paid against. Nothing before this point proves the
        // ad reached the screen.
        settlePresentWaiter(true);
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => {
        // Spent: the same instance cannot be shown twice. The library clears its own
        // load guard on CLOSED before notifying us, so requesting again here works.
        isLoadedRef.current = false;
        requestLoad();
      }),
      ad.addAdEventListener(AdEventType.ERROR, error => {
        // Three different failures land here: no fill, a network failure, and a
        // presentation that was accepted and then failed. The last one is why this
        // settles the pending show - the ad never appeared, so nothing is owed.
        isLoadedRef.current = false;
        settlePresentWaiter(false);
        settleLoadWaiters(false);
        console.warn('[ads] interstitial failed', error);
        scheduleRetry();
      }),
    ];

    requestLoad();

    return () => {
      unsubscribers.forEach(unsubscribe => unsubscribe());
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      settleLoadWaiters(false);
      settlePresentWaiter(false);
    };
  }, [requestLoad, scheduleRetry, settleLoadWaiters, settlePresentWaiter]);

  /** Resolves true if an ad lands within the budget, false if it does not. */
  const waitForLoad = useCallback(
    () =>
      new Promise<boolean>(resolve => {
        let isSettled = false;
        const settle = (loaded: boolean) => {
          if (isSettled) {
            return;
          }
          isSettled = true;
          clearTimeout(timeout);
          resolve(loaded);
        };

        const timeout = setTimeout(() => settle(false), LOAD_WAIT_MS);
        loadWaitersRef.current.push(settle);
      }),
    [],
  );

  /**
   * Shows an ad, resolving true only once it is on screen.
   *
   * Waits out a load already in flight rather than reporting failure the instant the user
   * gets ahead of the preload, which is the common case on the first tap after launch.
   */
  const show = useCallback(async () => {
    const ad = adRef.current;
    if (!ad) {
      return false;
    }

    if (!isLoadedRef.current) {
      if (__DEV__) {
        console.log('[ads] show() waiting on a load');
      }
      requestLoad();

      if (!(await waitForLoad())) {
        return false;
      }
    }

    // Cleared up front so a double tap cannot call show() twice on a spent instance;
    // CLOSED is what schedules the reload.
    isLoadedRef.current = false;

    const presented = new Promise<boolean>(resolve => {
      const timeout = setTimeout(() => {
        presentWaiterRef.current = null;
        resolve(false);
      }, PRESENT_TIMEOUT_MS);

      presentWaiterRef.current = shown => {
        clearTimeout(timeout);
        resolve(shown);
      };
    });

    try {
      await ad.show();
    } catch (error) {
      // iOS rejects here when there is no view controller to present from, or when the
      // native side no longer holds the ad. Neither fires ERROR, so settle it by hand.
      console.warn('[ads] interstitial failed to present', error);
      settlePresentWaiter(false);
      // The ad may well still be banked natively - trust the library over our mirror,
      // and only go back to the network when it is genuinely gone.
      isLoadedRef.current = ad.loaded;
      if (!ad.loaded) {
        requestLoad();
      }
    }

    return presented;
  }, [requestLoad, settlePresentWaiter, waitForLoad]);

  return { show };
};
