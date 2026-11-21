import { initReactI18next } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { APP_VERSION, BUILD_NO } from '@env';
import { AuthApi } from '@polito/auth-api-client';
import {
  ApiProvider,
  AuthIdentityValidator,
  PolitoAppConfig,
  PreferencesProvider,
  Sentry,
  createPolitoLinking,
  extendSuperJSON,
  initSentry,
  isEnvProduction,
} from '@polito/lib/core';
import {
  UnsupportedIdentityTypeError,
  mfaScreenTranslations,
} from '@polito/lib/features/auth';
import { FeedbackProvider, SplashProvider, UiProvider } from '@polito/lib/ui';

import i18n from 'i18next';

import { en, it } from '../assets/translations';
import { updateGlobalApiConfiguration } from './config/api';
import { isTestBuild } from './config/testBuild';
import { AppContent } from './core/components/AppContent';
import { DialogProvider } from './core/components/Dialog';
import { RootParamList } from './core/types/navigation';
import {
  AppPreferences,
  editablePreferenceKeys as appEditablePreferenceKeys,
  objectPreferenceKeys as appObjectPreferenceKeys,
  initialAppPreferences,
} from './core/types/preferences';
import { getFcmToken } from './core/utils/firebase';

extendSuperJSON();

i18n.use(initReactI18next).init({
  compatibilityJSON: 'v3',
  fallbackLng: 'en',
  // React Native renders text, not HTML: escaping showed "Dell&#39;Orso"
  // in labels built from names and titles
  interpolation: { escapeValue: false },
  resources: {
    en: {
      translation: { ...en, mfaScreen: mfaScreenTranslations.en },
    },
    it: {
      translation: { ...it, mfaScreen: mfaScreenTranslations.it },
    },
  },
});

// Test builds are private: they send nothing to the university's Sentry.
// They skip the setup entirely, because the native SDK starts with the DSN
// even when "enabled" is false
if (!isTestBuild) {
  initSentry({
    dsn: 'https://0b3fe6c2fc0bd91481a14b1ad5c6b00d@sentry.k8s.polito.it/3',
    enabled: isEnvProduction,
    appName: 'students',
    version: APP_VERSION,
    dist: BUILD_NO,
    environment: process.env.NODE_ENV,
  });
}

const appConfig = {
  id: 'students',
  keychainService: 'it.polito.students-app',
} satisfies PolitoAppConfig;

const linking = createPolitoLinking<RootParamList>(appConfig);

const createAuthClient = () => new AuthApi();
const getPushToken = () => getFcmToken();
const validateStudentIdentity: AuthIdentityValidator = identity => {
  if (identity.type !== 'student') {
    throw new UnsupportedIdentityTypeError(
      `User type ${identity.type} is not supported by the students app`,
    );
  }
};

const App = () => {
  return (
    <SafeAreaProvider>
      <SplashProvider>
        {/* Provide the app-specific preference key lists and types */}
        <PreferencesProvider<AppPreferences>
          extraEditableKeys={appEditablePreferenceKeys}
          extraObjectKeys={appObjectPreferenceKeys}
          initialPreferences={initialAppPreferences}
        >
          <UiProvider<RootParamList> linking={linking}>
            <FeedbackProvider>
              <ApiProvider<AppPreferences>
                config={appConfig}
                createAuthClient={createAuthClient}
                getPushToken={getPushToken}
                validateIdentity={validateStudentIdentity}
                updateApiConfiguration={updateGlobalApiConfiguration}
              >
                <DialogProvider />
                <AppContent />
              </ApiProvider>
            </FeedbackProvider>
          </UiProvider>
        </PreferencesProvider>
      </SplashProvider>
    </SafeAreaProvider>
  );
};

export default Sentry.withTouchEventBoundary(App);
