import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  APP_TIMEZONE,
  useOpenInAppLink,
  usePreferencesContext,
} from '@polito/lib/core';
import {
  BottomBarSpacer,
  Card,
  ListItem,
  OutlineIcon,
  OverviewList,
  StatusChip,
  StatusChipTone,
  Text,
  Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { DateTime } from 'luxon';

import { AgendaStackParamList } from '../components/AgendaNavigator';

type Props = NativeStackScreenProps<AgendaStackParamList, 'Deadline'>;

/** The host of a link, to say where it opens */
const hostOf = (url: string) => {
  const match = /^[a-z]+:\/\/([^/?#]+)/i.exec(url);
  return match?.[1];
};

export const DeadlineScreen = ({ route }: Props) => {
  const { item: deadline } = route.params;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStylesheet(createStyles);
  const { language } = usePreferencesContext();
  const openInAppLink = useOpenInAppLink();

  const dueDay = deadline.start.setZone(APP_TIMEZONE).startOf('day');
  const today = DateTime.now().setZone(APP_TIMEZONE).startOf('day');
  const diffDays = Math.round(dueDay.diff(today, 'days').days);

  let statusLabel: string;
  let statusTone: StatusChipTone = 'neutral';
  if (diffDays < 0) {
    statusLabel = t('deadlineScreen.passed');
  } else if (diffDays === 0) {
    statusLabel = t('deadlineScreen.dueToday');
    statusTone = 'warning';
  } else if (diffDays === 1) {
    statusLabel = t('deadlineScreen.dueTomorrow');
    statusTone = 'warning';
  } else {
    statusLabel = t('deadlineScreen.inDays', { count: diffDays });
    statusTone = diffDays <= 7 ? 'info' : 'neutral';
  }

  const formattedDate = dueDay.setLocale(language).toFormat('cccc d LLLL yyyy');
  const displayDate =
    formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic">
      <Card padded style={styles.card}>
        <View style={styles.chips}>
          <StatusChip label={statusLabel} tone={statusTone} />
          {!!deadline.deadlineType && (
            <StatusChip label={deadline.deadlineType} tone="neutral" />
          )}
        </View>
        <Text variant="heading" accessibilityRole="header" style={styles.title}>
          {deadline.title || t('agendaScreen.types.deadline')}
        </Text>
        <View
          style={styles.dateRow}
          accessible
          accessibilityLabel={`${t('agendaScreen.types.deadline')}: ${displayDate}`}
        >
          <OutlineIcon name="calendar" size={20} color={colors.secondaryText} />
          <Text variant="title" weight="semibold" style={styles.dateText}>
            {displayDate}
          </Text>
        </View>
      </Card>
      {deadline.url && (
        <OverviewList indented style={styles.list}>
          <ListItem
            leadingItem={
              <OutlineIcon name="link" color={colors.secondaryText} />
            }
            trailingItem={
              <OutlineIcon name="ext" size={20} color={colors.secondaryText} />
            }
            showChevron={false}
            title={t('deadlineScreen.openLink')}
            subtitle={hostOf(deadline.url)}
            accessibilityRole="link"
            accessibilityHint={t('common.externalLink')}
            isAction
            onPress={() => openInAppLink(deadline.url!)}
          />
        </OverviewList>
      )}
      <BottomBarSpacer />
    </ScrollView>
  );
};

const createStyles = ({ colors, spacing }: Theme) =>
  StyleSheet.create({
    card: {
      marginTop: spacing[4],
      gap: spacing[3],
    },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing[2],
    },
    title: {
      color: colors.title,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing[2],
      paddingTop: spacing[2],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.divider,
    },
    dateText: {
      flexShrink: 1,
      color: colors.prose,
    },
    list: {
      marginTop: spacing[2],
    },
  });
