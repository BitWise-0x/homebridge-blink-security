import fs from 'fs';
import path from 'path';
import type { Logger } from 'homebridge';
import pushReceiverModule from '@eneris/push-receiver';
import type * as Types from '@eneris/push-receiver/dist/types.js';

import {
  PushAppVersionError,
  PushAuth,
  PushSignInRequiredError,
  callbackCode,
  defaultPushHttp,
  exchangeSignIn,
  newSignInPending,
  signInUrl,
  type PushHttp,
  type PushSessionData,
  type PushSignInPending,
} from './pushAuth.js';
import {
  BLINK_FIREBASE_CONFIG,
  PUSH_APP_VERSION,
  PUSH_OS_VERSION,
} from './request.js';
import { ExponentialBackoff } from './utils.js';
import { PLATFORM_NAME } from '../settings.js';

/**
 * Blink push notifications, the channel the Blink app itself is told about
 * events on. Unlike the cloud media list, a push arrives for a doorbell press
 * whether or not the account has a subscription (no clip is needed), and it
 * arrives as soon as the button is pressed instead of after a clip uploads.
 *
 * The receiver registers a Firebase Cloud Messaging web-push token with the
 * Blink app's public Firebase project, then tells Blink to deliver the
 * notifications of a dedicated Android-app session (see pushAuth.ts) to that
 * token. The protocol is unofficial and was
 * worked out by ha-blink-live-events and ha-blink-instant-events.
 */

export const PUSH_CLIENT_NAME = 'Homebridge Blink Security';

// Persistent ids are how the push server knows which messages were already
// delivered; only the recent ones matter.
const MAX_PERSISTENT_IDS = 100;
const RETRY_MIN_MS = 60_000;
const RETRY_MAX_MS = 30 * 60_000;
// Polled rather than fs.watch: inotify does not reach a config.json on a
// network or bind-mounted volume. Only runs while a sign-in is pending.
const CONFIG_POLL_MS = 2000;
// The sign-in link scrolls out of a busy log; repeat it while still needed.
const SIGN_IN_REMINDER_MS = 5 * 60_000;

const DOORBELL_EVENT_TYPES = ['button_press'];
// Classified as ha-blink-live-events does: pir and cv_motion are motion in
// any category, cloud_motion and cam2sm_motion only in the motion category.
const MOTION_EVENT_TYPES = [
  'pir',
  'cv_motion',
  'cloud_motion',
  'cam2sm_motion',
];
const ANY_CATEGORY_MOTION_TYPES = ['pir', 'cv_motion'];

export interface BlinkPushEvent {
  category?: string;
  eventType?: string;
  cameraId?: number;
  networkId?: number;
  cameraName?: string;
  createdAt?: string;
  uniqueId?: string;
  returnReceipt: boolean;
  /** Every field found, for logging unrecognized payloads. */
  raw: Record<string, unknown>;
}

interface PersistedPushState {
  credentials?: Types.Credentials;
  persistentIds?: string[];
  session?: PushSessionData;
  pending?: PushSignInPending;
}

export interface PushListenerOptions {
  /** The address Blink redirected to after the hosted sign-in. */
  signInCallback?: string;
  /**
   * Homebridge's config.json. While a sign-in is pending it is watched for
   * the callback address, so the code is used as soon as the setting is
   * saved: Blink's codes expire within minutes, well inside a restart.
   */
  configPath?: string;
  configPollMs?: number;
  receiverFactory?: ReceiverFactory;
  http?: PushHttp;
}

interface ReceiverLike {
  onCredentialsChanged(
    listener: (data: Types.EventChangeCredentials) => void
  ): unknown;
  onNotification(listener: (data: Types.MessageEnvelope) => void): unknown;
  connect(): Promise<void>;
  destroy(): void;
  readonly whenReady?: Promise<void>;
  readonly fcmToken: string;
  persistentIds: string[];
}

export type ReceiverFactory = (config: Types.ClientConfig) => ReceiverLike;

const defaultReceiverFactory: ReceiverFactory = config => {
  const mod = pushReceiverModule as unknown as {
    PushReceiver?: new (c: Types.ClientConfig) => ReceiverLike;
    default?: { PushReceiver?: new (c: Types.ClientConfig) => ReceiverLike };
  };
  const Ctor = mod.PushReceiver ?? mod.default?.PushReceiver;
  if (!Ctor) {
    throw new Error('@eneris/push-receiver did not export PushReceiver');
  }
  return new Ctor(config);
};

/**
 * Every destroy() before the receiver is connected rejects whenReady, the
 * receiver's own reconnects included, and nothing awaits that promise.
 */
function guardDestroy(receiver: ReceiverLike): void {
  const destroy = receiver.destroy.bind(receiver);
  receiver.destroy = () => {
    receiver.whenReady?.catch(() => undefined);
    destroy();
  };
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return undefined;
}

function toText(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return undefined;
}

/**
 * Flatten a push into one object. Blink's JSON can sit at the top of the
 * data, or be nested (often as a JSON string) under data, payload, message or
 * notification, depending on the delivery path.
 */
export function flattenPushData(
  input: unknown,
  depth = 0
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (depth > 4 || input === null || input === undefined) {
    return out;
  }
  let value: unknown = input;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return out;
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return out;
  }
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    if (['data', 'payload', 'message', 'notification'].includes(key)) {
      const nested = flattenPushData(field, depth + 1);
      if (Object.keys(nested).length > 0) {
        Object.assign(out, nested);
        continue;
      }
    }
    if (!(key in out)) {
      out[key] = field;
    }
  }
  return out;
}

export function parseBlinkPush(
  envelope: Types.MessageEnvelope
): BlinkPushEvent {
  const raw = flattenPushData(envelope?.message ?? {});
  const receipt = raw.return_receipt;
  return {
    category: toText(raw.category),
    eventType: toText(raw.event_type ?? raw.type),
    cameraId: toNumber(raw.camera_id ?? raw.device_id ?? raw.camera),
    networkId: toNumber(raw.network_id ?? raw.network),
    cameraName: toText(raw.camera_name ?? raw.device_name),
    createdAt: toText(raw.created_at),
    uniqueId: toText(raw.unique_id ?? raw.transaction_id),
    returnReceipt:
      receipt === true ||
      receipt === 'true' ||
      receipt === 1 ||
      receipt === '1',
    raw,
  };
}

export function isDoorbellPress(event: BlinkPushEvent): boolean {
  return (
    event.eventType !== undefined &&
    DOORBELL_EVENT_TYPES.includes(event.eventType)
  );
}

export function isMotionPush(event: BlinkPushEvent): boolean {
  const type = event.eventType?.trim().toLowerCase();
  if (!type || !MOTION_EVENT_TYPES.includes(type)) {
    return false;
  }
  return (
    ANY_CATEGORY_MOTION_TYPES.includes(type) ||
    event.category?.trim().toLowerCase() === 'motion'
  );
}

function pushStateFile(storagePath: string): string {
  return path.join(storagePath, 'blink', 'push.json');
}

/**
 * Sign out a push session left from when push notifications were on, so it
 * does not linger on the Blink account as a signed-in client. The session is
 * forgotten either way: a sign-out Blink refuses would be refused again.
 */
export async function signOutPushSession(
  log: Logger,
  storagePath: string,
  http: PushHttp = defaultPushHttp
): Promise<void> {
  const file = pushStateFile(storagePath);
  if (!fs.existsSync(file)) {
    return;
  }
  let session: PushSessionData | undefined;
  try {
    session = (JSON.parse(fs.readFileSync(file, 'utf8')) as PersistedPushState)
      .session;
  } catch (err) {
    log.warn(`Blink push: unreadable ${file}, removing it: ${err}`);
  }
  if (session) {
    const auth = new PushAuth(session, http, () => undefined);
    try {
      await auth.repairClientId();
      await auth.request(
        'POST',
        `/api/v4/account/${session.accountId}/client/${encodeURIComponent(
          auth.data.clientId
        )}/logout`
      );
      log.info('Blink push: signed out');
    } catch (err) {
      if (!(err instanceof PushSignInRequiredError)) {
        log.warn(
          `Blink push: sign-out failed (${
            err instanceof Error ? err.message : String(err)
          }). Remove the "${PUSH_CLIENT_NAME}" client from the Blink account ` +
            'if it is still listed.'
        );
      }
    }
  }
  fs.rmSync(file, { force: true });
}

export class BlinkPushListener {
  private receiver?: ReceiverLike;
  private state: PersistedPushState = {};
  private readonly stateFile: string;
  private readonly backoff = new ExponentialBackoff(RETRY_MIN_MS, RETRY_MAX_MS);
  private retryTimer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private live = false;
  private configTimer?: ReturnType<typeof setInterval>;
  private signInLoggedAt = 0;
  private exchanging = false;
  private associatedToken?: string;
  private auth?: PushAuth;
  private readonly receiverFactory: ReceiverFactory;
  private readonly http: PushHttp;

  constructor(
    private readonly log: Logger,
    storagePath: string,
    private readonly onEvent: (event: BlinkPushEvent) => void,
    private readonly options: PushListenerOptions = {}
  ) {
    this.stateFile = pushStateFile(storagePath);
    this.receiverFactory = options.receiverFactory ?? defaultReceiverFactory;
    this.http = options.http ?? defaultPushHttp;
  }

  /** True once a push session exists (signed in). */
  get signedIn(): boolean {
    return this.state.session !== undefined;
  }

  /** True while pushes are being received. */
  get connected(): boolean {
    return this.live;
  }

  async start(): Promise<void> {
    this.stopped = false;
    this.loadState();
    if (!(await this.ensureSession())) {
      return;
    }
    await this.run();
  }

  /** Connect the signed-in session, retrying on anything but a lost session. */
  private async run(): Promise<void> {
    try {
      await this.connect();
      this.backoff.reset();
    } catch (err) {
      if (this.stopped) {
        return;
      }
      if (err instanceof PushSignInRequiredError) {
        this.requireSignIn(err.message);
        return;
      }
      if (err instanceof PushAppVersionError) {
        this.giveUp(err);
        return;
      }
      this.log.warn(
        `Blink push notifications unavailable, retrying in ${Math.round(
          this.backoff.delayMs / 1000
        )}s: ${err instanceof Error ? err.message : String(err)}`
      );
      this.scheduleRetry();
    }
  }

  stop(): void {
    this.stopped = true;
    this.unwatchConfig();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    try {
      this.receiver?.destroy();
    } catch {
      /* best effort on the way out */
    }
    this.receiver = undefined;
    this.live = false;
  }

  /**
   * Make sure there is a push session, finishing a hosted sign-in when the
   * user has supplied its callback address. Returns false, after telling
   * the user what to do, when a sign-in is still needed.
   */
  private async ensureSession(): Promise<boolean> {
    if (!this.state.session) {
      const pending = this.state.pending;
      const callback = this.options.signInCallback?.trim();
      if (pending && callback) {
        const code = callbackCode(callback, pending);
        if (!code) {
          this.log.warn(
            'Blink push: the sign-in address in "push-sign-in-callback" does not ' +
              'answer the current sign-in link (it may be from an older attempt).'
          );
        } else {
          await this.finishSignIn(code, pending);
        }
      }
    }
    if (!this.state.session) {
      this.requireSignIn();
      return false;
    }
    this.openSession();
    return true;
  }

  /** Trade the code for a session. On failure the link is retired: codes are single use. */
  private async finishSignIn(
    code: string,
    pending: PushSignInPending
  ): Promise<boolean> {
    try {
      this.state.session = await exchangeSignIn(this.http, code, pending);
    } catch (err) {
      this.log.warn(
        `Blink push: sign-in could not be completed: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      this.state.pending = undefined;
      return false;
    }
    this.state.pending = undefined;
    this.saveState();
    this.log.info('Blink push: signed in');
    return true;
  }

  private openSession(): void {
    if (!this.state.session) {
      return;
    }
    this.auth = new PushAuth(this.state.session, this.http, session => {
      this.state.session = session;
      this.saveState();
    });
  }

  /** Drop any session and tell the user how to sign in. */
  private requireSignIn(reason?: string): void {
    this.receiver?.destroy();
    this.receiver = undefined;
    this.live = false;
    this.auth = undefined;
    this.state.session = undefined;
    // A new session is a new Blink client: it must be told the token again.
    this.associatedToken = undefined;
    if (!this.state.pending) {
      this.state.pending = newSignInPending();
    }
    this.saveState();
    this.logSignIn(reason);
    this.watchConfig();
  }

  private watchConfig(): void {
    if (!this.options.configPath || this.configTimer || this.stopped) {
      return;
    }
    const poll = () => {
      if (Date.now() - this.signInLoggedAt >= SIGN_IN_REMINDER_MS) {
        this.logSignIn();
      }
      void this.signInFromConfig().catch(err => this.onBackgroundError(err));
    };
    this.configTimer = setInterval(
      poll,
      this.options.configPollMs ?? CONFIG_POLL_MS
    );
    this.configTimer.unref?.();
  }

  private unwatchConfig(): void {
    if (this.configTimer) {
      clearInterval(this.configTimer);
      this.configTimer = undefined;
    }
  }

  /** The callback address saved in config.json for this platform, if any. */
  private callbackFromConfig(): string | undefined {
    if (!this.options.configPath) {
      return undefined;
    }
    try {
      const parsed = JSON.parse(
        fs.readFileSync(this.options.configPath, 'utf8')
      ) as { platforms?: Array<Record<string, unknown>> };
      for (const platform of parsed.platforms ?? []) {
        const value = platform['push-sign-in-callback'];
        if (
          platform.platform === PLATFORM_NAME &&
          typeof value === 'string' &&
          value.trim()
        ) {
          return value.trim();
        }
      }
    } catch {
      // half-written or unreadable: the next change is read again
    }
    return undefined;
  }

  /** Finish the pending sign-in from a callback address saved while running. */
  private async signInFromConfig(): Promise<void> {
    const pending = this.state.pending;
    if (!pending || this.state.session || this.stopped || this.exchanging) {
      return;
    }
    const callback = this.callbackFromConfig();
    const code = callback && callbackCode(callback, pending);
    if (!code) {
      return;
    }
    this.exchanging = true;
    try {
      if (!(await this.finishSignIn(code, pending))) {
        this.requireSignIn();
        return;
      }
    } finally {
      this.exchanging = false;
    }
    this.unwatchConfig();
    this.openSession();
    await this.run();
  }

  private logSignIn(reason?: string): void {
    if (!this.state.pending || this.state.session) {
      return;
    }
    this.signInLoggedAt = Date.now();
    // One step per line and the link alone on its own, so the prompt can be
    // followed and the link copied in a busy log.
    const reasonText = reason ? ` (${reason})` : '';
    for (const line of [
      `Blink push: sign-in needed${reasonText}. One time only:`,
      '  1. Open this link on a computer without the Blink app installed:',
      `     ${signInUrl(this.state.pending)}`,
      '  2. Sign in and enter the code Blink sends you.',
      '  3. On the "Unsupported Browser" page, copy the address from the address bar.',
      '  4. Paste it into "Push sign-in callback" in the plugin settings and save. No restart needed.',
    ]) {
      this.log.warn(line);
    }
  }

  private scheduleRetry(): void {
    if (this.stopped) {
      return;
    }
    this.receiver?.destroy();
    this.receiver = undefined;
    this.live = false;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.start();
    }, this.backoff.delayMs);
    this.backoff.increment();
  }

  private async connect(): Promise<void> {
    const receiver = this.receiverFactory({
      firebase: BLINK_FIREBASE_CONFIG,
      credentials: this.state.credentials,
      persistentIds: this.state.persistentIds ?? [],
    });
    guardDestroy(receiver);
    this.receiver = receiver;

    receiver.onCredentialsChanged(({ newCredentials }) => {
      this.state.credentials = newCredentials;
      this.saveState();
      this.log.debug('Blink push: new push credentials registered');
      // Rotated token: Blink must be told about it again.
      if (newCredentials?.fcm?.token !== this.associatedToken) {
        void this.associate().catch(err => this.onBackgroundError(err));
      }
    });

    receiver.onNotification(envelope => this.handle(envelope));

    await receiver.connect();
    // Dropped while it connected: destroy() could not close a socket that was
    // not open yet, and registering the token now would point Blink at a
    // listener that is gone.
    if (this.stopped || this.receiver !== receiver) {
      receiver.destroy();
      return;
    }
    await this.associate();
    this.live = true;
    this.log.info('Blink push notifications connected');
  }

  /** Stop push for this run; polling keeps presses and motion working. */
  private giveUp(err: Error): void {
    this.stop();
    this.log.warn(
      `Blink push notifications turned off until the next restart: ${err.message}. ` +
        'Doorbell presses and motion fall back to polling; presses then need a Blink subscription. A plugin update is needed.'
    );
  }

  private onBackgroundError(err: unknown): void {
    if (err instanceof PushSignInRequiredError) {
      this.requireSignIn(err.message);
    } else if (err instanceof PushAppVersionError) {
      this.giveUp(err);
    } else {
      this.log.warn(`Blink push: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** Tell Blink to send the push session's notifications to our token. */
  private async associate(): Promise<void> {
    const token = this.receiver?.fcmToken || this.state.credentials?.fcm?.token;
    if (!token) {
      throw new Error('no push token was issued');
    }
    // A fresh registration already told Blink about this token.
    if (token === this.associatedToken) {
      return;
    }
    const auth = this.auth;
    if (!auth) {
      throw new PushSignInRequiredError('not signed in');
    }
    if (await auth.repairClientId()) {
      this.log.info('Blink push: corrected the push client id');
    }
    const clientId = auth.data.clientId;
    await auth.request(
      'POST',
      `/clients/${encodeURIComponent(clientId)}/update`,
      {
        app_version: PUSH_APP_VERSION,
        os_version: PUSH_OS_VERSION,
        client_name: PUSH_CLIENT_NAME,
        notification_key: token,
      }
    );
    this.associatedToken = token;
    this.log.debug(
      `Blink push: token registered with Blink client ${clientId}`
    );
  }

  private handle(envelope: Types.MessageEnvelope): void {
    if (envelope?.persistentId) {
      const ids = this.state.persistentIds ?? [];
      ids.push(envelope.persistentId);
      this.state.persistentIds = ids.slice(-MAX_PERSISTENT_IDS);
      this.saveState();
    }

    let event: BlinkPushEvent;
    try {
      event = parseBlinkPush(envelope);
    } catch (err) {
      this.log.debug(`Blink push: unreadable message: ${err}`);
      return;
    }
    this.log.debug(
      `Blink push: category=${event.category} event_type=${event.eventType} ` +
        `camera_id=${event.cameraId} camera_name=${event.cameraName} ` +
        `fields=${Object.keys(event.raw).sort().join(',')}`
    );

    if (event.returnReceipt && event.uniqueId && this.auth) {
      void this.auth
        .request('POST', '/api/v2/notification', {
          transaction_id: event.uniqueId,
          status: 'RECEIVED',
        })
        .catch(err => this.log.debug(`Blink push: receipt failed: ${err}`));
    }

    try {
      this.onEvent(event);
    } catch (err) {
      this.log.warn(`Blink push: event handler failed: ${err}`);
    }
  }

  private loadState(): void {
    try {
      const text = fs.readFileSync(this.stateFile, 'utf8');
      const parsed = JSON.parse(text) as PersistedPushState;
      if (parsed && typeof parsed === 'object') {
        this.state = parsed;
      }
    } catch {
      this.state = {};
    }
  }

  private saveState(): void {
    try {
      fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
      const tmp = `${this.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
      fs.renameSync(tmp, this.stateFile);
    } catch (err) {
      this.log.warn(`Blink push: could not save state: ${err}`);
    }
  }
}
