import {
  Children,
  PropsWithChildren,
  ReactElement,
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '../hooks/useTheme';
import { TabProps } from './Tab';

interface Props {
  selectedIndexes?: number[];
  /**
   * The colour behind the tabs. When set, the side that has more tabs fades
   * into it over 48 px.
   */
  fadeColor?: string;
  /**
   * Continuous swipe position from MaterialTopTabBarProps. When given, a
   * single underline slides smoothly between tabs while swiping.
   */
  indicatorPosition?: Animated.AnimatedInterpolation<number>;
  /** Colour of the sliding underline (default: theme.colors.tabUnderline) */
  indicatorColor?: string;
}

/** The width of the fade at a scrolling edge */
const FADE_WIDTH = 48;
/**
 * Base width for the animated underline. Using 100 instead of 1 avoids
 * subpixel rounding drift on non-integer Android densities (e.g. 2.75x
 * rounds 1 dp to 3 px, which would widen a scaled bar by ~9%).
 */
const INDICATOR_BASE_WIDTH = 100;

const EdgeFade = ({
  color,
  side,
}: {
  color: string;
  side: 'left' | 'right';
}) => (
  <View
    pointerEvents="none"
    style={[styles.fade, side === 'left' ? styles.left : styles.right]}
  >
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient
          id={`fade-${side}`}
          x1={side === 'left' ? '1' : '0'}
          y1="0"
          x2={side === 'left' ? '0' : '1'}
          y2="0"
        >
          <Stop offset="0" stopColor={color} stopOpacity={0} />
          <Stop offset="1" stopColor={color} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#fade-${side})`} />
    </Svg>
  </View>
);

const selectedIndexOf = (
  children: PropsWithChildren['children'],
  selectedIndexes?: number[],
) => {
  if (selectedIndexes?.length) return selectedIndexes[0];
  return Children.toArray(children).findIndex(
    c => isValidElement(c) && (c.props as TabProps).selected,
  );
};

/**
 * A horizontally scrolling row of tabs or chips. The selected tab is
 * scrolled into view when it changes.
 * To control the selection state of child tabs set the `selectedIndexes`
 * prop to an array of indexes. Leave it undefined to manually control the
 * selection on the children.
 */
export const Tabs = ({
  children,
  style,
  selectedIndexes,
  fadeColor,
  indicatorPosition,
  indicatorColor,
  onScroll,
  onLayout,
  onContentSizeChange,
  ...rest
}: PropsWithChildren<ScrollViewProps & Props>) => {
  const { colors, spacing, layout } = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const positions = useRef<Record<number, { x: number; width: number }>>({});
  const [tabLayouts, setTabLayouts] = useState<
    Record<number, { x: number; width: number }>
  >({});
  const viewportRef = useRef({ x: 0, width: 0, content: 0 });
  const [fades, setFades] = useState({ left: false, right: false });
  const [layoutVersion, setLayoutVersion] = useState(0);
  const updateFades = () => {
    const v = viewportRef.current;
    const left = v.x > 1;
    const right = v.width > 0 && v.x + v.width < v.content - 1;
    setFades(prev =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  };
  const selectedIndex = selectedIndexOf(children, selectedIndexes);
  const tabCount = Children.count(children);

  const indicatorStyle = useMemo(() => {
    if (!indicatorPosition || tabCount < 2) return null;
    const inputRange: number[] = [];
    const centers: number[] = [];
    const scales: number[] = [];
    for (let i = 0; i < tabCount; i++) {
      const measured = tabLayouts[i];
      if (!measured || measured.width <= 0) return null;
      inputRange.push(i);
      // A bar of width INDICATOR_BASE_WIDTH scaled around its center spans
      // [x, x + width] when translated by x + width / 2 - BASE / 2
      centers.push(measured.x + measured.width / 2 - INDICATOR_BASE_WIDTH / 2);
      scales.push(measured.width / INDICATOR_BASE_WIDTH);
    }
    const translateX = indicatorPosition.interpolate({
      inputRange,
      outputRange: centers,
      extrapolate: 'clamp',
    });
    const scaleX = indicatorPosition.interpolate({
      inputRange,
      outputRange: scales,
      extrapolate: 'clamp',
    });
    return {
      transform: [{ translateX }, { scaleX }],
    };
  }, [indicatorPosition, tabCount, tabLayouts]);
  const hasAnimatedIndicator = indicatorStyle !== null;

  // Keep the selected tab in view, with room for the fade beside it
  useEffect(() => {
    const pos = positions.current[selectedIndex];
    const vp = viewportRef.current;
    if (!pos || !vp.width) return;
    const margin = fadeColor ? FADE_WIDTH : 0;
    if (pos.x - margin < vp.x) {
      scrollRef.current?.scrollTo({ x: Math.max(0, pos.x - margin) });
    } else if (pos.x + pos.width + margin > vp.x + vp.width) {
      scrollRef.current?.scrollTo({
        x: pos.x + pos.width + margin - vp.width,
      });
    }
    // Only when the selection or the size changes, not on every scroll
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex, layoutVersion]);

  const items = Children.map(children, (c, i) => {
    if (isValidElement(c)) {
      const extra: Partial<TabProps> = {};
      if (selectedIndexes != null) extra.selected = selectedIndexes.includes(i);
      if (hasAnimatedIndicator) extra.hideUnderline = true;
      if (Object.keys(extra).length > 0) {
        c = cloneElement(c as ReactElement<TabProps>, extra);
      }
    }
    return (
      <View
        onLayout={(e: LayoutChangeEvent) => {
          const { x, width } = e.nativeEvent.layout;
          positions.current[i] = { x, width };
          if (indicatorPosition) {
            setTabLayouts(prev => {
              const cur = prev[i];
              if (
                cur &&
                Math.abs(cur.x - x) < 0.5 &&
                Math.abs(cur.width - width) < 0.5
              ) {
                return prev;
              }
              return { ...prev, [i]: { x, width } };
            });
          }
        }}
      >
        {c}
      </View>
    );
  });

  const scroll = (
    <ScrollView
      ref={scrollRef}
      showsHorizontalScrollIndicator={false}
      // Not accessible itself: each tab is its own element for screen readers
      accessibilityRole="tablist"
      horizontal
      scrollEventThrottle={32}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        viewportRef.current.x = e.nativeEvent.contentOffset.x;
        if (fadeColor) updateFades();
        onScroll?.(e);
      }}
      onLayout={e => {
        const width = e.nativeEvent.layout.width;
        if (viewportRef.current.width !== width) {
          viewportRef.current.width = width;
          setLayoutVersion(v => v + 1);
          if (fadeColor) updateFades();
        }
        onLayout?.(e);
      }}
      onContentSizeChange={(w, h) => {
        if (viewportRef.current.content !== w) {
          viewportRef.current.content = w;
          setLayoutVersion(v => v + 1);
          if (fadeColor) updateFades();
        }
        onContentSizeChange?.(w, h);
      }}
      contentContainerStyle={[
        {
          paddingHorizontal: layout.gutter,
          paddingVertical: spacing[2],
          gap: spacing[2],
        },
        rest.contentContainerStyle,
      ]}
      style={[{ flexGrow: 0, flexShrink: 0 }, !fadeColor && style]}
      {...rest}
    >
      {items}
      {indicatorStyle && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            { backgroundColor: indicatorColor ?? colors.tabUnderline },
            indicatorStyle,
          ]}
        />
      )}
    </ScrollView>
  );

  if (!fadeColor) return scroll;

  return (
    <View style={[styles.wrapper, style]}>
      {scroll}
      {fades.left && <EdgeFade color={fadeColor} side="left" />}
      {fades.right && <EdgeFade color={fadeColor} side="right" />}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexGrow: 0,
    flexShrink: 0,
  },
  fade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: FADE_WIDTH,
  },
  left: {
    left: 0,
  },
  right: {
    right: 0,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: INDICATOR_BASE_WIDTH,
    height: 3,
  },
});
