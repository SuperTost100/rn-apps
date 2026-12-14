import { PropsWithChildren, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  StyleProp,
  StyleSheet,
  TextStyle,
  TouchableHighlight,
  TouchableHighlightProps,
  View,
} from 'react-native';

import { IS_IOS } from '../../core/constants';
import { useKeyboardActivation } from '../hooks/useKeyboardActivation';
import { useStylesheet } from '../hooks/useStylesheet';
import { useTheme } from '../hooks/useTheme';
import { Theme } from '../types/Theme';
import { Text } from './Text';
import { UnreadBadge } from './UnreadBadge';

export interface TabProps {
  selected?: boolean;
  /** Hides the static underline when Tabs draws a shared sliding indicator */
  hideUnderline?: boolean;
  textStyle?: StyleProp<TextStyle>;
  badge?: number | string;
}

/** The underline of the selected tab */
const UNDERLINE = 3;

/**
 * An underlined text tab, to be used with Tabs: 48 px tall, the label in
 * the tab colour and, when selected, darker with a 3 px underline. A count
 * sits centred after the label. Screen readers read the label, the count
 * and, on iOS, "tab" as one element.
 */
export const Tab = ({
  children,
  style,
  selected = false,
  hideUnderline = false,
  textStyle,
  badge,
  accessibilityLabel,
  accessibilityState,
  accessibilityHint,
  ...rest
}: PropsWithChildren<TouchableHighlightProps & TabProps>) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useStylesheet(createStyles);

  const label = useMemo(() => {
    const base = (() => {
      if (accessibilityLabel) return accessibilityLabel;
      if (typeof children !== 'string') return undefined;
      if (badge != null && !Number.isNaN(Number(badge))) {
        const count = Number(badge);
        if (count > 0) {
          return `${children}, ${t('common.newItems', { count })}`;
        }
      }
      return children;
    })();

    if (base && IS_IOS) {
      return `${base}, ${t('common.tab')}`;
    }
    return base;
  }, [accessibilityLabel, children, badge, t]);

  const keyboardActivationProps = useKeyboardActivation({
    onActivate: rest.onPress as (() => void) | undefined,
    disabled: rest.disabled,
    accessibilityActions: rest.accessibilityActions,
    onAccessibilityAction: rest.onAccessibilityAction,
  });

  return (
    <TouchableHighlight
      accessibilityRole="tab"
      accessible={true}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, ...accessibilityState }}
      underlayColor={colors.touchableHighlight}
      style={[styles.tab, style]}
      {...rest}
      {...keyboardActivationProps}
    >
      <View
        style={styles.content}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden={IS_IOS}
      >
        <Text
          accessible={false}
          variant="label"
          numberOfLines={1}
          style={[
            { color: selected ? colors.onTabSelected : colors.tabText },
            textStyle,
          ]}
        >
          {children}
        </Text>
        {!!badge && <UnreadBadge text={badge} />}
        {selected && !hideUnderline && <View style={styles.underline} />}
      </View>
    </TouchableHighlight>
  );
};

const createStyles = ({ colors, controls, spacing }: Theme) =>
  StyleSheet.create({
    tab: {
      minHeight: controls.touchTarget,
      justifyContent: 'center',
      paddingHorizontal: spacing[3],
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing[2],
      alignSelf: 'stretch',
      flexGrow: 1,
    },
    underline: {
      position: 'absolute',
      left: -spacing[3],
      right: -spacing[3],
      bottom: 0,
      height: UNDERLINE,
      backgroundColor: colors.tabUnderline,
    },
  });
