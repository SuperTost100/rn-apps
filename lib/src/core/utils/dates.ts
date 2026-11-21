import { DateTime, IANAZone, Settings } from 'luxon';

const MACHINE_DATE_REGEX = /([0-9]{4})-0?([0-9]+)-0?([0-9]+)/;

export const APP_TIMEZONE = IANAZone.create('Europe/Rome');

const formatters = new Map<string, Intl.DateTimeFormat>();
const getFormatter = (
  key: string,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
) => {
  const cacheKey = `${locale ?? 'default'}:${key}`;
  let fmt = formatters.get(cacheKey);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, {
      timeZone: 'Europe/Rome',
      ...options,
    });
    formatters.set(cacheKey, fmt);
  }
  return fmt;
};

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export const formatDate = (date: Date) => {
  const dt = DateTime.fromJSDate(date, { zone: APP_TIMEZONE });
  return `${pad2(dt.day)}/${pad2(dt.month)}/${dt.year}`;
};

export const formatReadableDate = (date: Date, short = false) => {
  const locale = Settings.defaultLocale || undefined;
  return getFormatter(short ? 'md-short' : 'md-long', locale, {
    month: short ? 'short' : 'long',
    day: 'numeric',
  }).format(date);
};

export const formatDateFromString = (date: string | null) => {
  if (!date) return '';
  const dt = DateTime.fromISO(date, { zone: APP_TIMEZONE });
  return `${pad2(dt.day)}/${pad2(dt.month)}/${dt.year}`;
};

export const formatDateTime = (date: Date) => {
  const dt = DateTime.fromJSDate(date, { zone: APP_TIMEZONE });
  return `${pad2(dt.day)}/${pad2(dt.month)}/${dt.year} ${pad2(dt.hour)}:${pad2(dt.minute)}`;
};

export const formatDateTimeAccessibility = (
  date: Date,
): { date: string; time: string } => {
  const dt = DateTime.fromJSDate(date, { zone: APP_TIMEZONE });
  return {
    date: `${pad2(dt.day)}/${pad2(dt.month)}/${dt.year}`,
    time: `${pad2(dt.hour)}:${pad2(dt.minute)}`,
  };
};

export const formatDateWithTimeIfNotNull = (date: Date) => {
  if (!date.getHours()) {
    return formatDate(date);
  }
  return formatDateTime(date);
};

export const formatMachineDate = (date: Date) => {
  return (
    `${date.getFullYear()}-` +
    `${(date.getMonth() + 1).toString().padStart(2, '0')}-` +
    `${date.getDate().toString().padStart(2, '0')}`
  );
};

const formatTime = (date: Date, format: string) => {
  return DateTime.fromJSDate(date, {
    zone: APP_TIMEZONE,
  }).toFormat(format);
};

export const dateFormatter = (format: string) => {
  return (date: Date) => {
    return formatTime(date, format);
  };
};

export const isCurrentMonth = (date: DateTime): boolean => {
  const today = DateTime.now();
  return today.year === date.year && today.month === date.month;
};

export const isCurrentYear = (date: DateTime): boolean => {
  return DateTime.now().year === date.year;
};

export const convertMachineDateToFormatDate = (date: string) => {
  return date.replace(MACHINE_DATE_REGEX, '$3/$2/$1');
};

export const isValidDate = (date: Date) => {
  return date.toISOString() !== new Date(0).toISOString();
};

export const toOASTruncable = (date: DateTime) => {
  // This fix is needed to correct the truncation made by OpenAPI Generator,
  // which cuts off the first characters of the date. This causes issues because
  // OpenAPI returns the date in UTC format, and in particular, when it comes to midnight (00:00),
  // the conversion can result in an hour of 23:00 on the previous day.
  return date.plus({ minute: date.offset }).toJSDate();
};
