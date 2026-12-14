import { describe, it, expect } from 'vitest';
import type { Characteristic, PlatformAccessory } from 'homebridge';
import { repairCachedNames } from '../names.js';

const Name = 'Name';
const ConfiguredName = 'ConfiguredName';
const characteristic = {
  Name,
  ConfiguredName,
} as unknown as typeof Characteristic;

class FakeService {
  values = new Map<string, unknown>();
  constructor(
    public displayName: string,
    configured?: string
  ) {
    this.values.set(Name, displayName);
    if (configured !== undefined) {
      this.values.set(ConfiguredName, configured);
    }
  }

  testCharacteristic(c: string) {
    return this.values.has(c);
  }

  getCharacteristic(c: string) {
    return { value: this.values.get(c) };
  }

  updateCharacteristic(c: string, value: unknown) {
    this.values.set(c, value);
  }
}

function makeAccessory(displayName: string, services: FakeService[]) {
  const accessory = {
    displayName,
    services,
    updateDisplayName(name: string) {
      accessory.displayName = name;
    },
  };
  return accessory;
}

describe('repairCachedNames', () => {
  it('fixes the doubled prefix and names HomeKit rejects', () => {
    const motion = new FakeService(
      'Blink Outdoor 2K+ - LXH8 Motion',
      'Blink Outdoor 2K+ - LXH8 Motion'
    );
    const accessory = makeAccessory('Blink Blink Outdoor 2K+ - LXH8', [motion]);
    const repaired = repairCachedNames(
      accessory as unknown as PlatformAccessory,
      'Blink Outdoor 2K - LXH8',
      characteristic
    );
    expect(repaired).toBe(true);
    expect(accessory.displayName).toBe('Blink Outdoor 2K - LXH8');
    expect(motion.displayName).toBe('Blink Outdoor 2K - LXH8 Motion');
    expect(motion.values.get(Name)).toBe('Blink Outdoor 2K - LXH8 Motion');
    expect(motion.values.get(ConfiguredName)).toBe(
      'Blink Outdoor 2K - LXH8 Motion'
    );
  });

  it('leaves valid names alone, including ones the user changed', () => {
    const motion = new FakeService('Porch Motion', 'Front steps');
    const accessory = makeAccessory('Blink Porch', [motion]);
    const repaired = repairCachedNames(
      accessory as unknown as PlatformAccessory,
      'Blink Garage',
      characteristic
    );
    expect(repaired).toBe(false);
    expect(accessory.displayName).toBe('Blink Porch');
    expect(motion.values.get(ConfiguredName)).toBe('Front steps');
  });

  it('fixes a doubled prefix on an otherwise valid name', () => {
    const accessory = makeAccessory('Blink Blink Yard', []);
    expect(
      repairCachedNames(
        accessory as unknown as PlatformAccessory,
        'Blink Yard',
        characteristic
      )
    ).toBe(true);
    expect(accessory.displayName).toBe('Blink Yard');
  });

  it('drops the doubled prefix from a name changed in Blink since', () => {
    const accessory = makeAccessory('Blink Blink Adhoc mini', []);
    expect(
      repairCachedNames(
        accessory as unknown as PlatformAccessory,
        'Blink Computer Desk',
        characteristic
      )
    ).toBe(true);
    expect(accessory.displayName).toBe('Blink Adhoc mini');
  });

  it('composes a cached name stored in NFD', () => {
    const motion = new FakeService('Blink Ho\u0308hle Motion');
    const accessory = makeAccessory('Blink H\u00f6hle', [motion]);
    repairCachedNames(
      accessory as unknown as PlatformAccessory,
      'Blink H\u00f6hle',
      characteristic
    );
    expect(motion.displayName).toBe('Blink H\u00f6hle Motion');
  });

  it('keeps a Home app name even when HomeKit would reject it', () => {
    const motion = new FakeService('Blink Garage 2K+ Motion', 'Garage 🚪');
    const accessory = makeAccessory('Blink Garage 2K', [motion]);
    repairCachedNames(
      accessory as unknown as PlatformAccessory,
      'Blink Garage 2K',
      characteristic
    );
    expect(motion.displayName).toBe('Blink Garage 2K Motion');
    expect(motion.values.get(ConfiguredName)).toBe('Garage 🚪');
  });
});
