import axios, {
  type AxiosInstance,
  type AxiosResponse,
  type AxiosRequestConfig,
} from 'axios';
import type { Logger } from 'homebridge';

import { DEFAULT_HEADERS } from './request.js';
import type { BlinkAuthClient } from './auth.js';
import { logSafe, sleep } from './utils.js';

interface CacheEntry {
  data: unknown;
  timestamp: number;
}

// How long a cached response is kept, at least. Entries older than the
// longest maxTTL requested so far can never be served, and keys that embed a
// time (the media list's start_time) are never asked for again, so they are
// pruned.
export const CACHE_MAX_AGE_MS = 3600 * 1000;

// A cached token returns immediately, so anything above this means a refresh
// was actually awaited.
const TOKEN_WAIT_WARN_MS = 1000;
// Well under the 30s axios timeout so a stall is visible before it trips.
const SLOW_REQUEST_WARN_MS = 5000;

// Network failures worth a retry. Besides the reset and timeout cases, the
// DNS (EAI_AGAIN) and route/connect errors fail before the request leaves
// the host, so retrying them is safe for every method.
const TRANSIENT_NETWORK_ERROR =
  /ECONNRESET|ETIMEDOUT|ESOCKETTIMEDOUT|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/;

// Pause after a 429 when Blink sends no Retry-After: short at first so motion
// polling resumes quickly, doubling while 429s keep coming. Retrying within
// seconds is what turns a rate limit into a login lockout or account review.
export const RATE_LIMIT_PAUSE_MS = 60_000;
export const RATE_LIMIT_PAUSE_MAX_MS = 15 * 60_000;

/** Blink rate-limited this account; no request is sent until `until`. */
export class BlinkRateLimitError extends Error {
  constructor(readonly until: number) {
    super(
      `Blink rate limit: pausing requests until ${new Date(until).toLocaleTimeString()}`
    );
    this.name = 'BlinkRateLimitError';
  }
}

/**
 * The pause after a 429: Retry-After (seconds or an HTTP date) when Blink
 * sends one, otherwise a backoff that doubles with each consecutive 429.
 */
export function rateLimitPauseMs(
  retryAfter: unknown,
  strikes = 0,
  now = Date.now()
): number {
  const backoff = Math.min(
    RATE_LIMIT_PAUSE_MS * 2 ** strikes,
    RATE_LIMIT_PAUSE_MAX_MS
  );
  if (typeof retryAfter === 'string' && retryAfter.trim()) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.max(seconds * 1000, backoff);
    }
    const at = Date.parse(retryAfter);
    if (!Number.isNaN(at) && at > now) {
      return Math.max(at - now, backoff);
    }
  }
  return backoff;
}

// Blink's own reason for an answer, e.g. "Mini is offline, code 1929", as
// one short log-safe line; '' when the body carries none.
export function blinkReason(data: unknown): string {
  if (typeof data !== 'object' || data === null) {
    return '';
  }
  const { message, code } = data as { message?: unknown; code?: unknown };
  const parts: string[] = [];
  const text = typeof message === 'string' ? logSafe(message, 200) : '';
  if (text) {
    parts.push(text);
  }
  if (typeof code === 'number' && Number.isFinite(code)) {
    parts.push(`code ${code}`);
  }
  return parts.join(', ');
}

function blinkCode(data: unknown): number | undefined {
  const code = (data as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'number' ? code : undefined;
}

/** An error's message, with Blink's reason when it gave one. */
export function describeError(err: unknown): string {
  if (err instanceof BlinkHttpError && err.reason) {
    return `${err.message}: ${err.reason}`;
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * A response Blink answered with an error status, after any retries. The
 * message stays `METHOD path (status)`, which callers match on; Blink's own
 * text is kept apart in `reason`.
 */
export class BlinkHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason = '',
    readonly code?: number
  ) {
    super(message);
    this.name = 'BlinkHttpError';
  }
}

export class BlinkClient {
  private readonly authClient: BlinkAuthClient;
  private readonly log: Logger;
  private readonly client: AxiosInstance;
  private readonly cache = new Map<string, CacheEntry>();
  private cacheMaxAgeMs = CACHE_MAX_AGE_MS;
  private readonly inflight = new Map<string, Promise<unknown>>();
  private pausedUntil = 0;
  private rateLimitStrikes = 0;

  constructor(authClient: BlinkAuthClient, log: Logger) {
    this.authClient = authClient;
    this.log = log;

    this.client = axios.create({
      headers: { ...DEFAULT_HEADERS },
      timeout: 30000,
    });

    this.client.interceptors.request.use(async config => {
      if (this.authClient.isAuthenticated) {
        // Every request funnels through here, so a slow token refresh stalls
        // all polling at once rather than one endpoint. Timed to tell that
        // apart from a slow response on the request itself.
        const started = Date.now();
        const token = await this.authClient.getAccessToken();
        const waited = Date.now() - started;
        if (waited >= TOKEN_WAIT_WARN_MS) {
          this.log.warn(
            `Token wait blocked request for ${waited}ms: ${config.url}`
          );
        }
        config.headers['Authorization'] = `Bearer ${token}`;
      }
      return config;
    });
  }

  /** When a 429 pause ends, or 0 when requests are allowed. */
  get rateLimitedUntil(): number {
    return this.pausedUntil > Date.now() ? this.pausedUntil : 0;
  }

  get accountID(): number | undefined {
    return this.authClient.session?.accountId;
  }

  get baseURL(): string {
    return (
      this.authClient.session?.regionHost ??
      'https://rest-prod.immedia-semi.com'
    );
  }

  private resolvePath(path: string): string {
    if (path.includes('{accountID}')) {
      const accountId = this.authClient.session?.accountId;
      if (!accountId) {
        throw new Error('No authenticated session: accountID required');
      }
      return path.replace('{accountID}', String(accountId));
    }
    return path;
  }

  /**
   * `expectedStatuses` are error statuses the caller treats as an answer
   * rather than a fault, e.g. probing whether a resource exists. They still
   * reject with a BlinkHttpError, but are not logged as errors.
   */
  async get<T = unknown>(
    path: string,
    maxTTL = 1,
    expectedStatuses: readonly number[] = []
  ): Promise<T> {
    this.cacheMaxAgeMs = Math.max(this.cacheMaxAgeMs, maxTTL * 1000);
    if (maxTTL <= 0) {
      return this._request<T>(
        'GET',
        path,
        undefined,
        maxTTL,
        0,
        expectedStatuses
      );
    }

    // Deduplicate concurrent identical GETs: the result cache only stores
    // completed responses, so N simultaneous callers (e.g. HomeKit snapshot
    // requests for every camera at once) would otherwise all miss and all
    // hit the network. Cacheless (TTL 0) requests like command status polls
    // are never deduplicated.
    const key = `GET:${this.resolvePath(path)}`;
    const pending = this.inflight.get(key);
    if (pending) {
      return pending as Promise<T>;
    }

    const request = this._request<T>(
      'GET',
      path,
      undefined,
      maxTTL,
      0,
      expectedStatuses
    ).finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, request);
    return request;
  }

  async post<T = unknown>(path: string, body?: unknown): Promise<T> {
    return this._request<T>('POST', path, body, 0);
  }

  private async _request<T>(
    method: string,
    path: string,
    body?: unknown,
    maxTTL = 0,
    retryCount = 0,
    expectedStatuses: readonly number[] = []
  ): Promise<T> {
    if (this.rateLimitedUntil) {
      throw new BlinkRateLimitError(this.pausedUntil);
    }
    const resolvedPath = this.resolvePath(path);
    const cacheKey = `${method}:${resolvedPath}`;

    if (method === 'GET' && maxTTL > 0 && this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      if (cached.timestamp + maxTTL * 1000 > Date.now()) {
        return cached.data as T;
      }
    }

    const url = resolvedPath.startsWith('http')
      ? resolvedPath
      : `${this.baseURL}${resolvedPath}`;
    const config: AxiosRequestConfig = {
      method,
      url,
      validateStatus: () => true,
    };

    // Binary response for image URLs (thumbnails and media)
    if (
      method === 'GET' &&
      (/\.(jpg|jpeg|png|bmp)(\?|$)/i.test(url) ||
        /\/media\/thumb\/|\/thumbnail/i.test(url))
    ) {
      config.responseType = 'arraybuffer';
    }

    if (body) {
      config.data = body;
      config.headers = { 'Content-Type': 'application/json' };
    }

    this.log.debug(`${method} ${resolvedPath} @${maxTTL}`);

    let res: AxiosResponse;
    const requestStart = Date.now();
    try {
      res = await this.client.request(config);
      const elapsed = Date.now() - requestStart;
      if (elapsed >= SLOW_REQUEST_WARN_MS) {
        // Spans the auth interceptor too, so a matching token-wait warning
        // means the token stalled, and its absence means the response did.
        this.log.warn(
          `Slow response (${elapsed}ms): ${method} ${resolvedPath}`
        );
      }
    } catch (err) {
      const error = err as Error;
      if (TRANSIENT_NETWORK_ERROR.test(error.message)) {
        if (retryCount < 2) {
          const backoffMs = Math.pow(2, retryCount) * 1000;
          this.log.debug(
            `Retrying ${method} ${resolvedPath} in ${backoffMs}ms: ${error.message}`
          );
          await sleep(backoffMs);
          return this._request<T>(
            method,
            path,
            body,
            maxTTL,
            retryCount + 1,
            expectedStatuses
          );
        }
      }
      throw err;
    }

    this.log.debug(`${res.status} ${res.statusText}`);
    if (res.status < 400) {
      this.rateLimitStrikes = 0;
    }

    // 401 — refresh token and retry once
    if (res.status === 401 && retryCount < 1) {
      try {
        await this.authClient.refreshTokens();
      } catch {
        this.log.error(
          `${method} ${resolvedPath} (${res.status} ${res.statusText})`
        );
        throw new Error(`Unauthorized: ${res.status}`);
      }
      return this._request<T>(
        method,
        path,
        body,
        maxTTL,
        retryCount + 1,
        expectedStatuses
      );
    }

    if (res.status === 401) {
      this.log.error(
        `${method} ${resolvedPath} (${res.status} ${res.statusText})`
      );
      throw new Error(`Unauthorized: ${res.status}`);
    }

    // 5xx — exponential backoff retry
    if (res.status >= 500 && retryCount < 2) {
      const backoffMs = Math.pow(2, retryCount) * 1000;
      this.log.error(
        `RETRY: ${method} ${resolvedPath} (${res.status} ${res.statusText}), retrying in ${backoffMs}ms`
      );
      await sleep(backoffMs);
      return this._request<T>(
        method,
        path,
        body,
        maxTTL,
        retryCount + 1,
        expectedStatuses
      );
    }

    // 429: stop every request for the pause Blink asks for, never retry.
    if (res.status === 429) {
      this.pausedUntil =
        Date.now() +
        rateLimitPauseMs(res.headers?.['retry-after'], this.rateLimitStrikes);
      this.rateLimitStrikes++;
      const err = new BlinkRateLimitError(this.pausedUntil);
      this.log.warn(`${method} ${resolvedPath} (429): ${err.message}`);
      throw err;
    }

    // 409 — busy (command in progress)
    if (res.status === 409) {
      if (!/busy/i.test(res.data?.message ?? '')) {
        throw new BlinkHttpError(
          `${method} ${resolvedPath} (${res.status})`,
          res.status,
          blinkReason(res.data),
          blinkCode(res.data)
        );
      }
    } else if (res.status >= 400) {
      const reason = blinkReason(res.data);
      const line =
        `${method} ${resolvedPath} (${res.status} ${res.statusText})` +
        (reason ? `: ${reason}` : '');
      if (expectedStatuses.includes(res.status)) {
        this.log.debug(line);
      } else {
        this.log.error(line);
      }
      throw new BlinkHttpError(
        `${method} ${resolvedPath} (${res.status})`,
        res.status,
        reason,
        blinkCode(res.data)
      );
    }

    if (method === 'GET' && res.status === 200) {
      const now = Date.now();
      for (const [key, entry] of this.cache) {
        if (now - entry.timestamp > this.cacheMaxAgeMs) {
          this.cache.delete(key);
        }
      }
      this.cache.set(cacheKey, { data: res.data, timestamp: now });
    }

    if (method !== 'GET') {
      this.cache.delete(`GET:${this.resolvePath(path)}`);
    }

    return res.data as T;
  }

  async getUrl<T = unknown>(url: string): Promise<T> {
    return this.get<T>(url);
  }

  async getBinary(path: string): Promise<Buffer> {
    const resolvedPath = this.resolvePath(path);
    const url = resolvedPath.startsWith('http')
      ? resolvedPath
      : `${this.baseURL}${resolvedPath}`;

    const config: AxiosRequestConfig = {
      method: 'GET',
      url,
      responseType: 'arraybuffer',
      validateStatus: () => true,
    };

    this.log.debug(`GET (binary) ${resolvedPath}`);
    let res: AxiosResponse;
    try {
      res = await this.client.request(config);
    } catch (err) {
      const error = err as Error;
      if (/ECONNRESET|ETIMEDOUT|ESOCKETTIMEDOUT/.test(error.message)) {
        await sleep(1000);
        res = await this.client.request(config);
      } else {
        throw err;
      }
    }

    this.log.debug(
      `${res.status} ${res.statusText} (${res.data?.length ?? 0} bytes)`
    );

    if (res.status === 401) {
      try {
        await this.authClient.refreshTokens();
      } catch {
        throw new Error(`Unauthorized: GET ${resolvedPath} (${res.status})`);
      }
      const retry = await this.client.request(config);
      if (retry.status >= 400) {
        throw new Error(`GET ${resolvedPath} (${retry.status})`);
      }
      return Buffer.from(retry.data);
    }

    if (res.status >= 400) {
      throw new Error(`GET ${resolvedPath} (${res.status})`);
    }

    return Buffer.from(res.data);
  }
}
