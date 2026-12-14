import { View, ViewProps } from 'react-native';

import { IconDefinition } from '@fortawesome/fontawesome-svg-core';

import { hideFromScreenReader } from '../../core/accessibility/hideFromScreenReader';
import { Theme } from '../types/Theme';
import { StateBlock } from './StateBlock';

interface Props extends ViewProps {
  icon?: IconDefinition;
  iconColor?: string;
  iconSize?: number;
  message: string;
  caption?: string;
  spacing?: number;
}

/**
 * "Nothing here": the message as a title, an optional caption and icon,
 * centred. A thin wrapper over StateBlock, kept for its existing callers.
 * Screen readers read it as one element; pass accessible={false} when a
 * parent already announces it.
 */
export const EmptyState = ({
  icon,
  iconColor,
  message,
  caption,
  spacing,
  iconSize,
  accessibilityLabel,
  accessible = true,
  ...rest
}: Props) => (
  <View
    accessible={accessible}
    accessibilityRole="none"
    accessibilityLabel={
      accessible
        ? (accessibilityLabel ?? [message, caption].filter(Boolean).join(', '))
        : undefined
    }
    {...rest}
  >
    <View {...hideFromScreenReader}>
      <StateBlock
        icon={icon}
        iconColor={iconColor}
        iconSize={iconSize}
        showIcon={!!icon}
        title={message}
        text={caption}
        spacing={spacing as keyof Theme['spacing'] | undefined}
      />
    </View>
  </View>
);
