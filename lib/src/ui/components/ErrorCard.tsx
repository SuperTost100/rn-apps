import { PropsWithChildren, ReactElement } from 'react';
import { TextStyle, View, ViewProps, ViewStyle } from 'react-native';

import { hideFromScreenReader } from '../../core/accessibility/hideFromScreenReader';
import { Card } from './Card';
import { StateBlock, StateBlockAction } from './StateBlock';

type Props = PropsWithChildren<
  ViewProps & {
    text?: string;
    /** A line under the text */
    caption?: string;
    action?: StateBlockAction;
    style?: ViewStyle;
    /** @deprecated StateBlock styles the text */
    testStyle?: TextStyle;
    children?: ReactElement;
    spaced?: boolean;
  }
>;

/**
 * A failed state on a card: the alert icon in the danger colour, the text
 * and an optional action. A thin wrapper over StateBlock; with children it
 * is a plain card around them, as before.
 */
export const ErrorCard = ({
  text,
  caption,
  action,
  style,
  children,
  spaced = true,
  accessibilityLabel,
  accessibilityRole,
  accessibilityLiveRegion = 'assertive',
  accessible,
  ...rest
}: Props) => {
  // Without children or an action the card is one alert for screen readers
  const grouped = !children && !action;
  return (
    <Card
      accessible={accessible ?? (grouped ? true : undefined)}
      accessibilityRole={accessibilityRole ?? (action ? undefined : 'alert')}
      accessibilityLiveRegion={accessibilityLiveRegion}
      accessibilityLabel={
        grouped
          ? (accessibilityLabel ?? [text, caption].filter(Boolean).join('. '))
          : accessibilityLabel
      }
      rounded
      spaced={spaced}
      translucent={false}
      style={style}
      {...rest}
    >
      {children ??
        (grouped ? (
          <View {...hideFromScreenReader}>
            <StateBlock variant="error" title={text ?? ''} text={caption} />
          </View>
        ) : (
          <StateBlock
            variant="error"
            title={text ?? ''}
            text={caption}
            action={action}
          />
        ))}
    </Card>
  );
};
