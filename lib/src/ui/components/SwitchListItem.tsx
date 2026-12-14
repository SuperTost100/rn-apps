import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { ListItem, ListItemProps } from './ListItem';
import { Switch } from './Switch';

interface Props extends ListItemProps {
  title: string;
  value?: boolean;
  onChange?: (value: boolean) => void;
}

/**
 * A row with a switch. The whole row toggles and is one switch for screen
 * readers, with its checked state; the switch itself is hidden from them.
 */
export const SwitchListItem = ({
  title,
  value,
  onChange,
  disabled,
  subtitle,
  accessibilityLabel,
  ...rest
}: Props) => {
  // Flips at once, so screen readers read the new state even before the
  // parent's value comes back
  const [checked, setChecked] = useState(value ?? false);

  useEffect(() => {
    setChecked(value ?? false);
  }, [value]);

  const toggle = () => {
    const next = !checked;
    setChecked(next);
    onChange?.(next);
  };

  return (
    <ListItem
      title={title}
      subtitle={subtitle}
      onPress={toggle}
      accessibilityRole="switch"
      accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={
        accessibilityLabel ??
        [title, typeof subtitle === 'string' ? subtitle : undefined]
          .filter(Boolean)
          .join(', ')
      }
      trailingItem={
        // The wrapper hides the switch from screen readers on both platforms:
        // the row is the switch
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch value={checked} disabled={disabled} onValueChange={toggle} />
        </View>
      }
      disabled={disabled}
      {...rest}
    />
  );
};
