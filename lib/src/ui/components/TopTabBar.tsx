import { ReactNode, isValidElement, memo } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { MaterialTopTabBarProps } from '@react-navigation/material-top-tabs';

import { useTheme } from '../hooks/useTheme';
import { HeaderAccessory } from './HeaderAccessory';
import { Tab } from './Tab';
import { Tabs } from './Tabs';

const resolveTabLabel = (
  options: MaterialTopTabBarProps['descriptors'][string]['options'],
  routeName: string,
  focused: boolean,
): string => {
  if (typeof options.tabBarLabel === 'function') {
    const rendered = options.tabBarLabel({
      focused,
      color: '',
      children: typeof options.title === 'string' ? options.title : routeName,
    });
    if (typeof rendered === 'string') return rendered;
  } else if (typeof options.tabBarLabel === 'string') {
    return options.tabBarLabel;
  }

  if (typeof options.title === 'string') {
    return options.title;
  }

  return routeName;
};

const resolveBadgeCount = (badge: ReactNode): string | number | undefined => {
  if (!badge || !isValidElement(badge)) return undefined;

  const children = (badge.props as { children?: string | number })?.children;
  if (children == null || children === '') return undefined;

  if (typeof children === 'number') {
    return children > 0 ? children : undefined;
  }

  const trimmed = children.trim();
  if (!trimmed) return undefined;

  const parsed = Number(trimmed);
  return Number.isNaN(parsed) ? trimmed : parsed > 0 ? parsed : undefined;
};

/**
 * Underlined text tabs under the header, scrolling sideways with a fade on
 * the side that has more and the selected tab kept in view
 */
export const TopTabBar = memo(
  ({ state, descriptors, navigation, position }: MaterialTopTabBarProps) => {
    const { colors, layout, spacing } = useTheme();
    // The same colour HeaderAccessory draws, so the fade blends into it
    const background = Platform.select({
      ios: colors.headersBackground,
      default: colors.surface,
    });
    return (
      <HeaderAccessory
        accessible={false}
        style={{
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.divider,
        }}
      >
        <Tabs
          fadeColor={background}
          selectedIndexes={[state.index]}
          indicatorPosition={position}
          contentContainerStyle={{
            // The label of the first tab lines up with the 16 px gutter
            paddingHorizontal: layout.gutter - spacing[3],
            paddingVertical: 0,
            gap: 0,
          }}
        >
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const isFocused = state.index === index;
            const label = resolveTabLabel(options, route.name, isFocused);
            const badgeText = resolveBadgeCount(options.tabBarBadge?.());

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                // The `merge: true` option makes sure that the params inside the tab screen are preserved
                navigation.navigate({
                  name: route.name,
                  merge: true,
                  params: {},
                });
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <Tab
                key={route.key}
                selected={isFocused}
                accessibilityLabel={
                  typeof options.tabBarAccessibilityLabel === 'string'
                    ? options.tabBarAccessibilityLabel
                    : undefined
                }
                testID={options.tabBarButtonTestID ?? route.key}
                onPress={onPress}
                onLongPress={onLongPress}
                badge={badgeText}
              >
                {label}
              </Tab>
            );
          })}
        </Tabs>
      </HeaderAccessory>
    );
  },
);
