import type { Characteristic, PlatformAccessory } from 'homebridge';

import { homeKitName } from '../lib/utils.js';

// A cached accessory keeps the names it was first added with. Rewrites the
// doubled "Blink Blink" display name and service names that homeKitName
// changes; a ConfiguredName is rewritten only while it is still the name
// the plugin gave the service, so a name set in the Home app stays.
export function repairCachedNames(
  accessory: PlatformAccessory,
  displayName: string,
  characteristic: typeof Characteristic
): boolean {
  let repaired = false;
  const cachedName = accessory.displayName;
  if (cachedName !== displayName) {
    if (
      homeKitName(cachedName) !== cachedName ||
      cachedName === `Blink ${displayName}`
    ) {
      accessory.updateDisplayName(displayName);
      repaired = true;
    } else if (cachedName.startsWith('Blink Blink ')) {
      // renamed in Blink since it was added: keep the old name, once prefixed
      accessory.updateDisplayName(cachedName.slice('Blink '.length));
      repaired = true;
    }
  }

  for (const service of accessory.services) {
    const cached = service.displayName;
    if (!cached || homeKitName(cached) === cached) {
      continue;
    }
    const fixed = homeKitName(cached);
    service.displayName = fixed;
    if (service.testCharacteristic(characteristic.Name)) {
      service.updateCharacteristic(characteristic.Name, fixed);
    }
    if (
      service.testCharacteristic(characteristic.ConfiguredName) &&
      service.getCharacteristic(characteristic.ConfiguredName).value === cached
    ) {
      service.updateCharacteristic(characteristic.ConfiguredName, fixed);
    }
    repaired = true;
  }
  return repaired;
}
