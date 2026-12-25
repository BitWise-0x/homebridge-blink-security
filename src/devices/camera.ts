import { BlinkDevice, type HomescreenCamera } from './base.js';
import type { BlinkNetwork } from './network.js';
import { type Blink, ARMED_DELAY, MOTION_TRIGGER_DECAY } from './index.js';
import { fahrenheitToCelsius, streamHost } from '../lib/utils.js';
import type { LiveViewResponse } from '../lib/api.js';
import type { SignallingEndpoint } from '../lib/webrtc.js';
import { BlinkHttpError, blinkReason } from '../lib/client.js';

// Owl-family device codenames we have seen in the field (owl=Mini,
// hawk=Mini 2, superior=Wired Floodlight, chickadee=Mini 2K+,
// dunlin=Mini Pan-Tilt 2K+). This list is DIAGNOSTIC ONLY and must never
// influence routing: Amazon assigns a new bird codename per hardware
// revision, so matching on it breaks for every new model (issues #40, #51).
// The authoritative signal is membership in the homescreen `owls` array —
// see `isOwlDevice`.
export const KNOWN_OWL_CODENAMES = [
  'owl',
  'hawk',
  'superior',
  'chickadee',
  'dunlin',
];

// Blink refuses the live view request of a camera that streams over WebRTC
// with this code ("Mini is offline"), whether or not the camera is online. The
// homescreen has the real status.
const LIVE_VIEW_OFFLINE_CODE = 1929;

export type CameraMotionCallback = (camera: BlinkCamera) => void;

function isJpeg(data: Buffer): boolean {
  return data.length > 3 && data[0] === 0xff && data[1] === 0xd8;
}

export class BlinkCamera extends BlinkDevice {
  readonly id: number;
  blink: Blink;
  // True when this device was found in the homescreen `owls` array. This is
  // the reliable discriminator for routing through the owl endpoint family,
  // regardless of what codename it reports.
  readonly isOwlDevice: boolean;
  private cacheThumbnail = new Map<string, Buffer>();
  // Last logged motion decision, so the poll loop only logs transitions.
  private motionTrace = '';
  // When the newest motion push arrived; see notifyMotion.
  private lastPushMotion = 0;
  private _onMotion?: CameraMotionCallback;
  // When a thumbnail refresh was last requested. Kept outside `data`, which
  // each poll replaces, so a capture that fails (and leaves the URL's `ts`
  // unchanged) is not re-sent on every HomeKit snapshot request; see
  // THUMBNAIL_RETRY.
  lastThumbnailRequest = 0;
  // The newest image actually served, kept apart from the per-URL cache so
  // clearing that cache (after a live view) never leaves nothing to show.
  private lastGoodThumbnail?: Buffer;
  /** IMMI auth token from the latest liveview answer. */
  liveViewToken?: string;
  /** Seconds Blink keeps the latest liveview session open. */
  liveViewDuration?: number;

  constructor(data: HomescreenCamera, blink: Blink, isOwlDevice = false) {
    super(data);
    this.id = data.id;
    this.blink = blink;
    this.isOwlDevice = isOwlDevice;
  }

  override get data(): HomescreenCamera {
    return (this._context.data ?? this._data) as HomescreenCamera;
  }

  override set data(newInfo: HomescreenCamera) {
    this._data = newInfo;
    if (this._context) {
      this._context.data = this._data;
    }
  }

  get cameraID(): number {
    return this.data.id;
  }

  override get canonicalID(): string {
    return `Blink:Network:${this.networkID}:Camera:${this.cameraID}`;
  }

  get status(): string | undefined {
    return this.data.status && this.data.status !== 'done'
      ? this.data.status
      : this.network?.status;
  }

  get online(): boolean {
    return (
      ['online', 'done'].includes(this.data.status) &&
      (this.isCameraMini || (this.network?.online ?? false))
    );
  }

  get armed(): boolean {
    return this.network?.armed ?? false;
  }

  get enabled(): boolean {
    return Boolean(this.data.enabled);
  }

  get thumbnail(): string {
    return this.data.thumbnail;
  }

  get network(): BlinkNetwork | undefined {
    return this.blink.networks.get(this.networkID);
  }

  get privacyMode(): boolean {
    return Boolean(this._context._privacy);
  }

  set privacyMode(val: boolean) {
    this._context._privacy = val;
  }

  get thumbnailCreatedAt(): number {
    const data = this.data as HomescreenCamera & {
      thumbnail_created_at?: number;
    };
    if (data.thumbnail_created_at) {
      return data.thumbnail_created_at;
    }

    const dateRegex =
      /(\d{4})_(\d\d)_(\d\d)__(\d\d)_(\d\d)(?:am|pm)?$|[?&]ts=(\d+)(?:&|$)/i;
    const match = dateRegex.exec(this.thumbnail);
    if (!match) {
      this.thumbnailCreatedAt = Date.now();
      return data.thumbnail_created_at!;
    }

    const [, year, month, day, hour, minute, epoch] = match;
    if (epoch) {
      this.thumbnailCreatedAt = Date.parse(
        new Date(Number(epoch.padEnd(13, '0'))).toISOString()
      );
    } else {
      this.thumbnailCreatedAt =
        Date.parse(`${year}-${month}-${day} ${hour}:${minute} +000`) ||
        Date.now();
    }
    return data.thumbnail_created_at!;
  }

  set thumbnailCreatedAt(val: number) {
    (
      this.data as HomescreenCamera & { thumbnail_created_at?: number }
    ).thumbnail_created_at = val;
  }

  get isBatteryPower(): boolean {
    return this.data.battery !== undefined;
  }

  get lowBattery(): boolean | null {
    return this.isBatteryPower ? this.data.battery === 'low' : null;
  }

  get batteryLevel(): number | null {
    if (!this.isBatteryPower) {
      return null;
    }
    const voltage = this.data.signals?.battery;
    if (voltage === undefined || voltage === null) {
      return null;
    }
    // Blink battery voltage range: ~2.4V (empty) to ~3.0V (full)
    const minVoltage = 2.4;
    const maxVoltage = 3.0;
    const level = ((voltage - minVoltage) / (maxVoltage - minVoltage)) * 100;
    return Math.max(0, Math.min(100, Math.round(level)));
  }

  get isCameraMini(): boolean {
    return this.isOwlDevice;
  }

  get temperature(): number | null {
    return fahrenheitToCelsius(this.data.signals?.temp ?? 0) || null;
  }

  set onMotion(cb: CameraMotionCallback | undefined) {
    this._onMotion = cb;
  }

  /**
   * Motion reported by a Blink push notification, which arrives as motion
   * starts instead of after the clip uploads. The push counts as a motion
   * event in getMotionDetected, under the same arming rules as a clip.
   * `eventTime` is Blink's time for the motion, so the arming and disarm
   * bounds apply to when it happened, not when the push arrived; one held
   * back while the listener was offline can be too old to count. A stamp
   * ahead of the host clock is taken as now, so it cannot hold motion on,
   * and an older push arriving late never replaces a newer one.
   */
  notifyMotion(eventTime = Date.now()): boolean {
    if (Date.now() - eventTime >= MOTION_TRIGGER_DECAY * 1000) {
      return false;
    }
    this.lastPushMotion = Math.max(
      this.lastPushMotion,
      Math.min(Date.now(), eventTime)
    );
    this._onMotion?.(this);
    return true;
  }

  async getMotionDetected(): Promise<boolean> {
    // A clip recorded while armed can surface after a disarm: recording
    // plus upload takes longer than a quick arm/trigger/disarm cycle, and
    // the Blink app still notifies for it. Disarming therefore only stops
    // NEW events; an event stamped before the disarm instant stays
    // eligible below. Without a recorded disarm instant the old behavior
    // holds and disarmed means suppressed.
    const disarmedAt = this.network?.disarmedAt || 0;
    if (!this.armed && !disarmedAt) {
      this.traceMotion('suppressed: not armed');
      return false;
    }

    // No staleness gate on the homescreen's updated_at here. That field
    // tracks device check-ins, not recordings, and for battery cameras it
    // routinely lags minutes behind a clip; gating on it silently dropped
    // genuinely fresh motion, so the Blink app notified instantly while
    // HomeKit stayed quiet. Freshness is already bounded below by the
    // event's own timestamp against MOTION_TRIGGER_DECAY, which is the
    // correct measure.
    const lastMotion = await this.blink.getCameraLastMotion(
      this.networkID,
      this.cameraID
    );
    if (!lastMotion && !this.lastPushMotion) {
      this.traceMotion('no motion media for this camera');
      return false;
    }

    // A push marks the moment motion started, so it counts as a recording
    // time. Local-storage clips use their discovery time for freshness:
    // created_at is the recording start and may already be outside the
    // decay window by the time the manifest surfaces the clip.
    const recordedAt = Math.max(
      Date.parse(lastMotion?.created_at ?? '') || 0,
      this.lastPushMotion
    );
    const eventAt = Math.max(
      recordedAt,
      this.blink.getLocalMediaTimestamp(this.cameraID)
    );
    const triggerEnd = eventAt + MOTION_TRIGGER_DECAY * 1000;

    // Events that predate arming are history and must not fire. The
    // comparison is against the EVENT time, not the current time — gating on
    // Date.now() is always satisfied once armed and suppresses nothing.
    // ARMED_DELAY grants a grace window backwards from the arm instant so a
    // clip recorded moments before the arm command completed still counts.
    // This is deliberately the opposite direction from securitySystem's
    // alarm gate, which waits ARMED_DELAY *after* arming to swallow the
    // spurious event Blink emits on arm: suppressing an alarm is cheap,
    // suppressing a motion notification loses it entirely.
    const armedAt = this.network?.armedAt || 0;
    const triggerStart = armedAt > 0 ? armedAt - ARMED_DELAY * 1000 : 0;

    // While disarmed, only events RECORDED before the disarm count. The
    // recording time is the right bound, not eventAt: a local-storage clip
    // is discovered after the disarm by definition in this path, and its
    // discovery time would fail the comparison for exactly the clips this
    // gate exists to keep. This also keeps manual clip recordings and saved
    // live views taken while disarmed from firing as motion.
    const beforeDisarm =
      this.armed || (recordedAt > 0 && recordedAt <= disarmedAt);
    const fired =
      beforeDisarm && eventAt >= triggerStart && Date.now() <= triggerEnd;
    const verdict = fired
      ? 'FIRED'
      : !beforeDisarm
        ? 'suppressed: after disarm'
        : eventAt < triggerStart
          ? 'suppressed: predates arming'
          : 'suppressed: decayed';
    this.traceMotion(
      `${verdict} clip=${lastMotion?.created_at} push=${this.lastPushMotion}`,
      ` (eventAt=${eventAt}, armedAt=${armedAt})`
    );
    return fired;
  }

  // Log the motion decision only on transitions: the poll loop re-evaluates
  // every few seconds and identical lines would drown the debug log.
  private traceMotion(key: string, detail = ''): void {
    if (key === this.motionTrace) {
      return;
    }
    this.motionTrace = key;
    this.blink.log.debug(`${this.name} motion: ${key}${detail}`);
  }

  getEnabled(): boolean {
    return this.enabled;
  }

  async setEnabled(target = true): Promise<void> {
    if (this.enabled !== Boolean(target)) {
      await this.blink.setCameraMotionSensorState(
        this.networkID,
        this.cameraID,
        target
      );
    }
  }

  get nightVision(): boolean {
    return this._context._nightVision ?? true;
  }

  set nightVision(val: boolean) {
    this._context._nightVision = val;
  }

  async setNightVision(enabled: boolean): Promise<void> {
    if (this.isCameraMini) {
      return;
    }
    await this.blink.updateCameraSettings(this.networkID, this.cameraID, {
      illuminator_enable: enabled ? 1 : 0,
    });
    this.nightVision = enabled;
  }

  async recordClip(): Promise<void> {
    await this.blink.recordCameraClip(this.networkID, this.cameraID);
  }

  async refreshThumbnail(force = false): Promise<void> {
    await this.blink.refreshCameraThumbnail(
      this.networkID,
      this.cameraID,
      force
    );
  }

  async getThumbnail(includeMotion = false): Promise<Buffer | undefined> {
    if (this.privacyMode) {
      this.blink.log.debug(`${this.name} - Thumbnail skipped: privacy mode`);
      return undefined;
    }

    let thumbnailUrl = this.thumbnail;
    if (!thumbnailUrl) {
      this.blink.log.debug(`${this.name} - Thumbnail skipped: no URL`);
      return this.lastGoodThumbnail;
    }

    if (includeMotion) {
      const url = await this.blink.getCameraLastThumbnail(
        this.networkID,
        this.cameraID
      );
      if (url) {
        thumbnailUrl = url;
      }
    }

    if (this.cacheThumbnail.has(thumbnailUrl)) {
      const cached = this.cacheThumbnail.get(thumbnailUrl)!;
      this.blink.log.debug(
        `${this.name} - Thumbnail cache hit: ${cached.length} bytes`
      );
      return cached;
    }

    this.blink.log.debug(`${this.name} - Thumbnail fetch: ${thumbnailUrl}`);
    let data: Buffer;
    try {
      data = await this.blink.api.getBinary(thumbnailUrl);
    } catch {
      // Thumbnail URL is stale (404) — clear it so the next poll can provide a fresh one
      if (this.data.thumbnail === thumbnailUrl) {
        (this.data as HomescreenCamera).thumbnail = '';
      }
      return this.lastGoodThumbnail;
    }
    // Only cache real images. Anything else (empty, or a body that is not a
    // JPEG) is retried on the next request, and HomeKit keeps the last good
    // image meanwhile: an empty buffer is an error to HomeKit, and a body it
    // cannot decode shows as a black tile.
    if (!isJpeg(data)) {
      this.blink.log.debug(
        `${this.name} - Thumbnail is not a JPEG (${data.length} bytes), not caching`
      );
      return this.lastGoodThumbnail;
    }
    this.cacheThumbnail.clear();
    this.cacheThumbnail.set(thumbnailUrl, data);
    this.lastGoodThumbnail = data;
    return data;
  }

  clearThumbnailCache(): void {
    this.cacheThumbnail.clear();
  }

  async getLiveViewURL(timeout = 30): Promise<string | undefined> {
    const data = await this.blink.getCameraLiveView(
      this.networkID,
      this.cameraID,
      timeout
    );
    return this.liveViewServer(data);
  }

  /**
   * Whether live views go straight to WebRTC. Kept in the accessory cache:
   * after a liveview request Blink refuses WebRTC until that session ends.
   */
  get prefersWebRtc(): boolean {
    return this._context.webRtc === true && this.signallingId !== undefined;
  }

  set prefersWebRtc(value: boolean) {
    this._context.webRtc = value;
  }

  private get signallingId(): number | undefined {
    const id = this.data.ring_device_id;
    return Number.isSafeInteger(id) && id ? id : undefined;
  }

  /** Where to signal for a WebRTC live view, unless the camera is offline. */
  async signallingEndpoint(): Promise<SignallingEndpoint | undefined> {
    const deviceId = this.signallingId;
    return deviceId === undefined || this.data.status === 'offline'
      ? undefined
      : this.blink.api.getSignallingEndpoint(deviceId);
  }

  /**
   * Where to signal for a WebRTC live view after Blink refused a stream
   * address, or undefined when that is not how this camera streams.
   */
  async webRtcEndpoint(
    refusal: unknown
  ): Promise<SignallingEndpoint | undefined> {
    return refusal instanceof BlinkHttpError &&
      refusal.code === LIVE_VIEW_OFFLINE_CODE
      ? this.signallingEndpoint()
      : undefined;
  }

  /** The stream address of a liveview answer, logging why when there is none. */
  protected liveViewServer(
    data: LiveViewResponse | undefined
  ): string | undefined {
    this.blink.log.debug(
      `${this.name} - LiveView response: server=${data?.server ? streamHost(data.server) : 'none'}, id=${data?.id ?? data?.command_id ?? 'none'}`
    );
    this.liveViewToken = data?.liveview_token;
    this.liveViewDuration =
      typeof data?.duration === 'number' && data.duration > 0
        ? data.duration
        : undefined;
    if (!data?.server) {
      const reason = blinkReason(data);
      if (reason) {
        this.blink.log.warn(
          `${this.name} - LiveView refused by Blink: ${reason}`
        );
      }
    }
    return data?.server;
  }
}
