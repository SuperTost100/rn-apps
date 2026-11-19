import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  APP_TIMEZONE,
  getHtmlTextContent,
  usePreferencesContext,
} from '@polito/lib/core';
import {
  ActivityIndicator,
  BottomBarSpacer,
  InfoMessage,
  ListItem,
  OutlineIcon,
  OverviewList,
  RefreshControl,
  Section,
  SectionHeader,
  Text,
  type Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { TicketAttachment, TicketStatus } from '@polito/student-api-client';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import {
  isResolvedTicketStatus,
  useGetTicket,
  useMarkTicketAsClosed,
} from '~/core/queries/ticketHooks';
import { AppPreferences } from '~/core/types/preferences';

import { DateTime } from 'luxon';

import { formatFileSize, wrappableFileName } from '../../../utils/files';
import { ServiceStackParamList } from '../../services/components/ServicesNavigator';
import { useOpenTicketAttachment } from '../components/TicketAttachmentChip';
import {
  TicketStatusBadge,
  useTicketStatusLabel,
} from '../components/TicketStatusBadge';

type Props = NativeStackScreenProps<ServiceStackParamList, 'TicketInfo'>;

/** A file of the thread as a row: tapping it downloads it and opens it */
const AttachmentRow = ({
  attachment,
  ticketId,
  replyId,
}: {
  attachment: TicketAttachment;
  ticketId: number;
  replyId?: number;
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { loading, open } = useOpenTicketAttachment({
    attachment,
    ticketId,
    replyId,
  });
  const isImage = attachment.mimeType?.startsWith('image/');
  const size = attachment.sizeInKiloBytes
    ? formatFileSize(attachment.sizeInKiloBytes, 0)
    : undefined;
  return (
    <ListItem
      title={wrappableFileName(attachment.filename)}
      multilineTitle
      subtitle={size}
      leadingItem={
        <OutlineIcon
          name={isImage ? 'card' : 'file'}
          color={colors.secondaryText}
        />
      }
      trailingItem={loading ? <ActivityIndicator /> : undefined}
      isAction
      showChevron={!loading}
      accessibilityRole="button"
      accessibilityLabel={[
        t('ticketAttachments.open', { name: attachment.filename }),
        size,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ busy: loading }}
      onPress={open}
    />
  );
};

export const TicketInfoScreen = ({ route, navigation }: Props) => {
  const { id } = route.params;
  const { t } = useTranslation();
  const styles = useStylesheet(createStyles);
  const { colors } = useTheme();
  const { language } = usePreferencesContext<AppPreferences>();
  const statusLabelOf = useTicketStatusLabel();
  const ticketQuery = useGetTicket(id);
  const ticket = ticketQuery.data;
  const refetchTicket = ticketQuery.refetch;
  const { mutateAsync: markTicketAsClosed } = useMarkTicketAsClosed(id);

  const canMarkResolved = useMemo(() => {
    const status = ticket?.status;
    if (!status) {
      return false;
    }
    return (
      !isResolvedTicketStatus(status) &&
      status !== TicketStatus.Autoresolved &&
      status !== TicketStatus.Duplicate
    );
  }, [ticket?.status]);

  const onPressMarkResolved = useCallback(() => {
    Alert.alert(
      t('ticketScreen.resolveConfirmTitle'),
      t('ticketScreen.resolveConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: async () => {
            try {
              await markTicketAsClosed();
              const { data: closedTicket } = await refetchTicket();
              if (!closedTicket?.needsFeedback) {
                navigation.goBack();
                return;
              }
              navigation.navigate('TicketResolved', {
                ticketId: id,
                markAsResolved: true,
              });
            } catch {
              Alert.alert(t('common.error'), t('ticketScreen.sendError'));
            }
          },
        },
      ],
      { cancelable: true },
    );
  }, [t, navigation, id, markTicketAsClosed, refetchTicket]);

  const headerRight = useCallback(() => {
    if (!ticket?.status) {
      return null;
    }
    const disabled = !canMarkResolved;
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={t('ticketScreen.markAsResolved')}
        onPress={onPressMarkResolved}
        disabled={disabled}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.markResolvedButton}
      >
        <Text
          style={[styles.markResolved, disabled && styles.markResolvedDisabled]}
        >
          {t('ticketScreen.markAsResolved')}
        </Text>
      </TouchableOpacity>
    );
  }, [ticket?.status, canMarkResolved, onPressMarkResolved, styles, t]);

  useEffect(() => {
    navigation.setOptions({ headerRight });
  }, [navigation, headerRight]);

  const formatWhen = (date: Date) =>
    DateTime.fromJSDate(date, { zone: APP_TIMEZONE })
      .setLocale(language)
      .toFormat('ccc d LLL yyyy, HH:mm');

  // The files of the whole thread: the first message's, then each reply's
  const attachments = ticket
    ? [
        ...ticket.attachments.map(attachment => ({
          attachment,
          replyId: undefined,
        })),
        ...ticket.replies.flatMap(reply =>
          reply.attachments.map(attachment => ({
            attachment,
            replyId: reply.id,
          })),
        ),
      ]
    : [];

  const subject = ticket ? getHtmlTextContent(ticket.subject).trim() : '';
  const statusLabel = ticket ? statusLabelOf(ticket.status) : '';
  const opened = ticket ? formatWhen(ticket.createdAt) : '';
  const updated = ticket ? formatWhen(ticket.updatedAt) : '';

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl manual queries={[ticketQuery]} />}
    >
      <Section>
        <OverviewList
          queries={ticketQuery}
          skeleton={{ count: 3, leading: 'icon', trailing: 'none' }}
          errorState={{ title: t('ticketInfo.failedTitle') }}
          indented
        >
          {ticket
            ? [
                <ListItem
                  key="subject"
                  title={subject}
                  multilineTitle
                  // The status under the number: next to the subject it
                  // would squeeze it into a narrow column
                  subtitle={
                    <View style={styles.subjectDetails}>
                      <Text variant="secondaryText">
                        {t('ticketInfo.number', { id: ticket.id })}
                      </Text>
                      <TicketStatusBadge status={ticket.status} />
                    </View>
                  }
                  leadingItem={
                    <OutlineIcon name="chat" color={colors.secondaryText} />
                  }
                  accessibilityLabel={[
                    subject,
                    t('ticketInfo.number', { id: ticket.id }),
                    statusLabel,
                  ].join(', ')}
                />,
                <ListItem
                  key="opened"
                  title={opened}
                  subtitle={t('ticketInfo.opened')}
                  leadingItem={
                    <OutlineIcon name="calendar" color={colors.secondaryText} />
                  }
                  accessibilityLabel={`${t('ticketInfo.opened')}: ${opened}`}
                />,
                <ListItem
                  key="updated"
                  title={updated}
                  subtitle={t('ticketInfo.updated')}
                  leadingItem={
                    <OutlineIcon name="clock" color={colors.secondaryText} />
                  }
                  accessibilityLabel={`${t('ticketInfo.updated')}: ${updated}`}
                />,
              ]
            : []}
        </OverviewList>
      </Section>

      {!!ticket && attachments.length > 0 && (
        <Section accessible={false}>
          <SectionHeader title={t('ticketInfo.attachments')} />
          <OverviewList indented>
            {attachments.map(({ attachment, replyId }) => (
              <AttachmentRow
                key={`${replyId ?? 'ticket'}-${attachment.id}`}
                attachment={attachment}
                ticketId={ticket.id}
                replyId={replyId}
              />
            ))}
          </OverviewList>
        </Section>
      )}

      {canMarkResolved && (
        <InfoMessage style={styles.hint} accessibilityRole="text">
          {t('ticketScreen.infoResolveHint')}
        </InfoMessage>
      )}
      <BottomBarSpacer />
    </ScrollView>
  );
};

const createStyles = ({
  spacing,
  fontWeights,
  fontFamilies,
  colors,
  layout,
}: Theme) =>
  StyleSheet.create({
    // The first card starts 16 px under the header: 8 here, 8 its margin
    container: {
      paddingTop: spacing[2],
    },
    markResolvedButton: {
      justifyContent: 'center',
      minHeight: 48,
      paddingHorizontal: spacing[2],
    },
    markResolved: {
      fontFamily: fontFamilies.title,
      fontWeight: fontWeights.medium,
      letterSpacing: 0.16,
      color: colors.link,
    },
    markResolvedDisabled: {
      color: colors.onDisabled,
    },
    subjectDetails: {
      alignItems: 'flex-start',
      gap: spacing[1],
    },
    // 8 above as below a card, and space before the tab bar
    hint: {
      marginHorizontal: layout.gutter,
      marginTop: spacing[2],
      marginBottom: spacing[6],
    },
  });
