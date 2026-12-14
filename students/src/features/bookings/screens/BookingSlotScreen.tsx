import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons';
import {
  APP_TIMEZONE,
  hideFromScreenReader,
  usePreferencesContext,
  useQueryStates,
} from '@polito/lib/core';
import {
  BottomBarSpacer,
  BottomModal,
  Card,
  HeaderAccessory,
  IconButton,
  List,
  ListItem,
  OutlineIcon,
  RefreshControl,
  RegionStateBlock,
  SkeletonRows,
  StateBlock,
  StatefulMenuView,
  StatusChip,
  Text,
  Theme,
  useBottomModal,
  useStylesheet,
  useTextScale,
  useTheme,
} from '@polito/lib/ui';
import { BookingSlot } from '@polito/student-api-client';
import { MenuComponentRef, NativeActionEvent } from '@react-native-menu/menu';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppPreferences } from '~/core/types/preferences';

import { DateTime } from 'luxon';

import {
  useGetBookingSlots,
  useGetBookingTopics,
  useGetBookings,
} from '../../../core/queries/bookingHooks';
import {
  canBeBookedWithSeatSelection,
  getBookingStyle,
  getCalendarPropsFromTopic,
  getSlotStatus,
  isPastSlot,
  slotStatusTones,
} from '../../../utils/bookings';
import { AgendaDateRow } from '../../agenda/components/AgendaHero';
import { WEEK_GRID_HOUR, WeekGrid } from '../../agenda/components/WeekGrid';
import { useMinuteClock } from '../../agenda/hooks/useMinuteClock';
import { AgendaOption } from '../../agenda/types/AgendaOption';
import {
  DayKey,
  dayKeyOf,
  daysOfWeek,
  gridHours,
  groupByDay,
  weekOf,
} from '../../agenda/utils/agendaLogic';
import { ServiceStackParamList } from '../../services/components/ServicesNavigator';
import { BookingSlotModal } from '../components/BookingSlotModal';
import { BookingSlotsLegendContent } from '../components/BookingSlotsLegendContent';

/** Slots of this length or shorter open as a list: a grid would be too tall */
const SMALL_SLOT_MAX_DURATION = 15;
/** The shortest slot is never drawn shorter than a touch target */
const MIN_SLOT_HEIGHT = 48;

type Props = NativeStackScreenProps<ServiceStackParamList, 'BookingSlot'>;
export type BookingCalendarEvent = BookingSlot & {
  start: DateTime;
  end: DateTime;
  duration: number;
  title: string;
};

type SlotEntry = BookingCalendarEvent & { key: string };

/**
 * The free slots of a topic, one week at a time: the week row with Today in
 * a fixed place, the legend, then the week as a grid, or as a list grouped
 * by day for short slots, for topics that ask for it and at 150% text and
 * above. Every slot is its own button that says its date, time, place,
 * state and places left.
 */
export const BookingSlotScreen = ({ route, navigation }: Props) => {
  const { topicId, topicName } = route.params;
  const { colors, fontSizes } = useTheme();
  const styles = useStylesheet(createStyles);
  const { t } = useTranslation();
  const { isLarge } = useTextScale();
  const { language } = usePreferencesContext<AppPreferences>();

  const now = useMinuteClock();
  const today = dayKeyOf(now, APP_TIMEZONE);
  const [date, setDate] = useState<DayKey>(today);
  const { monday } = useMemo(() => weekOf(date, APP_TIMEZONE), [date]);
  const isOnToday = weekOf(today, APP_TIMEZONE).monday.equals(monday);

  const [listLayout, setListLayout] = useState<boolean | null>(null);
  const {
    open: showBottomModal,
    modal: bottomModal,
    close: closeBottomModal,
  } = useBottomModal();
  const { data: myBookings } = useGetBookings();
  const { data: topics } = useGetBookingTopics();
  const slotsQuery = useGetBookingSlots(topicId, monday);
  const states = useQueryStates(slotsQuery, { isEmpty: () => false });
  const currentTopic = useMemo(
    () => getCalendarPropsFromTopic(topics, topicId),
    [topics, topicId],
  );

  const hasSmallSlots =
    !!currentTopic.slotLength &&
    currentTopic.slotLength <= SMALL_SLOT_MAX_DURATION;
  const defaultListLayout = !!currentTopic.agendaView || hasSmallSlots;
  const showList = listLayout ?? defaultListLayout;

  useEffect(() => {
    setListLayout(null);
  }, [topicId]);

  const slots = useMemo<SlotEntry[] | undefined>(
    () =>
      slotsQuery.data?.map(slot => {
        const start = DateTime.fromJSDate(slot.startsAt as Date, {
          zone: APP_TIMEZONE,
        });
        const end = DateTime.fromJSDate(slot.endsAt as Date, {
          zone: APP_TIMEZONE,
        });
        return {
          ...slot,
          start,
          end,
          duration: end.diff(start, 'minutes').minutes,
          title: slot.description || '',
          key: String(slot.id),
        };
      }),
    [slotsQuery.data],
  );
  // The grid's logic reads the times as milliseconds
  const byDay = useMemo(
    () =>
      groupByDay(
        (slots ?? []).map(slot => ({
          start: slot.start.toMillis(),
          end: slot.end.toMillis(),
          slot,
        })),
        APP_TIMEZONE,
      ),
    [slots],
  );

  const handlePress = useCallback(
    (evt: BookingCalendarEvent) => {
      const booking = myBookings?.find(b => b.id === evt.id);
      if (isPastSlot(evt)) return;
      if (evt.isBooked) {
        if (booking?.seat?.id) {
          navigation.navigate('BookingSeat', {
            bookingId: booking.id,
            slotId: String(booking.id),
            seatId: booking.seat.id,
            topicId: booking.subtopic?.id || booking.topic.id,
          });
          return;
        } else if (booking) {
          navigation.navigate('Booking', { id: booking.id });
          return;
        }
      }
      if (!evt.isBooked && canBeBookedWithSeatSelection(evt)) {
        navigation.navigate('BookingSeatSelection', {
          slotId: String(evt.id),
          startHour: evt.start.toFormat('HH:mm'),
          endHour: evt.end.toFormat('HH:mm'),
          day: evt.start.toFormat('d MMMM'),
          hasSeatSelection: evt.hasSeatSelection,
          topicId,
          startsAt: evt.start.toISO() ?? undefined,
        });
        return;
      }
      showBottomModal(
        <BookingSlotModal
          topicId={topicId}
          topicName={topicName}
          item={evt}
          close={closeBottomModal}
        />,
      );
    },
    [
      myBookings,
      navigation,
      showBottomModal,
      topicId,
      topicName,
      closeBottomModal,
    ],
  );

  const screenOptions = useMemo<AgendaOption[]>(
    () => [
      { id: 'refresh', title: t('agendaScreen.refresh') },
      // At large text the week is always a list: the switch would do nothing
      ...(isLarge
        ? []
        : [
            {
              id: 'toggleView',
              title: showList
                ? t('bookingSlots.showGrid')
                : t('bookingSlots.showList'),
            },
          ]),
    ],
    [t, showList, isLarge],
  );

  const onPressOption = useCallback(
    ({ nativeEvent: { event } }: NativeActionEvent) => {
      if (event === 'refresh') slotsQuery.refetch();
      if (event === 'toggleView') setListLayout(!showList);
    },
    [slotsQuery, showList],
  );

  const optionsMenuRef = useRef<MenuComponentRef>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <StatefulMenuView
          ref={optionsMenuRef}
          actions={screenOptions}
          onPressAction={onPressOption}
          accessible
          accessibilityRole="button"
          accessibilityLabel={t('common.options')}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => optionsMenuRef.current?.show()}
        >
          <IconButton
            {...hideFromScreenReader}
            icon={faEllipsisVertical}
            color={colors.link}
            size={fontSizes.lg}
            adjustSpacing={Platform.OS === 'ios' ? undefined : 'right'}
            style={
              Platform.OS === 'ios'
                ? { minWidth: 36, minHeight: 36, padding: 6 }
                : undefined
            }
          />
        </StatefulMenuView>
      ),
    });
  }, [navigation, colors, screenOptions, onPressOption, fontSizes.lg, t]);

  const placesLeft = (slot: BookingCalendarEvent) =>
    t('bookings.placesLeftValue', {
      count: Math.max(0, slot.places - slot.bookedPlaces),
      total: slot.places || 0,
    });

  /** "Wednesday 18 November, 09:00 to 10:00, Aula studio, Free, 12 of 24 places left" */
  const slotLabel = (slot: BookingCalendarEvent) =>
    [
      slot.start.setLocale(language).toFormat('cccc d LLLL'),
      t('bookingSlots.timeRange', {
        from: slot.start.toFormat('HH:mm'),
        to: slot.end.toFormat('HH:mm'),
      }),
      slot.location?.name,
      t(`bookings.status.${getSlotStatus(slot)}`),
      placesLeft(slot),
    ]
      .filter(Boolean)
      .join(', ');

  const days = useMemo(() => {
    const all = daysOfWeek(monday);
    const count = currentTopic.daysPerWeek || 5;
    return all.filter((day, i) => i < count || byDay.get(day)?.length);
  }, [monday, currentTopic.daysPerWeek, byDay]);

  const hourHeight = useMemo(() => {
    const shortest = Math.min(
      ...(slots ?? []).map(s => s.duration).filter(d => d > 0),
      currentTopic.slotLength || 60,
    );
    return Math.max(
      WEEK_GRID_HOUR,
      Math.ceil((MIN_SLOT_HEIGHT * 60) / shortest),
    );
  }, [slots, currentTopic.slotLength]);

  const isLoading = states.status === 'loading';
  const isEmpty = !!slots && slots.length === 0;
  let body;
  if (states.status === 'error') {
    body = (
      <RegionStateBlock
        states={states}
        style={styles.block}
        errorState={{ title: t('states.bookings.failedSlotsTitle') }}
      />
    );
  } else if (isEmpty) {
    body = (
      <StateBlock
        card
        style={styles.block}
        title={t('bookingSlots.emptyTitle')}
        text={t('bookingSlots.emptyText')}
        action={{
          label: t('agendaScreen.nextWeek'),
          onPress: () => setDate(monday.plus({ weeks: 1 }).toISODate()!),
        }}
      />
    );
  } else if (!showList && !isLarge) {
    body = (
      <WeekGrid
        days={days}
        today={today}
        now={now}
        entriesByDay={byDay}
        hours={gridHours(
          [...byDay.values()].flat(),
          APP_TIMEZONE,
          currentTopic.startHour ?? 8,
          currentTopic.endHour ?? 19,
        )}
        hourHeight={hourHeight}
        loading={isLoading}
        loadingLabel={t('bookingSlots.loading')}
        note={t('bookingSlots.tapToBook')}
        blockOf={({ slot }) => {
          const status = getSlotStatus(slot);
          // The places left fit as a third line in blocks of 64 px or more
          const tall = (slot.duration / 60) * hourHeight >= 64;
          return {
            key: slot.key,
            label: slotLabel(slot),
            color: getBookingStyle(slot, colors).color,
            title: t(`bookings.status.${status}`),
            lines: [
              slot.start.toFormat('HH:mm'),
              ...(!tall || status === 'booked' || status === 'concluded'
                ? []
                : [
                    t('bookingSlots.leftShort', {
                      count: Math.max(0, slot.places - slot.bookedPlaces),
                    }),
                  ]),
            ],
            onPress: () => handlePress(slot),
            disabled: status === 'concluded',
          };
        }}
      />
    );
  } else if (isLoading) {
    body = (
      <SkeletonRows
        count={4}
        leading="icon"
        trailing="chip"
        label={t('bookingSlots.loading')}
        style={styles.listSkeleton}
      />
    );
  } else {
    body = (
      <View>
        {isLarge && (
          <Text variant="secondaryText" style={styles.note}>
            {t('agendaScreen.weekAsList')}
          </Text>
        )}
        {[...byDay.entries()].map(([day, entries]) => {
          const dateTime = DateTime.fromISO(day, {
            zone: APP_TIMEZONE,
          }).setLocale(language);
          const label = dateTime.toFormat('ccc d LLL');
          // Screen readers get the weekday and month in full
          const spoken = dateTime.toFormat('cccc d LLLL');
          return (
            <View key={day}>
              <Text
                variant="title"
                weight="semibold"
                accessibilityRole="header"
                accessibilityLabel={
                  day === today
                    ? t('agendaScreen.todayDate', { date: spoken })
                    : spoken
                }
                style={styles.groupLabel}
              >
                {day === today
                  ? t('agendaScreen.todayDate', { date: label })
                  : label}
              </Text>
              <Card style={styles.card}>
                <List indented>
                  {entries.map(({ slot }) => {
                    const status = getSlotStatus(slot);
                    const statusLabel = t(`bookings.status.${status}`);
                    return (
                      <ListItem
                        key={slot.key}
                        title={`${slot.start.toFormat('HH:mm')} - ${slot.end.toFormat('HH:mm')}`}
                        titleStyle={styles.number}
                        subtitle={
                          status === 'booked'
                            ? t('bookingSlots.youBooked')
                            : placesLeft(slot)
                        }
                        leadingItem={
                          <OutlineIcon
                            name="clock"
                            color={colors.secondaryText}
                          />
                        }
                        chip={
                          <StatusChip
                            label={statusLabel}
                            tone={slotStatusTones[status]}
                          />
                        }
                        accessibilityRole="button"
                        accessibilityLabel={slotLabel(slot)}
                        disabled={status === 'concluded'}
                        onPress={() => handlePress(slot)}
                      />
                    );
                  })}
                </List>
              </Card>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <>
      <BottomModal dismissable {...bottomModal} />
      <HeaderAccessory style={styles.accessory}>
        <AgendaDateRow
          onSurface
          view="week"
          date={date}
          monday={monday}
          isOnToday={isOnToday}
          onStep={direction =>
            setDate(monday.plus({ weeks: direction }).toISODate()!)
          }
          onToday={() => setDate(today)}
        />
        <BookingSlotsLegendContent style={styles.legend} />
      </HeaderAccessory>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl manual queries={[slotsQuery]} />}
      >
        {body}
        <View style={styles.end} />
        <BottomBarSpacer />
      </ScrollView>
    </>
  );
};

const createStyles = ({ layout, spacing }: Theme) =>
  StyleSheet.create({
    accessory: {
      flexDirection: 'column',
      alignItems: 'stretch',
    },
    legend: {
      paddingHorizontal: layout.gutter,
      paddingBottom: spacing[3],
    },
    block: {
      marginHorizontal: layout.gutter,
      marginTop: spacing[4],
    },
    listSkeleton: {
      marginTop: spacing[2],
    },
    note: {
      paddingHorizontal: layout.gutter,
      paddingTop: spacing[4],
    },
    groupLabel: {
      paddingHorizontal: layout.gutter,
      paddingTop: spacing[5],
    },
    card: {
      marginTop: spacing[3],
    },
    number: {
      fontVariant: ['tabular-nums'],
    },
    end: {
      height: spacing[6],
    },
  });
