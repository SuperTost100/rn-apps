// sort-imports-ignore
import App from './src/App';
import { registerRootComponent } from 'expo';

// Only load the ~1.3 MB FormatJS Intl polyfill + golden timezone tables on
// runtimes whose Intl.DateTimeFormat cannot do what the app needs: IANA time
// zones, and formatToParts that labels a lone weekday or month. Luxon reads
// every weekday and month name outside English from those parts, and Hermes
// on iOS returns a format with a single field as one literal part, so Italian
// dates read "null 4 null"
const needsIntlDateTimePolyfill = () => {
  try {
    if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return true;
    const labels = (options, type) =>
      new Intl.DateTimeFormat('it', { timeZone: 'Europe/Rome', ...options })
        .formatToParts(new Date(0))
        .some(part => part.type === type);
    const fmt = new Intl.DateTimeFormat('it', {
      timeZone: 'Europe/Rome',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    return (
      fmt.resolvedOptions().timeZone !== 'Europe/Rome' ||
      !labels({ weekday: 'short' }, 'weekday') ||
      !labels({ month: 'short' }, 'month')
    );
  } catch {
    return true;
  }
};

if (needsIntlDateTimePolyfill()) {
  require('@formatjs/intl-getcanonicallocales/polyfill');
  require('@formatjs/intl-locale/polyfill');
  // The forced entry: the plain one keeps a native Intl.DateTimeFormat that
  // passes its own checks, even with the broken formatToParts above
  require('@formatjs/intl-datetimeformat/polyfill-force');
  require('@formatjs/intl-datetimeformat/locale-data/it');
  require('@formatjs/intl-datetimeformat/locale-data/en');
  require('@formatjs/intl-datetimeformat/add-golden-tz');
  if ('__setDefaultTimeZone' in Intl.DateTimeFormat) {
    Intl.DateTimeFormat.__setDefaultTimeZone('Europe/Rome');
  }
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
