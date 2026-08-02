import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * Splash shown over the WebView until the page is up.
 *
 * The gradient deliberately repeats the web home screen's own sky
 * (`from-sky-300 via-blue-100 to-white`), so the swap from splash to page reads as the
 * clouds settling rather than as two different screens. Keep the stops below in sync with
 * `pet-simulator`'s home page if that background ever changes.
 */
const SKY_TOP = '#7DD3FC';
const SKY_MID = '#DBEAFE';
const SKY_BOTTOM = '#FFFFFF';
const ACCENT = '#2563EB';

type WebViewLoaderProps = {
  /** Flip to false when the page is ready; the splash fades itself out and unmounts. */
  visible: boolean;
  /** 0..1, straight from the WebView's own load progress. */
  progress: number;
};

/** One puffy cloud: a rounded base with two lobes, drifting across on its own clock. */
const Cloud = ({
  top,
  scale,
  opacity,
  duration,
  delay,
}: {
  top: number;
  scale: number;
  opacity: number;
  duration: number;
  delay: number;
}) => {
  const { width } = useWindowDimensions();
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(drift, {
        toValue: 1,
        duration,
        delay,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    animation.start();

    return () => animation.stop();
  }, [delay, drift, duration]);

  const translateX = drift.interpolate({
    inputRange: [0, 1],
    // Starts fully off the left edge and leaves fully off the right, so neither end of the
    // loop shows a cloud popping into existence.
    outputRange: [-160 * scale, width + 160 * scale],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.cloud,
        { top, opacity, transform: [{ translateX }, { scale }] },
      ]}
    >
      <View style={styles.cloudBase} />
      <View style={[styles.cloudLobe, styles.cloudLobeLeft]} />
      <View style={[styles.cloudLobe, styles.cloudLobeRight]} />
    </Animated.View>
  );
};

export const WebViewLoader = ({ visible, progress }: WebViewLoaderProps) => {
  // Kept mounted for one extra beat after `visible` drops, to let the fade finish.
  const [isMounted, setIsMounted] = useState(visible);
  const fade = useRef(new Animated.Value(1)).current;
  const float = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setIsMounted(true);
      fade.setValue(1);
      return;
    }

    const animation = Animated.timing(fade, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished) {
        setIsMounted(false);
      }
    });

    return () => animation.stop();
  }, [fade, visible]);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => animation.stop();
  }, [float]);

  useEffect(() => {
    // A hair of fill from the start: a bar sitting at literal zero looks broken while the
    // first bytes are still in flight.
    const animation = Animated.timing(bar, {
      toValue: Math.min(Math.max(progress, 0.08), 1),
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    animation.start();

    return () => animation.stop();
  }, [bar, progress]);

  if (!isMounted) {
    return null;
  }

  const lift = float.interpolate({ inputRange: [0, 1], outputRange: [0, -16] });
  // The shadow shrinks as the logo rises - the cue that sells the hop as real height.
  const shadowScale = float.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.78],
  });
  const shadowOpacity = float.interpolate({
    inputRange: [0, 1],
    outputRange: [0.18, 0.08],
  });

  return (
    <Animated.View
      style={[styles.container, { opacity: fade }]}
      // Swallows taps while the page behind is still blank, and stops intercepting them the
      // moment we start fading out.
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={SKY_TOP} />
            <Stop offset="0.55" stopColor={SKY_MID} />
            <Stop offset="1" stopColor={SKY_BOTTOM} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#sky)" />
      </Svg>

      <Cloud top={80} scale={1} opacity={0.85} duration={26000} delay={0} />
      <Cloud top={168} scale={0.65} opacity={0.6} duration={34000} delay={2400} />
      <Cloud top={300} scale={0.85} opacity={0.45} duration={30000} delay={6000} />

      <View style={styles.stage}>
        <Animated.View
          style={[
            styles.logoShadow,
            { opacity: shadowOpacity, transform: [{ scaleX: shadowScale }] },
          ]}
        />
        <Animated.View style={{ transform: [{ translateY: lift }] }}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>

        <Text style={styles.title}>PetPal</Text>

        <View style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { transform: [{ scaleX: bar }] }]}
          />
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stage: {
    alignItems: 'center',
  },
  logo: {
    width: 132,
    height: 132,
  },
  logoShadow: {
    position: 'absolute',
    // Pinned just under the logo's resting position, where a ground shadow belongs.
    top: 132,
    width: 96,
    height: 14,
    borderRadius: 999,
    backgroundColor: '#0F172A',
  },
  title: {
    marginTop: 28,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: ACCENT,
  },
  progressTrack: {
    marginTop: 18,
    width: 168,
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(37, 99, 235, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: ACCENT,
    // Without this the bar would grow out from its middle in both directions.
    transformOrigin: 'left',
  },
  cloud: {
    position: 'absolute',
    left: 0,
    width: 140,
    height: 52,
  },
  cloudBase: {
    position: 'absolute',
    bottom: 0,
    width: 140,
    height: 34,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  cloudLobe: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  cloudLobeLeft: {
    left: 22,
    bottom: 16,
    width: 48,
    height: 48,
  },
  cloudLobeRight: {
    left: 62,
    bottom: 22,
    width: 62,
    height: 62,
  },
});

export default WebViewLoader;
