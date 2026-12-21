import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useScreenReader } from './useScreenReader';

export const useAccessibility = () => {
  const { t } = useTranslation();
  const { isEnabled, announce } = useScreenReader();

  const accessibilityListLabel = useCallback(
    (index: number, total: number, extraText?: string) => {
      const text = t('common.elementCount', {
        count: index + 1,
        total: total,
      });
      // Callers join it with the row's text: no trailing full stop then
      return extraText ? `${text}. ${extraText}` : text;
    },
    [t],
  );

  // No accessibilityCollection here: on a FlatList or ScrollView, React Native
  // 0.81 on Android expects every direct child of the content container to
  // carry accessibilityCollectionItem and crashes with a NullPointerException
  // on the first one that doesn't (a list header, footer or cell wrapper) as
  // soon as an accessibility service is on. See
  // ReactScrollViewAccessibilityDelegate.kt:70, fixed in React Native by
  // facebook/react-native#58660. On plain views it does nothing. The label
  // carries the item count instead.
  const getListAccessibilityProps = useCallback(
    (listName: string, itemCount: number) => {
      return {
        accessibilityRole: 'list' as const,
        accessibilityLabel: t('common.listWithCount', {
          name: listName,
          count: itemCount,
        }),
      };
    },
    [t],
  );

  const getListItemAccessibilityProps = useCallback(
    (index: number) => ({
      accessibilityCollectionItem: {
        itemIndex: index,
        rowIndex: index,
        rowSpan: 1,
        columnIndex: 0,
        columnSpan: 1,
        heading: false,
      },
    }),
    [],
  );

  const getTappableAccessibilityProps = useCallback(
    (label: string, hint?: string, role: 'button' | 'link' = 'button') => {
      return {
        accessible: true,
        accessibilityRole: role,
        accessibilityLabel: label,
        accessibilityHint: hint ?? t('common.tapToNavigate'),
      };
    },
    [t],
  );

  const getBadgeAccessibilityLabel = useCallback(
    (badgeCount: number, sectionName?: string) => {
      if (badgeCount === 0) return sectionName ?? '';
      const badgeText = t('common.newItems', { count: badgeCount });
      return sectionName ? `${sectionName}, ${badgeText}` : badgeText;
    },
    [t],
  );

  const announceLoading = useCallback(() => {
    if (isEnabled) {
      announce(t('common.loading'));
    }
  }, [isEnabled, announce, t]);

  const announceIfEnabled = useCallback(
    (message: string) => {
      if (isEnabled) {
        announce(message);
      }
    },
    [isEnabled, announce],
  );

  const buildCompositeListLabel = useCallback(
    (parts: (string | undefined | false)[], index?: number, total?: number) => {
      const content = parts.filter(Boolean).join(', ');
      if (index !== undefined && total !== undefined) {
        return [content, accessibilityListLabel(index, total)]
          .filter(Boolean)
          .join(', ');
      }
      return content;
    },
    [accessibilityListLabel],
  );

  return {
    isScreenReaderEnabled: isEnabled,
    accessibilityListLabel,
    buildCompositeListLabel,
    getListAccessibilityProps,
    getListItemAccessibilityProps,
    getTappableAccessibilityProps,
    getBadgeAccessibilityLabel,
    announceLoading,
    announceIfEnabled,
  };
};
