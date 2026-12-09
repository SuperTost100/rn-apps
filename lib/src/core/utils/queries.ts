import type { ResponseError } from '@polito/auth-api-client';

import { SuccessResponse } from '../types/api';

export const isResponseError = (error: unknown): error is ResponseError => {
  if (!error || typeof error !== 'object') return false;

  const response = (error as { response?: unknown }).response;
  return (
    (error as { name?: unknown }).name === 'ResponseError' &&
    typeof response === 'object' &&
    response !== null &&
    typeof (response as { status?: unknown }).status === 'number' &&
    typeof (response as { json?: unknown }).json === 'function'
  );
};

export class ApiError extends Error {
  constructor(
    public readonly error: string,
    public readonly code: number,
    public readonly responseCode?: number,
    public readonly serverResponse?: unknown,
    public cause?: Error,
  ) {
    super(error);
  }
}

/**
 * The server answered with a 4xx other than 408 (Request Timeout) and 429
 * (Too Many Requests): asking again gives the same answer. Reads the status
 * also from an ApiError, which rethrowApiError makes out of a ResponseError
 */
export const isFinalAnswer = (error: unknown): boolean => {
  const status = isResponseError(error)
    ? error.response.status
    : error instanceof ApiError
      ? error.responseCode
      : undefined;
  return (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  );
};

/**
 * An `enabled` option for a query that many screens read. When such a query
 * has failed and has no data, TanStack fetches it again each time one more
 * screen mounts a reader, and on focus and reconnect. This holds those
 * fetches back for `pauseMs` after the failure. refetch() ignores `enabled`,
 * so Try again and pull to refresh still fetch at once
 */
export const waitAfterFailure =
  (pauseMs: number) =>
  (query: {
    state: { status: string; data: unknown; errorUpdatedAt: number };
  }): boolean =>
    !(
      query.state.status === 'error' &&
      query.state.data === undefined &&
      Date.now() - query.state.errorUpdatedAt < pauseMs
    );

/**
 * Pluck data from API response
 *
 * @param response
 */
export const pluckData = <T>(response: SuccessResponse<T>) => {
  return response.data;
};

const parseApiError = async (error: Error): Promise<ApiError | null> => {
  if (!isResponseError(error)) {
    return null;
  }
  const data = await error.response.json();
  return new ApiError(
    data.message || data.error,
    data.code,
    error.response.status,
    data,
    error,
  );
};

export const rethrowApiError = async (error: Error): Promise<never> => {
  const pluckedError = await parseApiError(error);
  if (pluckedError) {
    throw pluckedError;
  }
  throw error;
};

/**
 * Ignore 404 ResponseErrors
 */
export const ignoreNotFound = (e: Error): null => {
  if (isResponseError(e) && e.response.status === 404) return null;
  throw e;
};
