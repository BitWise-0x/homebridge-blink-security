import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  sleep,
  fahrenheitToCelsius,
  ExponentialBackoff,
  logSafe,
  streamHost,
  homeKitName,
  isHomeKitName,
} from '../utils.js';

describe('sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves after the specified delay', async () => {
    const p = sleep(500);
    vi.advanceTimersByTime(500);
    await expect(p).resolves.toBeUndefined();
  });

  it('does not resolve before the delay', async () => {
    let resolved = false;
    sleep(1000).then(() => {
      resolved = true;
    });
    vi.advanceTimersByTime(999);
    await Promise.resolve();
    expect(resolved).toBe(false);
  });
});

describe('fahrenheitToCelsius', () => {
  beforeEach(() => vi.clearAllMocks());

  it('converts 32°F to 0°C', () => {
    expect(fahrenheitToCelsius(32)).toBe(0);
  });

  it('converts 212°F to 100°C', () => {
    expect(fahrenheitToCelsius(212)).toBe(100);
  });

  it('converts 0°F to -17.8°C', () => {
    expect(fahrenheitToCelsius(0)).toBe(-17.8);
  });

  it('converts negative Fahrenheit', () => {
    expect(fahrenheitToCelsius(-40)).toBe(-40);
  });

  it('rounds to 1 decimal place', () => {
    // 100°F = (100-32)/1.8 = 37.777...
    expect(fahrenheitToCelsius(100)).toBe(37.8);
  });
});

describe('ExponentialBackoff', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns base delay initially', () => {
    const b = new ExponentialBackoff(1000, 120000, 2);
    expect(b.delayMs).toBe(1000);
  });

  it('grows delay by factor', () => {
    const b = new ExponentialBackoff(1000, 120000, 2);
    b.increment();
    expect(b.delayMs).toBe(2000);
    b.increment();
    expect(b.delayMs).toBe(4000);
  });

  it('caps delay at maxMs', () => {
    const b = new ExponentialBackoff(1000, 5000, 2);
    b.increment();
    b.increment();
    b.increment();
    b.increment(); // would be 16000 but capped at 5000
    expect(b.delayMs).toBe(5000);
  });

  it('resets attempt counter', () => {
    const b = new ExponentialBackoff(1000, 120000, 2);
    b.increment();
    b.increment();
    b.reset();
    expect(b.delayMs).toBe(1000);
    expect(b.attempt).toBe(0);
  });

  it('tracks attempt count', () => {
    const b = new ExponentialBackoff();
    expect(b.attempt).toBe(0);
    b.increment();
    expect(b.attempt).toBe(1);
    b.increment();
    expect(b.attempt).toBe(2);
  });

  it('wait() increments attempt after sleeping', async () => {
    vi.useFakeTimers();
    const b = new ExponentialBackoff(100, 10000, 2);
    expect(b.attempt).toBe(0);
    const p = b.wait();
    vi.advanceTimersByTime(100);
    await p;
    expect(b.attempt).toBe(1);
    vi.useRealTimers();
  });

  it('increment() does not sleep', () => {
    const b = new ExponentialBackoff(1000, 120000, 2);
    const before = Date.now();
    b.increment();
    const after = Date.now();
    expect(after - before).toBeLessThan(50);
  });
});

describe('logSafe', () => {
  it('turns control, format and line separators into spaces', () => {
    expect(logSafe('a\r\nb\u2028c\u202ed\u0007e')).toBe('a b c d e');
  });

  it('caps the length without splitting a surrogate pair', () => {
    const capped = logSafe(`${'x'.repeat(199)}\u{1F600}tail`, 200);
    expect(Array.from(capped)).toHaveLength(200);
    expect(capped.endsWith('\u{1F600}')).toBe(true);
  });
});

describe('streamHost', () => {
  it('keeps scheme and host only', () => {
    expect(
      streamHost('immis://relay.example:443/CONN__IMDS_SERIAL?client_id=7')
    ).toBe('immis://relay.example:443');
  });

  it('names an unparseable URL without echoing it', () => {
    expect(streamHost('not a url SERIAL')).toBe('unparseable URL');
  });
});

describe('homeKitName', () => {
  it('keeps a name HomeKit accepts', () => {
    expect(homeKitName("Blink Kid's Room (Front) - 2")).toBe(
      "Blink Kid's Room (Front) - 2"
    );
  });

  it('drops the plus from Blink 2K+ default names', () => {
    expect(homeKitName('Blink Outdoor 2K+ - LXH8')).toBe(
      'Blink Outdoor 2K - LXH8'
    );
    expect(isHomeKitName('Blink Outdoor 2K - LXH8')).toBe(true);
  });

  it('trims ends that are not a letter or number', () => {
    expect(homeKitName('Garage 2K+')).toBe('Garage 2K');
    expect(homeKitName('  Porch!  ')).toBe('Porch');
  });

  it('replaces emoji and keeps letters from any script', () => {
    expect(homeKitName('Höhle 🎥 Cam')).toBe('Höhle Cam');
  });

  it('composes accents written as combining marks', () => {
    expect(homeKitName('Ho\u0308hle')).toBe('H\u00f6hle');
  });

  it('keeps names that need combining marks', () => {
    for (const name of [
      'Blink กล้องหน้า',
      'Blink नमस्ते',
      'Blink שָׁלוֹם',
      'Blink می\u200cخواهم',
    ]) {
      expect(homeKitName(name)).toBe(name);
    }
  });

  it('drops emoji with their selectors, joiners and keycaps', () => {
    expect(homeKitName('Blink Garage \u2600\ufe0f')).toBe('Blink Garage');
    expect(homeKitName('Blink Heart \u2764\ufe0f Cam')).toBe('Blink Heart Cam');
    expect(
      homeKitName('Blink Family \u{1f468}\u200d\u{1f469}\u200d\u{1f467} Room')
    ).toBe('Blink Family Room');
    expect(homeKitName('Blink Cam 1\ufe0f\u20e3')).toBe('Blink Cam 1');
  });

  it('cleans a long run of symbols in linear time', () => {
    const started = Date.now();
    expect(homeKitName('a' + '!'.repeat(50000) + '+b')).toBe(
      'a' + '!'.repeat(50000) + ' b'
    );
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('falls back when nothing usable is left', () => {
    expect(homeKitName('+++')).toBe('Blink');
  });
});
