import { describe, it, expect, vi } from 'vitest';
import { type Blink, BlinkCamera, BlinkDoorbell } from '../../devices/index.js';
import { CameraAccessory } from '../camera.js';
import { DoorbellAccessory } from '../doorbell.js';
import { CONFIGURED_ACCESSORIES } from '../cameraDelegate.js';
import { DEFAULT_OPTIONS } from '../../lib/config.js';
import type { HomescreenCamera } from '../../devices/base.js';
import type { API, Logger, PlatformAccessory } from 'homebridge';

/**
 * A motion push reaches HomeKit only through the callback the accessory
 * sets on its device, so the wiring itself needs a test.
 */
class FakeService {
  updates: Array<{ characteristic: unknown; value: unknown }> = [];
  constructor(
    readonly type: unknown,
    readonly subtype?: string
  ) {}

  getCharacteristic() {
    const chain = {
      onGet: () => chain,
      onSet: () => chain,
      setProps: () => chain,
    };
    return chain;
  }

  setCharacteristic() {
    return this;
  }

  addOptionalCharacteristic() {}

  updateCharacteristic(characteristic: unknown, value: unknown) {
    this.updates.push({ characteristic, value });
    return this;
  }
}

function makeAccessory(): PlatformAccessory {
  const services: FakeService[] = [];
  const accessory = {
    UUID: 'uuid-device',
    displayName: 'Blink Device',
    context: {},
    services,
    getService: (key: unknown) =>
      services.find(s => s.type === key || s.subtype === key),
    getServiceById: (type: unknown, subtype: string) =>
      services.find(s => s.type === type && s.subtype === subtype),
    addService: (type: unknown, _name?: string, subtype?: string) => {
      const service = new FakeService(type, subtype);
      services.push(service);
      return service;
    },
    removeService: () => {},
  } as unknown as PlatformAccessory;
  // Skips the camera controller, which needs a real HAP.
  CONFIGURED_ACCESSORIES.add(accessory);
  return accessory;
}

function makeApi(): API {
  const names = new Proxy({}, { get: (_t, key) => String(key) });
  return {
    hap: {
      uuid: { generate: () => 'uuid-device' },
      Characteristic: names,
      Service: names,
    },
  } as unknown as API;
}

function makeLog(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
}

const data: HomescreenCamera = {
  id: 42,
  network_id: 100,
  name: 'Front Door',
  serial: 'TEST0042',
  fw_version: '1.0.0',
  type: 'catalina',
  enabled: true,
  thumbnail: '',
  status: 'online',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function motionUpdates(accessory: PlatformAccessory) {
  const services = (accessory as unknown as { services: FakeService[] })
    .services;
  return services
    .filter(s => s.type === 'MotionSensor')
    .flatMap(s => s.updates)
    .filter(u => u.characteristic === 'MotionDetected');
}

describe('motion push wiring', () => {
  it('pushes motion to the camera motion sensor', async () => {
    const camera = new BlinkCamera(data, {} as unknown as Blink);
    vi.spyOn(camera, 'getMotionDetected').mockResolvedValue(true);
    const accessory = makeAccessory();
    new CameraAccessory(camera, makeApi(), makeLog(), DEFAULT_OPTIONS, [
      accessory,
    ]);

    camera.notifyMotion();

    await vi.waitFor(() =>
      expect(motionUpdates(accessory)).toEqual([
        { characteristic: 'MotionDetected', value: true },
      ])
    );
  });

  it('pushes motion to the doorbell motion sensor', async () => {
    const doorbell = new BlinkDoorbell(data, {} as unknown as Blink);
    vi.spyOn(doorbell, 'getMotionDetected').mockResolvedValue(true);
    const accessory = makeAccessory();
    new DoorbellAccessory(doorbell, makeApi(), makeLog(), DEFAULT_OPTIONS, [
      accessory,
    ]);

    doorbell.notifyMotion();

    await vi.waitFor(() =>
      expect(motionUpdates(accessory)).toEqual([
        { characteristic: 'MotionDetected', value: true },
      ])
    );
  });
});
