import { MobileAds } from 'react-native-google-mobile-ads';

/**
 * Starts the Google Mobile Ads SDK once, at import time.
 *
 * Ad loads await this. Initializing from a component effect would lose a race: React runs
 * child effects before parent ones, so HomeScreen's first load() would fire before an
 * App-level initialize() had even started. BannerAd gets away without this because its
 * native view initializes the SDK itself; a programmatic load() has no such luck.
 *
 * Never rejects - a failed init just leaves ads unavailable, which callers already handle.
 */
export const adsReady = MobileAds()
  .initialize()
  .catch(error => {
    console.warn('[ads] SDK initialize failed', error);
    return null;
  });
