import {
  PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState } from 'react-native';

import type { ResponseError } from '@polito/auth-api-client';
import NetInfo from '@react-native-community/netinfo';
import * as Sentry from '@sentry/react-native';
import { experimental_createQueryPersister } from '@tanstack/query-persist-client-core';
import {
  Query,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query';

import { type SQLiteDatabase, openDatabaseAsync } from 'expo-sqlite';
import { DateTime } from 'luxon';
import SuperJSON from 'superjson';

import { PolitoAppConfig } from '../config';
import {
  ApiContext,
  ApiContextProps,
  Credentials,
} from '../contexts/ApiContext';
import { AuthApiContext } from '../contexts/AuthApiContext';
import { useSetFeedback } from '../contexts/FeedbackContext';
import { PolitoAppContext } from '../contexts/PolitoAppContext';
import {
  useDisplayPreferences,
  useUpdatePreference,
} from '../contexts/PreferencesContext';
import { useSplashContext } from '../contexts/SplashContext';
import {
  AuthApiClient,
  AuthIdentityValidator,
  PushTokenProvider,
} from '../types/auth';
import { APP_TIMEZONE } from '../utils/dates';
import { isEnvProduction } from '../utils/env';
import { isRequestTimeout } from '../utils/fetchWithTimeout';
import { createPolitoAppKeychainServices } from '../utils/keychain';
import { isFinalAnswer, isResponseError } from '../utils/queries';
import { errorPresentation } from '../utils/queryStates';

const DATA_MAX_AGE = 1000 * 3600 * 24 * 7;
const PERSISTER_PREFIX = 'tanstack-query';
const WRITE_FLUSH_MS = 150;

/**
 * Direct WAL-mode SQLite store over the same `queryClient` / `storage` table
 * used by `expo-sqlite/kv-store`. Reads all rows in a single SQL query (started
 * eagerly at module load in parallel with PreferencesProvider), serves runtime
 * reads from memory, and coalesces bursts of query writes into one WAL
 * transaction instead of N individual fsyncs.
 */
class FastQueryStorage {
  private dbPromise: Promise<SQLiteDatabase> | null = null;
  private cache: Map<string, string> | null = null;
  private loadPromise: Promise<Map<string, string>> | null = null;
  private pending = new Map<string, string | null>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushChain: Promise<void> = Promise.resolve();

  private getDb(): Promise<SQLiteDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = (async () => {
        const db = await openDatabaseAsync('queryClient');
        await db.execAsync(
          'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; CREATE TABLE IF NOT EXISTS storage (key TEXT PRIMARY KEY NOT NULL, value TEXT);',
        );
        return db;
      })();
    }
    return this.dbPromise;
  }

  preload(): Promise<Map<string, string>> {
    if (this.cache) return Promise.resolve(this.cache);
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        const db = await this.getDb();
        const rows = await db.getAllAsync<{ key: string; value: string }>(
          'SELECT key, value FROM storage;',
        );
        const map = new Map<string, string>();
        for (const row of rows) {
          if (row.value !== null) map.set(row.key, row.value);
        }
        // Apply any writes queued while loading
        for (const [k, v] of this.pending) {
          if (v === null) map.delete(k);
          else map.set(k, v);
        }
        this.cache = map;
        return map;
      })().catch(e => {
        this.loadPromise = null;
        throw e;
      });
    }
    return this.loadPromise;
  }

  private scheduleFlush() {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, WRITE_FLUSH_MS);
  }

  private flushNow(): Promise<void> {
    if (this.pending.size === 0) return this.flushChain;
    const batch = Array.from(this.pending.entries());
    this.pending.clear();
    this.flushChain = this.flushChain
      .then(async () => {
        const db = await this.getDb();
        await db.withTransactionAsync(async () => {
          for (const [key, value] of batch) {
            if (value === null) {
              await db.runAsync('DELETE FROM storage WHERE key = ?;', key);
            } else {
              await db.runAsync(
                'INSERT INTO storage (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;',
                key,
                value,
              );
            }
          }
        });
      })
      .catch(e => console.warn('Could not flush persisted queries', e));
    return this.flushChain;
  }

  async getItem(key: string): Promise<string | null> {
    if (this.cache) return this.cache.get(key) ?? null;
    const map = await this.preload();
    return map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.cache?.set(key, value);
    this.pending.set(key, value);
    this.scheduleFlush();
  }

  removeItem(key: string): void {
    this.cache?.delete(key);
    this.pending.set(key, null);
    this.scheduleFlush();
  }

  removeKeysAsync(keys: string[]): void {
    if (keys.length === 0) return;
    for (const key of keys) {
      this.cache?.delete(key);
      this.pending.set(key, null);
    }
    this.scheduleFlush();
  }

  async entries(): Promise<[string, string][]> {
    const map = await this.preload();
    return Array.from(map.entries());
  }

  async clear(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.pending.clear();
    this.cache?.clear();
    await this.flushChain;
    const db = await this.getDb();
    await db.runAsync('DELETE FROM storage;');
  }
}

const queryStorage = new FastQueryStorage();
// Start reading persisted queries immediately in parallel with PreferencesProvider
queryStorage.preload().catch(() => {});

const queryPersister = experimental_createQueryPersister({
  storage: {
    getItem: key => queryStorage.getItem(key),
    setItem: (key, value: string) => queryStorage.setItem(key, value),
    removeItem: key => queryStorage.removeItem(key),
    entries: () => queryStorage.entries(),
  },
  prefix: PERSISTER_PREFIX,
  serialize: SuperJSON.stringify,
  deserialize: SuperJSON.parse,
  maxAge: DATA_MAX_AGE,
  refetchOnRestore: true,
});

const restorePersistedQueries = async (queryClient: QueryClient) => {
  const entries = await queryStorage.entries();
  const now = Date.now();
  const staleKeys: string[] = [];

  for (const [key, value] of entries) {
    if (!key.startsWith(PERSISTER_PREFIX)) continue;
    try {
      const persisted = SuperJSON.parse<{
        buster?: string;
        queryKey?: readonly unknown[];
        state?: { data?: unknown; dataUpdatedAt?: number };
      }>(value);
      const updatedAt = persisted?.state?.dataUpdatedAt;
      if (
        !persisted?.queryKey ||
        !persisted?.state ||
        persisted.buster !== '' ||
        typeof updatedAt !== 'number' ||
        now - updatedAt > DATA_MAX_AGE
      ) {
        staleKeys.push(key);
        continue;
      }
      queryClient.setQueryData(persisted.queryKey, persisted.state.data, {
        updatedAt,
      });
    } catch {
      // One corrupt entry must never abort restoring the remaining cache
      staleKeys.push(key);
    }
  }

  // Delete expired/corrupt rows asynchronously after hydration completes
  if (staleKeys.length > 0) {
    queryStorage.removeKeysAsync(staleKeys);
  }
};

export const clearPersistedQueryCache = () => queryStorage.clear();

type ApiProviderProps = PropsWithChildren<{
  /** App-owned identity and keychain configuration */
  config: PolitoAppConfig;
  /** Creates the generated auth client owned and configured by this app */
  createAuthClient: () => AuthApiClient;
  /** Optional app-owned push transport used to register this device */
  getPushToken?: PushTokenProvider;
  /** Optional app-owned policy for identities returned by the shared login */
  validateIdentity?: AuthIdentityValidator;
  /** Configures the app-specific API client(s) with the token and language */
  updateApiConfiguration: (params: {
    token?: string;
    language?: string;
  }) => void;
}>;

/**
 * Shared API provider: owns the react-query client, global 401/error handling
 * and connectivity feedback. App identity drives the shared keychain, SSO and
 * persistence configuration; the app only plugs in its generated API clients.
 *
 * `Prefs` is the app-specific preferences shape (e.g. `ApiProvider<AppPreferences>`),
 * mirroring `PreferencesProvider<AppPreferences>`.
 */
export const ApiProvider = <Prefs extends object = {}>({
  children,
  config,
  createAuthClient,
  getPushToken,
  validateIdentity,
  updateApiConfiguration,
}: ApiProviderProps) => {
  const { t } = useTranslation();
  const [apiContext, setApiContext] = useState<ApiContextProps>({
    isLogged: false,
    username: '',
    token: '',
    refreshContext: () => {},
  });
  const [hasResolvedInitialCredentials, setHasResolvedInitialCredentials] =
    useState(false);
  const setFeedback = useSetFeedback();
  const { language, username } = useDisplayPreferences();
  const updatePreference = useUpdatePreference<Prefs>();
  const languageRef = useRef(language);
  languageRef.current = language;
  const splashContext = useSplashContext();
  const authApiContext = useMemo(
    () => ({ client: createAuthClient(), getPushToken, validateIdentity }),
    [createAuthClient, getPushToken, validateIdentity],
  );
  const keychainServices = useMemo(
    () => createPolitoAppKeychainServices(config),
    [config],
  );
  const resetCredentials = useCallback(async () => {
    await keychainServices.credentials.resetCredentials();
    await keychainServices.mfaPrivateKey.resetPrivateKeyMFA();
  }, [keychainServices]);

  /** A 401 logs the user out, whatever request got it */
  const handleUnauthorized = useCallback(
    async (client: QueryClient) => {
      await resetCredentials();
      updatePreference('politoAuthnEnrolmentStatus', {});
      Sentry.setUser(null);
      updateApiConfiguration({ language });
      setApiContext(c => ({
        ...c,
        isLogged: false,
        username: '',
        token: '',
      }));
      await clearPersistedQueryCache();
      await client.invalidateQueries();
    },
    [language, resetCredentials, updateApiConfiguration, updatePreference],
  );

  const readServerMessage = useCallback(async (error: ResponseError) => {
    try {
      const { message } = (await error.response.clone().json()) as {
        message?: string;
      };
      if (!isEnvProduction) {
        console.error(message);
        console.error(JSON.stringify(error));
      }
      return message;
    } catch {
      return undefined;
    }
  }, []);

  /**
   * Mutations are actions the user took: the alert stays, with the server's
   * explanation when it gives one. Calls the app makes on its own, marked
   * with `meta: { quietErrors: true }`, show nothing, but a 401 still ends
   * the session
   */
  const mutationErrorHandler = useCallback(
    async (error: unknown, client: QueryClient, quiet = false) => {
      if (!isResponseError(error)) return;
      if (error.response.status === 401) await handleUnauthorized(client);
      if (quiet) return;
      const message = await readServerMessage(error);
      // The login alert is handled in the login screen
      if (!error.response.url?.includes('/login'))
        Alert.alert(
          t('common.error'),
          message ?? t('common.somethingWentWrong'),
        );
    },
    [handleUnauthorized, readServerMessage, t],
  );

  /**
   * Queries: when older data stays on screen, a short snackbar says the
   * refresh failed. Without data, a region that renders states
   * (useQueryStates) shows the failure itself, so it gets no alert. Background consumers marked with
   * useQuietQueryErrors say nothing. Screens not converted yet keep an
   * alert, with a translated message and Try again, never the server's text.
   */
  const queryErrorHandler = useCallback(
    async (
      error: unknown,
      query: Query<unknown, unknown, unknown>,
      client: QueryClient,
    ) => {
      // A timeout is handled as a failed load, without a server message
      if (!isResponseError(error)) {
        if (!isRequestTimeout(error)) return;
      } else {
        if (error.response.status === 401) {
          // Unchanged: log out and show what the server said
          await mutationErrorHandler(error, client);
          return;
        }
        await readServerMessage(error);
        if (error.response.url?.includes('/login')) return;
      }
      const retry = () => {
        query.fetch().catch(() => {});
      };
      const presentation = errorPresentation(query);
      if (presentation === 'quiet') return;
      // Older data stays on screen: a short snackbar says the refresh failed,
      // whichever screen reads the query
      if (query.state.data !== undefined) {
        const { dataUpdatedAt } = query.state;
        setFeedback({
          id: 'refresh-failed',
          text: dataUpdatedAt
            ? t('states.refreshFailed', {
                time: DateTime.fromMillis(dataUpdatedAt, {
                  zone: APP_TIMEZONE,
                }).toFormat('HH:mm'),
              })
            : t('states.refreshFailedNoTime'),
          action: { label: t('states.tryAgain'), onPress: retry },
        });
        return;
      }
      // Nothing to show: a region that renders states says so itself. A
      // timeout without data raises no alert, as other network failures:
      // regions show it, and an inline lookup (FAQ suggestions) just stays
      // empty
      if (presentation === 'states' || !isResponseError(error)) return;
      Alert.alert(t('common.error'), t('states.loadFailed'), [
        { text: t('states.close'), style: 'cancel' },
        { text: t('states.tryAgain'), onPress: retry },
      ]);
    },
    [mutationErrorHandler, readServerMessage, setFeedback, t],
  );

  // The handlers change whenever their inputs do (the language, the snackbar
  // setter, which changes each time a snackbar shows). The client reads them
  // through refs, because a new client would leave every mounted useQuery
  // observing the old cache while writes and new screens used the new one
  const queryErrorHandlerRef = useRef(queryErrorHandler);
  const mutationErrorHandlerRef = useRef(mutationErrorHandler);
  useEffect(() => {
    queryErrorHandlerRef.current = queryErrorHandler;
    mutationErrorHandlerRef.current = mutationErrorHandler;
  }, [queryErrorHandler, mutationErrorHandler]);

  const [queryClient] = useState(() => {
    const client = new QueryClient({
      queryCache: new QueryCache({
        onError: (error, query) => {
          queryErrorHandlerRef.current(error, query, client);
        },
      }),
      defaultOptions: {
        queries: {
          gcTime: DATA_MAX_AGE,
          staleTime: 300000, // 5 minutes
          // No request starts offline: React Native's fetch has no timeout,
          // so one sent without a network can hang until the app restarts.
          // Saved data comes from restoreQueries at startup instead
          networkMode: 'online',
          // A request that timed out already waited its full limit: the
          // screen shows the failure with Try again instead of waiting more.
          // A 4xx answer (a missing page, a refused login) would only come
          // back the same
          retry: (failureCount, error) =>
            !isRequestTimeout(error) &&
            !isFinalAnswer(error) &&
            failureCount < (isEnvProduction ? 2 : 1),
          refetchOnWindowFocus: isEnvProduction,
          persister: queryPersister.persisterFn,
        },
        mutations: {
          retry: 0,
          onError(error, _variables, _result, context) {
            mutationErrorHandlerRef.current(
              error,
              client,
              context?.meta?.quietErrors === true,
            );
          },
        },
      },
    });
    return client;
  });

  const tokenRef = useRef<string>('');
  tokenRef.current = apiContext.token;

  // Language change: the API client must send the new Accept-Language before
  // any refetch. Done while rendering, because queries keyed by language (e.g.
  // emergencies) start fetching in their own effects, which run before this
  // provider's effects; the keychain refresh below is async and comes later
  const configuredLanguageRef = useRef(language);
  if (configuredLanguageRef.current !== language) {
    configuredLanguageRef.current = language;
    updateApiConfiguration({
      token: apiContext.token || undefined,
      language,
    });
  }

  useEffect(() => {
    // Update ApiContext based on the provided token and selected language
    const refreshContext = (credentials?: Credentials) => {
      if (credentials) {
        Sentry.setUser({ username: credentials.username });
      } else {
        Sentry.setUser(null);
      }

      updateApiConfiguration({
        token: credentials?.token,
        language: languageRef.current,
      });

      setApiContext(() => ({
        isLogged: !!credentials,
        username: credentials?.username ?? '',
        token: credentials?.token ?? '',
        refreshContext,
      }));
    };

    // Retrieve existing token from the keychain, if any
    keychainServices.credentials
      .getCredentials()
      .then(keychainCredentials => {
        let credentials: Credentials | undefined;

        if (username && keychainCredentials && keychainCredentials.password) {
          credentials = {
            username,
            token: keychainCredentials.password,
          };
        }
        refreshContext(credentials);
        setHasResolvedInitialCredentials(true);
      })
      .catch(e => {
        console.warn("Keychain couldn't be accessed!", e);
        refreshContext();
        setHasResolvedInitialCredentials(true);
      });
  }, [keychainServices, username, updateApiConfiguration]);

  // Language changes only need to update API headers, not re-read Keychain
  useEffect(() => {
    if (!hasResolvedInitialCredentials) return;
    updateApiConfiguration({
      token: tokenRef.current || undefined,
      language,
    });
  }, [hasResolvedInitialCredentials, language, updateApiConfiguration]);

  useEffect(() => {
    // Track connectivity. Screens show it with the offline banner
    // (OfflineScreenLayout), not with a snackbar
    onlineManager.setEventListener(setOnline => {
      return NetInfo.addEventListener(state => {
        const isConnected =
          state.isConnected && state.isInternetReachable !== false;
        setOnline(!!isConnected);
      });
    });
  }, []);

  useEffect(() => {
    // Tell react-query when the app comes back to the foreground
    focusManager.setEventListener(setFocused => {
      const subscription = AppState.addEventListener('change', status =>
        setFocused(status === 'active'),
      );
      return () => subscription.remove();
    });
  }, []);

  // Saved queries go into the cache before the first screen renders, so a
  // cold start offline shows them. The per-query persister alone restores
  // only inside the query function, which never runs offline
  const [isCacheRestored, setIsCacheRestored] = useState(false);
  useEffect(() => {
    let cancelled = false;
    restorePersistedQueries(queryClient)
      .catch(e => console.warn('Could not restore the saved queries', e))
      .finally(() => {
        if (!cancelled) setIsCacheRestored(true);
      });
    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  // Initialization completed, splash can be hidden
  useEffect(() => {
    if (
      hasResolvedInitialCredentials &&
      isCacheRestored &&
      !splashContext.isAppLoaded
    ) {
      splashContext.setIsAppLoaded(true);
    }
  }, [hasResolvedInitialCredentials, isCacheRestored, splashContext]);

  return (
    <PolitoAppContext.Provider value={config}>
      <AuthApiContext.Provider value={authApiContext}>
        <ApiContext.Provider value={apiContext}>
          {splashContext.isAppLoaded && (
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          )}
        </ApiContext.Provider>
      </AuthApiContext.Provider>
    </PolitoAppContext.Provider>
  );
};
