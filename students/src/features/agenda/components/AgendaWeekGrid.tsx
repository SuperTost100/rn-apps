import { useTranslation } from 'react-i18next';

import { APP_TIMEZONE } from '@polito/lib/core';
import { courseTileColor, useTheme } from '@polito/lib/ui';

import { DateTime } from 'luxon';

import { AgendaItem } from '../types/AgendaItem';
import {
  AgendaEntry,
  blockTitleOf,
  shortTitle,
  titleOf,
  typeLabelOf,
} from '../utils/agendaItems';
import { DayKey, gridHours } from '../utils/agendaLogic';
import { useItemLabel, useOpenItem } from './AgendaItemRow';
import { WeekGrid } from './WeekGrid';

interface Props {
  days: DayKey[];
  today: DayKey;
  now: number;
  entriesByDay: Map<DayKey, AgendaEntry[]>;
  /** Draws grey blocks in the grid while the week loads */
  loading?: boolean;
  onOpenDay: (day: DayKey) => void;
}

/**
 * The agenda's week on the shared grid. Saturday and Sunday appear when
 * they have items. Two overlapping items sit side by side when the column
 * holds them, otherwise they become one "N events" block that opens the day.
 */
export const AgendaWeekGrid = ({
  days,
  today,
  now,
  entriesByDay,
  loading = false,
  onOpenDay,
}: Props) => {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const openItem = useOpenItem();
  const itemLabel = useItemLabel();

  const shownDays = days.filter(
    (day, i) => i < 5 || entriesByDay.get(day)?.length,
  );
  const all = shownDays.flatMap(day => entriesByDay.get(day) ?? []);

  const blockColor = (item: AgendaItem) => {
    if ((item.type === 'lecture' || item.type === 'exam') && item.color)
      return courseTileColor(item.color);
    if (item.type === 'booking') return colors.successText;
    if (item.type === 'exam') return colors.warningText;
    return colors.secondaryText;
  };

  return (
    <WeekGrid<AgendaEntry>
      days={shownDays}
      today={today}
      now={now}
      entriesByDay={entriesByDay}
      hours={gridHours(all, APP_TIMEZONE)}
      loading={loading}
      loadingLabel={t('states.agenda.loading')}
      onOpenDay={onOpenDay}
      note={
        shownDays.length < 7
          ? t('agendaScreen.weekNoteWeekend')
          : t('agendaScreen.weekNote')
      }
      blockOf={(entry, blockWidth, blockHeight) => {
        const { item } = entry;
        const place =
          item.type === 'lecture'
            ? item.place?.name
            : item.type === 'booking'
              ? item.place
              : item.type === 'exam'
                ? item.places[0]?.name
                : undefined;
        const wideBlock = blockWidth >= 110;
        const displayTitle = wideBlock
          ? titleOf(item) || typeLabelOf(item, t)
          : item.type === 'lecture' || item.type === 'exam'
            ? blockTitleOf(item)
            : item.title
              ? shortTitle(item.title)
              : typeLabelOf(item, t);
        return {
          key: item.key,
          label: itemLabel(entry, now, true),
          color: blockColor(item),
          title: displayTitle,
          titleLines: wideBlock && blockHeight >= 68 ? 2 : 1,
          lines: [
            item.start.toFormat('HH:mm'),
            ...(place ? [place.replace(/^Laboratorio /, 'Lab. ')] : []),
          ],
          onPress: () => openItem(item),
        };
      }}
      groupOf={(day, entries) => ({
        key: `group-${entries[0].item.key}`,
        label: t('agendaScreen.groupLabel', {
          count: entries.length,
          date: DateTime.fromISO(day, { zone: APP_TIMEZONE })
            .setLocale(i18n.language)
            .toFormat('cccc d LLLL'),
          names: entries
            .map(e =>
              t('agendaScreen.titleAt', {
                title: titleOf(e.item),
                time: e.item.start.toFormat('HH:mm'),
              }),
            )
            .join(', '),
        }),
        color: colors.secondaryText,
        title: t('agendaScreen.groupCount', { count: entries.length }),
        lines: entries.map(
          e => `${e.item.start.toFormat('HH:mm')} ${blockTitleOf(e.item)}`,
        ),
        onPress: () => onOpenDay(day),
      })}
      allDayOf={(entry, columnWidth) => ({
        key: entry.item.key,
        label: itemLabel(entry, now, true),
        color: colors.secondaryText,
        title:
          columnWidth >= 100
            ? entry.item.title || typeLabelOf(entry.item, t)
            : entry.item.type === 'exam'
              ? shortTitle(entry.item.title)
              : entry.item.title || typeLabelOf(entry.item, t),
        onPress: () => openItem(entry.item),
      })}
    />
  );
};
