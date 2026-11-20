import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { APP_TIMEZONE } from '@polito/lib/core';
import {
  SkeletonBox,
  SkeletonRegion,
  Text,
  Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';

import { DateTime } from 'luxon';

import { DayKey, GridBlock, Timed, layoutDay } from '../utils/agendaLogic';

/** Height of one hour, as in the mockup (3.5rem) */
export const WEEK_GRID_HOUR = 56;
/** The column with the hours */
const GUTTER = 40;
/** Narrowest block that still holds a short course name */
const MIN_BLOCK_WIDTH = 56;
/** Blocks never get shorter than a touch target */
const MIN_BLOCK_HEIGHT = 48;

/** `color` mixed into `base`: the block's tint, as CSS color-mix does */
export const mix = (color: string, base: string, amount: number) => {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    const full =
      h.length === 3
        ? h
            .split('')
            .map(c => c + c)
            .join('')
        : h.slice(0, 6);
    return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
  };
  try {
    const a = parse(color);
    const b = parse(base);
    if ([...a, ...b].some(Number.isNaN)) return base;
    const out = a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount)));
    return `#${out.map(v => v.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return base;
  }
};

/** What one block of the grid shows and says */
export interface WeekGridBlock {
  key: string;
  /** The whole block for screen readers */
  label: string;
  /** The border, and the fill's tint */
  color: string;
  /** The first line, in bold */
  title?: string;
  /** Max lines for the title (default 1; 2 on wide/tall blocks) */
  titleLines?: number;
  lines?: string[];
  onPress?: () => void;
  disabled?: boolean;
}

interface Props<T extends Timed> {
  /** The day columns, in order */
  days: DayKey[];
  today: DayKey;
  now: number;
  entriesByDay: Map<DayKey, T[]>;
  /** The first hour and the hour after the last */
  hours: { from: number; to: number };
  /** Taller hours for short items. Default: 56 */
  hourHeight?: number;
  /** Draws grey blocks in the grid while the week loads */
  loading?: boolean;
  loadingLabel: string;
  blockOf: (entry: T, blockWidth: number, blockHeight: number) => WeekGridBlock;
  /**
   * One block for overlapping entries too crowded to sit apart. Without it
   * they stack in the group's height, each its own button
   */
  groupOf?: (day: DayKey, entries: T[]) => WeekGridBlock;
  /** The chip of an all-day entry; without it all-day entries are not drawn */
  allDayOf?: (entry: T, columnWidth: number) => WeekGridBlock;
  /** Makes the day headings buttons */
  onOpenDay?: (day: DayKey) => void;
  /** A line under the grid */
  note?: string;
}

/**
 * The week as a grid, edge to edge on the page: its own day header, a row
 * for all-day items, then the hours with one block per item. Overlapping
 * items sit side by side when the column holds two readable blocks. Screen
 * readers reach the blocks day by day, in time order.
 */
export const WeekGrid = <T extends Timed>({
  days,
  today,
  now,
  entriesByDay,
  hours: { from, to },
  hourHeight = WEEK_GRID_HOUR,
  loading = false,
  loadingLabel,
  blockOf,
  groupOf,
  allDayOf,
  onOpenDay,
  note,
}: Props<T>) => {
  const { t, i18n } = useTranslation();
  const styles = useStylesheet(createStyles);
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);

  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const columnWidth = width ? (width - GUTTER) / days.length : 0;
  const sideBySide = columnWidth / 2 >= MIN_BLOCK_WIDTH;
  const hasAllDay =
    !!allDayOf && days.some(day => entriesByDay.get(day)?.some(e => e.allDay));

  const format = (day: DayKey, f: string) =>
    DateTime.fromISO(day, { zone: APP_TIMEZONE })
      .setLocale(i18n.language)
      .toFormat(f);

  const renderButton = (block: WeekGridBlock, style?: object): ReactNode => (
    <Pressable
      key={block.key}
      onPress={block.onPress}
      disabled={block.disabled || !block.onPress}
      accessibilityRole="button"
      accessibilityLabel={block.label}
      accessibilityState={{ disabled: block.disabled || !block.onPress }}
      style={[
        styles.block,
        {
          borderColor: block.color,
          backgroundColor: mix(block.color, colors.surface, 0.16),
        },
        style,
      ]}
    >
      <Text
        weight="bold"
        style={styles.blockTitle}
        numberOfLines={block.titleLines ?? 1}
      >
        {block.title}
      </Text>
      {block.lines?.map((line, i) => (
        <Text key={i} style={styles.blockText} numberOfLines={1}>
          {line}
        </Text>
      ))}
    </Pressable>
  );

  const renderBlock = (day: DayKey, block: GridBlock<T>, i: number) => {
    const top = (block.top / 60) * hourHeight;
    const height = Math.max(
      (block.length / 60) * hourHeight - 2,
      MIN_BLOCK_HEIGHT,
    );
    const blockWidth = columnWidth ? columnWidth / block.columns : 0;
    const position = {
      top,
      height,
      left: `${(block.column / block.columns) * 100}%`,
      width: `${100 / block.columns}%`,
    } as const;
    if (block.items.length === 1 || !groupOf) {
      return (
        <View
          key={`block-${i}`}
          style={[styles.blockSlot, styles.stack, position]}
        >
          {block.items.map(entry =>
            renderButton(blockOf(entry, blockWidth, height)),
          )}
        </View>
      );
    }
    return (
      <View key={`group-${i}`} style={[styles.blockSlot, position]}>
        {renderButton(groupOf(day, block.items))}
      </View>
    );
  };

  // The grey blocks while loading: a fixed pattern, so the grid has a shape
  const skeletonBlocks = (dayIndex: number) =>
    [
      [0.5, 1.5],
      [2, 1.5],
      [5.5, 1.5],
    ]
      .filter((_, j) => (dayIndex + j) % 3 !== 2)
      .map(([start, length], j) => (
        <View
          key={j}
          style={[
            styles.blockSlot,
            {
              top: start * WEEK_GRID_HOUR,
              height: length * WEEK_GRID_HOUR - 2,
              left: 0,
              right: 0,
            },
          ]}
        >
          <SkeletonBox height={length * WEEK_GRID_HOUR - 2} radius={4} />
        </View>
      ));

  const nowTime = DateTime.fromMillis(now, { zone: APP_TIMEZONE });
  const nowTop =
    ((nowTime.hour - from) * 60 + nowTime.minute) * (hourHeight / 60);
  const showNow =
    !loading && nowTop >= 0 && nowTop <= hours.length * hourHeight;

  const grid = (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <View style={{ width: GUTTER }} />
        {days.map(day => {
          const isToday = day === today;
          const content = (
            <>
              <Text
                variant="secondaryText"
                weight="semibold"
                style={[styles.muted, styles.small]}
              >
                {format(day, 'ccc')}
              </Text>
              <View style={[styles.headNumber, isToday && styles.todayNumber]}>
                <Text
                  variant="title"
                  weight="bold"
                  style={isToday ? styles.onToday : undefined}
                >
                  {format(day, 'd')}
                </Text>
              </View>
            </>
          );
          if (!onOpenDay)
            return (
              // Each block says its own date: the headings stay silent
              <View
                key={day}
                style={styles.headDay}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {content}
              </View>
            );
          return (
            <Pressable
              key={day}
              onPress={() => onOpenDay(day)}
              accessibilityRole="button"
              accessibilityLabel={[
                format(day, 'cccc d LLLL'),
                isToday ? t('agendaScreen.todayState') : undefined,
                t('agendaScreen.openDayHint'),
              ]
                .filter(Boolean)
                .join(', ')}
              style={styles.headDay}
            >
              {content}
            </Pressable>
          );
        })}
      </View>
      {hasAllDay && !loading && (
        <View style={styles.allDayBlock}>
          {/* On its own line above the chips: the time gutter is narrower
              than "Tutto il giorno" */}
          <Text
            variant="secondaryText"
            style={[styles.muted, styles.small, styles.allDayLabel]}
          >
            {t('agendaScreen.allDay')}
          </Text>
          <View style={styles.allDay}>
            <View style={{ width: GUTTER }} />
            {days.map(day => (
              <View key={day} style={styles.allDayColumn}>
                {(entriesByDay.get(day) ?? [])
                  .filter(e => e.allDay)
                  .map(entry => {
                    const chip = allDayOf!(entry, columnWidth);
                    return (
                      <Pressable
                        key={chip.key}
                        onPress={chip.onPress}
                        accessibilityRole="button"
                        accessibilityLabel={chip.label}
                        style={styles.allDayChip}
                      >
                        <Text
                          weight="bold"
                          style={styles.allDayText}
                          numberOfLines={2}
                        >
                          {chip.title}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
            ))}
          </View>
        </View>
      )}
      <View style={styles.body}>
        <View
          style={{ width: GUTTER }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {hours.map(hour => (
            <View key={hour} style={[styles.hour, { height: hourHeight }]}>
              <Text
                variant="secondaryText"
                style={[styles.muted, styles.small, styles.number]}
              >
                {String(hour).padStart(2, '0')}
              </Text>
            </View>
          ))}
        </View>
        {days.map((day, dayIndex) => {
          const blocks = layoutDay(
            (entriesByDay.get(day) ?? []).filter(e => !e.allDay),
            DateTime.fromISO(day, { zone: APP_TIMEZONE }).set({ hour: from }),
            sideBySide,
          );
          return (
            <View
              key={day}
              style={[
                styles.column,
                { height: hours.length * hourHeight },
                day === today && styles.todayColumn,
              ]}
            >
              {hours.map((hour, i) => (
                <View
                  key={hour}
                  style={[styles.line, { top: i * hourHeight }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              ))}
              {loading
                ? skeletonBlocks(dayIndex)
                : blocks.map((block, i) => renderBlock(day, block, i))}
              {showNow && day === today && (
                <View
                  style={[styles.nowLine, { top: nowTop - 1 }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <View style={styles.nowDot} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.grid}>
      {loading ? (
        <SkeletonRegion label={loadingLabel}>{grid}</SkeletonRegion>
      ) : (
        grid
      )}
      {!loading && !!note && (
        <Text variant="secondaryText" style={styles.note}>
          {note}
        </Text>
      )}
    </View>
  );
};

const createStyles = ({ colors, layout, shapes, spacing }: Theme) =>
  StyleSheet.create({
    grid: {
      marginTop: spacing[2],
    },
    head: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    headDay: {
      flex: 1,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headNumber: {
      minWidth: 28,
      height: 28,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 2,
    },
    todayNumber: {
      backgroundColor: colors.title,
    },
    onToday: {
      color: colors.surface,
    },
    muted: {
      color: colors.secondaryText,
    },
    small: {
      fontSize: 12,
      lineHeight: 16,
    },
    number: {
      fontVariant: ['tabular-nums'],
    },
    allDayBlock: {
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    allDay: {
      flexDirection: 'row',
    },
    allDayLabel: {
      paddingHorizontal: spacing[1],
      paddingTop: spacing[1],
    },
    allDayColumn: {
      flex: 1,
    },
    allDayChip: {
      minHeight: 48,
      margin: 2,
      padding: spacing[1],
      borderRadius: shapes.sm,
      backgroundColor: colors.neutralChipBg,
      justifyContent: 'center',
    },
    allDayText: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.neutralChipText,
    },
    body: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    hour: {
      paddingTop: 2,
      paddingHorizontal: spacing[1],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    column: {
      flex: 1,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderColor: colors.divider,
    },
    todayColumn: {
      backgroundColor: colors.weekToday,
    },
    line: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.divider,
    },
    blockSlot: {
      position: 'absolute',
      paddingHorizontal: 2,
    },
    stack: {
      gap: 2,
    },
    block: {
      flex: 1,
      borderWidth: 1,
      borderRadius: shapes.sm,
      padding: spacing[1],
      gap: 2,
      overflow: 'hidden',
    },
    blockTitle: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.title,
    },
    blockText: {
      fontSize: 11,
      lineHeight: 14,
      color: colors.prose,
      fontVariant: ['tabular-nums'],
    },
    nowLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 2,
      backgroundColor: colors.nowMark,
    },
    nowDot: {
      position: 'absolute',
      left: -4,
      top: -3,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.nowMark,
    },
    note: {
      paddingHorizontal: layout.gutter,
      paddingTop: spacing[3],
    },
  });
