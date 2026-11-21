// sort-imports-ignore
import App from './src/App';
import { registerRootComponent } from 'expo';

// Only load the ~1.3 MB FormatJS Intl polyfill + golden timezone tables on
// runtimes that lack native Intl.DateTimeFormat with IANA time zones.
const needsIntlDateTimePolyfill = () => {
  try {
    if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) return true;
    const fmt = new Intl.DateTimeFormat('it', {
      timeZone: 'Europe/Rome',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    return fmt.resolvedOptions().timeZone !== 'Europe/Rome';
  } catch {
    return true;
  }
};

if (needsIntlDateTimePolyfill()) {
  require('@formatjs/intl-getcanonicallocales/polyfill');
  require('@formatjs/intl-locale/polyfill');
  require('@formatjs/intl-datetimeformat/polyfill');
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
