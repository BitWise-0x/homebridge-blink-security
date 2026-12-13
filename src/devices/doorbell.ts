import { BlinkCamera } from './camera.js';
import type { HomescreenCamera } from './base.js';
import { type Blink, MOTION_TRIGGER_DECAY } from './index.js';

const DOORBELL_PRESS_DECAY_MS = 30_000;

export type DoorbellPressCallback = (doorbell: BlinkDoorbell) => void;

export class BlinkDoorbell extends BlinkCamera {
  private _onPress?: DoorbellPressCallback;
  private readonly _initTime = Date.now();
  private _lastPushPress = 0;

  constructor(data: HomescreenCamera, blink: Blink, isOwlDevice = false) {
    super(data, blink, isOwlDevice);
  }

  override get canonicalID(): string {
    return `Blink:Network:${this.networkID}:Doorbell:${this.cameraID}`;
  }

  get isDoorbell(): boolean {
    return true;
  }

  get lastDoorbellPress(): number {
    return this._context.lastDoorbellPress ?? this._initTime;
  }

  set lastDoorbellPress(val: number) {
    this._context.lastDoorbellPress = val;
  }

  get doorbellPressed(): boolean {
    if (this.lastDoorbellPress <= 0) {
      return false;
    }
    return Date.now() - this.lastDoorbellPress < DOORBELL_PRESS_DECAY_MS;
  }

  set onPress(cb: DoorbellPressCallback | undefined) {
    this._onPress = cb;
  }

  async checkForPress(): Promise<boolean> {
    // Ask for the newest press specifically rather than the newest media of
    // any kind: a local-storage clip of the same doorbell event is often
    // stamped a moment later, and would otherwise mask the press entirely.
    const lastPress = await this.blink
      .getCameraLastPress(this.networkID, this.cameraID)
      .catch(() => undefined);
    if (!lastPress) {
      return false;
    }

    const eventTime = Date.parse(lastPress.created_at) || 0;
    if (eventTime <= 0) {
      return false;
    }

    // Blink stamps the clip of a press when the recording ends, up to tens
    // of seconds after the push for the same press arrived. A clip that
    // close behind a push is that press, already rung.
    if (eventTime - this._lastPushPress < DOORBELL_PRESS_DECAY_MS) {
      return false;
    }

    if (eventTime > this.lastDoorbellPress) {
      const age = Date.now() - eventTime;
      if (age < MOTION_TRIGGER_DECAY * 1000) {
        this.lastDoorbellPress = eventTime;
        this._onPress?.(this);
        return true;
      }
    }

    return false;
  }

  /**
   * A press reported by a Blink push notification. Every push is a new press:
   * the push channel itself filters redeliveries. `eventTime` comes from
   * Blink's clock, so it is only used to screen out stale pushes (one held
   * back while the listener was offline).
   */
  notifyPress(eventTime = Date.now()): boolean {
    if (Date.now() - eventTime >= MOTION_TRIGGER_DECAY * 1000) {
      return false;
    }
    // Polling may later list the same press as a cloud clip; checkForPress
    // ignores clips stamped shortly after this push. The later of arrival
    // time and Blink's time covers a host clock running behind Blink's.
    this.lastDoorbellPress = Math.max(Date.now(), eventTime);
    this._lastPushPress = this.lastDoorbellPress;
    this._onPress?.(this);
    return true;
  }

  override async setEnabled(target = true): Promise<void> {
    if (this.enabled !== Boolean(target)) {
      await this.blink.setDoorbellMotionSensorState(
        this.networkID,
        this.cameraID,
        target
      );
    }
  }

  async getLiveViewURL(timeout = 30): Promise<string | undefined> {
    const data = await this.blink.getDoorbellLiveView(
      this.networkID,
      this.cameraID,
      timeout
    );
    return this.liveViewServer(data);
  }

  async refreshThumbnail(force = false): Promise<void> {
    await this.blink.refreshDoorbellThumbnail(
      this.networkID,
      this.cameraID,
      force
    );
  }
}
