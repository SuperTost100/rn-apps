import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, View } from 'react-native';

import { useTheme } from '../hooks/useTheme';
import { Text } from './Text';

const liveIndicatorSize = 8;

interface Props {
  showText?: boolean;
}

export const LiveIndicator = ({ showText }: Props) => {
  const { spacing, colors, fontSizes } = useTheme();
  const { t } = useTranslation();
  const anim = useRef(new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim.current, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
          easing: Easing.out(Easing.ease),
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        marginEnd: spacing[2],
      }}
    >
      <View style={{ position: 'relative', marginEnd: spacing[2] }}>
        <Animated.View
          style={{
            backgroundColor: colors.dangerSolid,
            width: liveIndicatorSize,
            height: liveIndicatorSize,
            borderRadius: liveIndicatorSize,
            opacity: anim.current,
            transform: [
              {
                scale: anim.current.interpolate({
                  inputRange: [0, 1],
                  outputRange: [2.5, 1],
                }),
              },
            ],
          }}
        />
        <View
          style={{
            backgroundColor: colors.dangerSolid,
            width: liveIndicatorSize,
            height: liveIndicatorSize,
            borderRadius: liveIndicatorSize,
            position: 'absolute',
          }}
        />
      </View>
      {showText && (
        <Text variant="secondaryText" style={{ fontSize: fontSizes.xs }}>
          {t('common.live')}
        </Text>
      )}
    </View>
  );
};
