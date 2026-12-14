import { Ref, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewProps,
} from 'react-native';

import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';

import { useStylesheet } from '../hooks/useStylesheet';
import { useTextScale } from '../hooks/useTextScale';
import { useTheme } from '../hooks/useTheme';
import { Theme } from '../types/Theme';
import { resolveFontFace } from '../utils/font-face';
import { MAX_COMBINED_TEXT_SCALE } from '../utils/text-scale';
import { Icon } from './Icon';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'placeholder'> {
  inputRef?: Ref<TextInput>;
  label: string;
  type?: 'text' | 'password';
  icon?: IconDefinition;
  style?: ViewProps['style'];
  inputStyle?: TextInputProps['style'];
  /**
   * inline (default): a row inside a card, the label as placeholder and a
   * line under the text that marks focus and errors.
   * boxed: the label above a 48 px bordered box.
   */
  variant?: 'inline' | 'boxed';
  /** Shows the label above an inline field instead of as its placeholder */
  showLabel?: boolean;
  /** Help under the field, also read by screen readers */
  hint?: string;
  /** An error under the field: red border and text, read by screen readers */
  error?: string;
  /** Placeholder when the label sits above the field */
  placeholder?: string;
}

/**
 * A text input field. The input itself is the accessible element, labelled
 * with `label` (or accessibilityLabel) and described by the hint or error.
 */
export const TextField = ({
  inputRef,
  label,
  type,
  style,
  inputStyle,
  numberOfLines = 1,
  autoCapitalize = 'none',
  variant = 'inline',
  showLabel = false,
  hint,
  error,
  placeholder,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  accessibilityRole,
  ...rest
}: TextFieldProps) => {
  const { colors, fontFamilies } = useTheme();
  const { scale } = useTextScale();
  const styles = useStylesheet(createStyles);
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const boxed = variant === 'boxed';
  const labelAbove = boxed || showLabel;
  const disabled = rest.editable === false;
  const isAndroidSearch =
    accessibilityRole === 'search' && Platform.OS === 'android';

  // When the label is the placeholder, the platform already reads it as the
  // field's name: a label on top would read it twice
  const usesPlaceholderAsName = !labelAbove && accessibilityLabel == null;

  const accessibleName = useMemo(() => {
    if (usesPlaceholderAsName) return undefined;
    const name = accessibilityLabel ?? label;
    return isAndroidSearch ? `${name}, ${t('common.searchField')}` : name;
  }, [accessibilityLabel, isAndroidSearch, label, t, usesPlaceholderAsName]);

  const accessibleHint =
    [
      usesPlaceholderAsName && isAndroidSearch
        ? t('common.searchField')
        : undefined,
      error,
      hint ?? accessibilityHint,
    ]
      .filter(Boolean)
      .join('. ') || undefined;

  const textInputProps: TextInputProps = useMemo(() => {
    switch (type) {
      case 'password':
        return {
          autoComplete: 'password',
          secureTextEntry: true,
        };
      default:
        return {};
    }
  }, [type]);

  const borderColor = error
    ? colors.dangerText
    : focused
      ? colors.focus
      : colors.controlBorder;
  const borderWidth = error || focused ? 2 : 1.5;
  const fontFace = resolveFontFace(fontFamilies.body, '400', false);

  return (
    <View
      style={[styles.container, disabled && styles.disabled, style]}
      accessible={false}
    >
      {labelAbove && (
        // The input carries the label, so this text stays silent
        <Text
          variant="label"
          style={[styles.label, !boxed && styles.inlineLabel]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {label}
        </Text>
      )}
      <TextInput
        ref={inputRef}
        accessible={true}
        accessibilityLabel={accessibleName}
        accessibilityHint={accessibleHint}
        accessibilityRole={accessibilityRole}
        accessibilityState={{ disabled, ...accessibilityState }}
        autoCapitalize={autoCapitalize}
        selectionColor={colors.link}
        placeholder={labelAbove ? placeholder : label}
        placeholderTextColor={colors.secondaryText}
        onFocus={e => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={e => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          fontFace,
          { fontSize: styles.input.fontSize * scale },
          boxed
            ? [
                styles.boxedInput,
                { borderColor, borderWidth },
                disabled && styles.boxedDisabled,
              ]
            : [
                { borderBottomWidth: 0 },
                (focused || error) && {
                  borderBottomWidth: 2,
                  borderBottomColor: borderColor,
                },
              ],
          {
            textAlignVertical: numberOfLines === 1 ? 'center' : 'top',
          },
          inputStyle,
        ]}
        numberOfLines={numberOfLines}
        // The phone's font scale on top of the in-app one stops at 2.0, as in Text
        maxFontSizeMultiplier={Math.max(1, MAX_COMBINED_TEXT_SCALE / scale)}
        {...textInputProps}
        {...rest}
      />
      {(error || hint) && (
        <View
          style={[styles.help, !boxed && styles.inlineHelp]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {error && (
            <Icon
              icon={faCircleExclamation}
              size={14}
              color={colors.dangerText}
            />
          )}
          <Text
            variant="secondaryText"
            style={[
              styles.helpText,
              error ? { color: colors.dangerText } : null,
            ]}
          >
            {error ?? hint}
          </Text>
        </View>
      )}
    </View>
  );
};

const createStyles = ({
  colors,
  controls,
  fontSizes,
  layout,
  shapes,
  spacing,
}: Theme) =>
  StyleSheet.create({
    container: {
      paddingVertical: spacing[2],
    },
    disabled: {
      opacity: 0.5,
    },
    label: {
      marginBottom: spacing[1],
    },
    inlineLabel: {
      paddingHorizontal: layout.cardPadding,
    },
    input: {
      fontSize: fontSizes.md,
      color: colors.prose,
      paddingHorizontal: layout.cardPadding,
      paddingVertical: spacing[2],
    },
    boxedInput: {
      minHeight: controls.inputHeight,
      borderRadius: shapes.lg,
      backgroundColor: colors.surface,
      paddingVertical: spacing[3],
    },
    boxedDisabled: {
      backgroundColor: colors.disabledBg,
      borderWidth: 0,
    },
    help: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing[1],
      marginTop: spacing[1],
    },
    inlineHelp: {
      paddingHorizontal: layout.cardPadding,
    },
    helpText: {
      flexShrink: 1,
    },
  });
