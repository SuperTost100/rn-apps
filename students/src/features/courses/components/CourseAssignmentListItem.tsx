import { PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, TouchableOpacity } from 'react-native';
import ContextMenu from 'react-native-context-menu-view';

import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons';
import {
  APP_TIMEZONE,
  useAccessibility,
  usePreferencesContext,
} from '@polito/lib/core';
import {
  Icon,
  ListItem,
  StatusChip,
  Theme,
  getIconFromMimeType,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { CourseAssignment } from '@polito/student-api-client';

import {
  useRestoreAssignment,
  useWithdrawAssignment,
} from '~/core/queries/courseHooks';

import { DateTime } from 'luxon';

import { AppPreferences } from '../../../core/types/preferences';
import { useCourseContext } from '../contexts/CourseContext';
import { formatSize } from '../utils/fileTree';

interface Props {
  item: CourseAssignment;
  disabled?: boolean;
  /** The row's position in its list, read after the row */
  index?: number;
  total?: number;
}

const Menu = ({
  isWithdrawn,
  onToggle,
  children,
}: PropsWithChildren<{ isWithdrawn: boolean; onToggle: () => void }>) => {
  const { t } = useTranslation();
  const { dark, colors } = useTheme();

  return (
    <ContextMenu
      dropdownMenuMode
      actions={[
        {
          title: isWithdrawn ? t('common.restore') : t('common.withdraw'),
          titleColor: dark ? colors.white : colors.black,
          destructive: !isWithdrawn,
        },
      ]}
      onPress={({ nativeEvent: { index } }) => {
        if (index === 0) onToggle();
      }}
    >
      {children}
    </ContextMenu>
  );
};

/**
 * A file handed in for the course: what it is, the file name, size and when
 * it was sent, and "Withdrawn" when the student took it back. The menu
 * withdraws or restores it.
 */
export const CourseAssignmentListItem = ({
  item,
  disabled,
  index,
  total,
}: Props) => {
  const { t } = useTranslation();
  const { accessibilityListLabel } = useAccessibility();
  const { colors, controls } = useTheme();
  const styles = useStylesheet(createStyles);
  const { language } = usePreferencesContext<AppPreferences>();
  const courseId = useCourseContext();
  const { mutate: withdrawAssignment } = useWithdrawAssignment(courseId);
  const { mutate: restoreAssignment } = useRestoreAssignment(courseId);
  const isWithdrawn = item.deletedAt != null;
  const toggleWithdrawn = () => {
    if (isWithdrawn) restoreAssignment(item.id);
    else withdrawAssignment(item.id);
  };
  const sent = DateTime.fromJSDate(item.uploadedAt, { zone: APP_TIMEZONE })
    .setLocale(language)
    .toFormat('ccc d LLL, HH:mm');
  const subtitle = [
    item.filename,
    formatSize(item.sizeInKiloBytes, language),
    sent,
  ]
    .filter(Boolean)
    .join(' · ');
  const withdrawn = t('course.assignments.withdrawn');

  return (
    <ListItem
      title={item.description}
      titleStyle={isWithdrawn && { color: colors.secondaryText }}
      subtitle={subtitle}
      subtitleProps={{ numberOfLines: 3 }}
      leadingItem={
        <Icon
          icon={getIconFromMimeType(item.mimeType)}
          size={controls.iconSize}
          color={colors.secondaryText}
        />
      }
      chip={
        isWithdrawn ? (
          <StatusChip label={withdrawn} tone="neutral" />
        ) : undefined
      }
      chipLabel={isWithdrawn ? withdrawn : undefined}
      onPress={() => Linking.openURL(item.url)}
      disabled={disabled}
      accessibilityLabel={[
        item.description,
        subtitle,
        isWithdrawn && withdrawn,
        index !== undefined &&
          total !== undefined &&
          accessibilityListLabel(index, total),
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={
        disabled
          ? t('states.needsConnection')
          : t('course.assignments.opensFile')
      }
      // VoiceOver reads the row as one element, so the menu button nested in
      // it can't be reached: its action is on the row as well
      accessibilityActions={[
        {
          name: 'toggleWithdrawn',
          label: isWithdrawn ? t('common.restore') : t('common.withdraw'),
        },
      ]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'toggleWithdrawn') {
          toggleWithdrawn();
        }
      }}
      trailingItem={
        <Menu isWithdrawn={isWithdrawn} onToggle={toggleWithdrawn}>
          {/* A touchable without onPress keeps the tap from the row */}
          <TouchableOpacity
            style={styles.menuButton}
            accessibilityRole="button"
            accessibilityLabel={t('course.assignments.optionsLabel', {
              name: item.description,
            })}
          >
            <Icon
              icon={faEllipsisVertical}
              size={controls.iconSize - 4}
              color={colors.secondaryText}
            />
          </TouchableOpacity>
        </Menu>
      }
    />
  );
};

const createStyles = ({ controls, spacing }: Theme) =>
  StyleSheet.create({
    menuButton: {
      width: controls.touchTarget,
      height: controls.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing[3],
    },
  });
