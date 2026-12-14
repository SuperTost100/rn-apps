import { AppState } from 'react-native';

/** Normal API calls: the time the server has to start answering */
export const API_TIMEOUT_MS = 30000;
/** Requests that send a file (multipart bodies) get much longer */
export const UPLOAD_TIMEOUT_MS = 300000;

/**
 * The server did not start answering in time. React Native's fetch has no
 * timeout of its own, so without this a request in flight when the
 * connection drops never settles and its screen stays on the skeleton.
 */
export class RequestTimeoutError extends Error {
  override name = 'RequestTimeoutError';
  constructor(readonly timeoutMs: number) {
    super(`No answer from the server within ${timeoutMs / 1000} s`);
  }
}

/**
 * True for a timeout, also when the API client wrapped it in its FetchError
 * (which keeps the original error as `cause`)
 */
export const isRequestTimeout = (error: unknown): boolean =>
  error instanceof RequestTimeoutError ||
  (error instanceof Error &&
    (error as { cause?: unknown }).cause instanceof RequestTimeoutError);

type Fetch = (input: RequestInfo, init?: RequestInit) => Promise<Response>;

/**
 * Counts moves into and out of the background. iOS stops JavaScript there,
 * so a request's timer fires late, on return, although the server was never
 * given the time. Android may keep timers running in background for a while
 */
let backgroundChanges = 0;
const LATE_TIMER_MS = 5000;
let watchingAppState = false;
const watchAppState = () => {
  if (watchingAppState) return;
  watchingAppState = true;
  let previous = AppState.currentState;
  AppState.addEventListener('change', next => {
    if (previous === 'background' || next === 'background') backgroundChanges++;
    previous = next;
  });
};

/** Resolves once the app is in the foreground, rejects if the caller aborts */
const untilForeground = (signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (AppState.currentState === 'active') return resolve();
    const onAbort = () => {
      stop();
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    };
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') return;
      stop();
      resolve();
    });
    const stop = () => {
      subscription.remove();
      signal?.removeEventListener('abort', onAbort);
    };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort);
  });

/**
 * Wraps fetch with an AbortController that fires when the server has not
 * answered in time. The limit runs until the response headers arrive:
 * shortcut: a body that stops halfway is not timed, add a body timeout if
 * that shows up in practice. Native file downloads do not go through here.
 *
 * A GET or HEAD whose limit ran out while the app was in the background is
 * sent again, with a fresh limit, once the app is back in the foreground:
 * the caller sees only the new answer. Other methods are not repeated, since
 * the first request may already have reached the server, so they fail with
 * a timeout as usual.
 */
export const createFetchWithTimeout =
  (
    fetchImpl: Fetch = (input, init) => fetch(input, init),
    timeoutMs = API_TIMEOUT_MS,
    uploadTimeoutMs = UPLOAD_TIMEOUT_MS,
  ): Fetch =>
  (input, init = {}) => {
    watchAppState();
    const limit =
      typeof FormData !== 'undefined' && init.body instanceof FormData
        ? uploadTimeoutMs
        : timeoutMs;
    const method = (init.method ?? 'GET').toUpperCase();
    const repeatable = method === 'GET' || method === 'HEAD';
    // A caller's own signal still cancels the request
    const outer = init.signal;

    const attempt = (): Promise<Response> => {
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (outer?.aborted) abort();
      else outer?.addEventListener('abort', abort);

      const changesAtStart = backgroundChanges;
      const startedAt = Date.now();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, limit);

      return fetchImpl(input, { ...init, signal: controller.signal })
        .finally(() => {
          clearTimeout(timer);
          outer?.removeEventListener('abort', abort);
        })
        .catch(async error => {
          if (!timedOut) throw error;
          const wasInBackground =
            backgroundChanges !== changesAtStart ||
            AppState.currentState === 'background' ||
            // A timer that fired long after its limit was held up by a
            // suspended app, even if no state change was delivered yet
            Date.now() - startedAt > limit + LATE_TIMER_MS;
          if (!repeatable || !wasInBackground)
            throw new RequestTimeoutError(limit);
          await untilForeground(outer);
          return attempt();
        });
    };
    return attempt();
  };

/** The fetch every API client uses */
export const fetchWithTimeout = createFetchWithTimeout();
