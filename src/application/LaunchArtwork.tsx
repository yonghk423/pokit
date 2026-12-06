import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useAnimatedValue } from 'react-native';

export function LaunchArtwork({ onReady }: { onReady: () => void }) {
  const tint = useAnimatedValue(0);
  const [inkVisible, setInkVisible] = useState(false);
  const [colorVisible, setColorVisible] = useState(false);

  useEffect(() => {
    if (!inkVisible || !colorVisible) return;
    onReady();
    const animation = Animated.timing(tint, {
      toValue: 1,
      duration: 3000,
      easing: Easing.quad,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [inkVisible, colorVisible, onReady, tint]);

  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.screen]}>
    <View style={styles.artwork}>
      <Image source={require('../../assets/splash-store-counter.png')} contentFit="contain"
        style={StyleSheet.absoluteFill} onDisplay={() => setInkVisible(true)} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: tint }]}>
        <Image source={require('../../assets/splash-store-counter-color.webp')} contentFit="contain"
          style={StyleSheet.absoluteFill} onDisplay={() => setColorVisible(true)} />
      </Animated.View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { zIndex: 101, backgroundColor: '#F9F5F6', alignItems: 'center', justifyContent: 'center' },
  artwork: { width: '78%', height: '78%' },
});
