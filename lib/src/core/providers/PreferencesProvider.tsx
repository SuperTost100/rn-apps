import {
  PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  AccessibilityContext,
  DisplayPreferencesContext,
  PreferencesContext,
  PreferencesContextProps,
  PreferencesUpdateContext,
  editablePreferenceKeys as commonEditablePreferenceKeys,
  objectPreferenceKeys as commonObjectPreferenceKeys,
} from '../contexts/PreferencesContext';
import { useDeviceLanguage } from '../hooks/useDeviceLanguage';
import { Accessibility } from '../types/Accessibility';

type PreferencesProviderProps<
  Extra,
  EditableKeys extends readonly string[] = readonly string[],
  ObjectKeys extends readonly string[] = readonly string[],
> = PropsWithChildren<{
  /** All additional preference keys that the app wants persisted */
  extraEditableKeys?: EditableKeys;
  /** Subset of extraEditableKeys that should be treated as objects (JSON) */
  extraObjectKeys?: ObjectKeys;
  /** Optional initial partial preferences to seed the context */
  initialPreferences?: Partial<PreferencesContextProps<Extra>>;
}>;

/**
 * Generic provider: Extra is the app-specific preferences shape that will be
 * merged with the common preferences. The provider accepts arrays of extra
 * keys so it can read/write them from AsyncStorage without depending on
 * app code at the common package level.
 */
export const PreferencesProvider = <Extra extends Record<string, any> = {}>({
  children,
  extraEditableKeys = [],
  extraObjectKeys = [],
  initialPreferences,
}: PreferencesProviderProps<Extra>) => {
  const deviceLanguage = useDeviceLanguage();

  const editableKeys = useMemo(
    () =>
      Array.from(
        new Set([...commonEditablePreferenceKeys, ...extraEditableKeys]),
      ),
    [extraEditableKeys],
  );

  const objectKeysSet = useMemo(() => {
    const set = new Set<string>([
      ...commonObjectPreferenceKeys,
      ...extraObjectKeys,
    ]);
    return set;
  }, [extraObjectKeys]);

  const [preferencesContext, setPreferencesContext] = useState<
    PreferencesContextProps<Extra>
  >(
    () =>
      ({
        // basic defaults
        lastInstalledVersion: null,
        username: '',
        colorScheme: 'system',
        language: deviceLanguage,
        accessibility: {},
        placesSearched: [],
        updatePreference: () => {},
        ...initialPreferences,
      }) as unknown as PreferencesContextProps<Extra>,
  );

  const preferencesInitialized = useRef<boolean>(false);

  const updatePreference = useCallback(
    (key: keyof PreferencesContextProps<Extra> | string, value: unknown) => {
      const stringKey = String(key);
      // Update state immediately so toggles and filters respond on the same frame
      setPreferencesContext((oldP: PreferencesContextProps<Extra>) => ({
        ...oldP,
        [stringKey]: value,
      }));
      if (value === null) {
        AsyncStorage.removeItem(stringKey).catch(e =>
          console.warn(`Could not remove preference ${stringKey}`, e),
        );
        return;
      }

      let storageValue: string;
      if (objectKeysSet.has(stringKey)) {
        storageValue = JSON.stringify(value);
      } else if (typeof value === 'boolean') {
        storageValue = value.toString();
      } else {
        storageValue = value as string;
      }

      AsyncStorage.setItem(stringKey, storageValue).catch(e =>
        console.warn(`Could not persist preference ${stringKey}`, e),
      );
    },
    [objectKeysSet],
  );

  // Initialize preferences from AsyncStorage
  useEffect(() => {
    AsyncStorage.multiGet(editableKeys).then(storagePreferences => {
      const preferences: Record<string, unknown> = {
        updatePreference,
      };

      storagePreferences.forEach(([key, value]) => {
        if (value === null) return;

        if (objectKeysSet.has(key)) {
          try {
            preferences[key] = JSON.parse(value) ?? {};
          } catch (e) {
            preferences[key] = {};
          }
        } else {
          // language === 'system' is mapped to device language
          if (key === 'language' && value === 'system') {
            preferences[key] = deviceLanguage;
          } else {
            preferences[key] = value;
          }
        }
      });

      // Text and many screens read accessibility.fontSize, so store the
      // default font size once when it was never set.
      const accessibility = (preferences.accessibility ?? {}) as Accessibility;
      if (accessibility.fontSize === undefined) {
        preferences.accessibility = { ...accessibility, fontSize: 100 };
        AsyncStorage.setItem(
          'accessibility',
          JSON.stringify(preferences.accessibility),
        );
      }

      setPreferencesContext(oldP => ({
        ...oldP,
        ...(preferences as Partial<PreferencesContextProps<Extra>>),
      }));
    });
  }, [editableKeys, objectKeysSet, deviceLanguage, updatePreference]);

  // Preferences are loaded
  useEffect(() => {
    preferencesInitialized.current = true;
  }, [preferencesContext]);

  const displayPreferences = useMemo(
    () => ({
      colorScheme: preferencesContext.colorScheme,
      language: preferencesContext.language,
      username: preferencesContext.username,
    }),
    [
      preferencesContext.colorScheme,
      preferencesContext.language,
      preferencesContext.username,
    ],
  );

  return (
    <PreferencesUpdateContext.Provider value={updatePreference}>
      <DisplayPreferencesContext.Provider value={displayPreferences}>
        <AccessibilityContext.Provider value={preferencesContext.accessibility}>
          <PreferencesContext.Provider value={preferencesContext}>
            {preferencesInitialized.current && children}
          </PreferencesContext.Provider>
        </AccessibilityContext.Provider>
      </DisplayPreferencesContext.Provider>
    </PreferencesUpdateContext.Provider>
  );
};
