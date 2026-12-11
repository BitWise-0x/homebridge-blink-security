import { describe, it, expect, vi } from 'vitest';
import { BlinkSecurityPlatform } from '../platform.js';
import type { API, Logger, PlatformConfig } from 'homebridge';

function makeApi(): API {
  return {
    hap: {
      uuid: { generate: (s: string) => `uuid-${s}` },
      Characteristic: new Proxy({}, { get: () => 'characteristic' }),
      Service: new Proxy({}, { get: () => 'service' }),
    },
    platformAccessory: class {},
    user: { storagePath: () => '/tmp/blink-test' },
    on: () => {},
  } as unknown as API;
}

function makeLogger(): Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
}

function makeConfig(logging?: string): PlatformConfig {
  return {
    platform: 'BlinkSecurity',
    username: 'u@example.com',
    password: 'p',
    logging,
  } as unknown as PlatformConfig;
}

describe('BlinkSecurityPlatform logging option', () => {
  it.each(['verbose', 'debug'])(
    'logs debug lines at info level for logging "%s"',
    logging => {
      const log = makeLogger();
      const info = log.info;
      new BlinkSecurityPlatform(log, makeConfig(logging), makeApi());

      log.debug('detail');

      expect(info).toHaveBeenCalledWith('detail');
    }
  );

  it.each([undefined, 'quiet'])(
    'leaves debug lines at debug level for logging %s',
    logging => {
      const log = makeLogger();
      const { info, debug } = log;
      new BlinkSecurityPlatform(log, makeConfig(logging), makeApi());

      log.debug('detail');

      expect(debug).toHaveBeenCalledWith('detail');
      expect(info).not.toHaveBeenCalledWith('detail');
    }
  );
});
