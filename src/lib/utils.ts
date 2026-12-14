export const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

/**
 * Reject if `promise` has not settled within `ms`. The underlying work is not
 * cancelled, so this bounds the wait rather than the request itself. The timer
 * is cleared on settle to avoid holding the event loop open.
 */
export const withTimeout = <T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`${label} timed out after ${ms}ms`)),
        ms
      );
    }),
  ]).finally(() => clearTimeout(timer)) as Promise<T>;
};

export const fahrenheitToCelsius = (temperature: number): number =>
  Math.round(((temperature - 32) / 1.8) * 10) / 10;

export class ExponentialBackoff {
  private _attempt = 0;

  constructor(
    private readonly baseMs: number = 1000,
    private readonly maxMs: number = 120000,
    private readonly factor: number = 2
  ) {}

  get delayMs(): number {
    return Math.min(
      this.baseMs * Math.pow(this.factor, this._attempt),
      this.maxMs
    );
  }

  async wait(): Promise<void> {
    await sleep(this.delayMs);
    this._attempt++;
  }

  increment(): void {
    this._attempt++;
  }

  reset(): void {
    this._attempt = 0;
  }

  get attempt(): number {
    return this._attempt;
  }
}

// Text from Blink made safe for one log line. Control, format and line
// separator characters become spaces, and the result is capped at `max`
// characters without splitting a surrogate pair.
export function logSafe(text: string, max = 80): string {
  return Array.from(text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' '))
    .slice(0, max)
    .join('')
    .trim();
}

// A stream URL reduced to scheme and host, since its path and query carry
// the camera serial and the relay session.
export function streamHost(url: string): string {
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)/i.exec(url);
  return match ? `${match[1]}://${logSafe(match[2])}` : 'unparseable URL';
}

// The characters HAP-NodeJS accepts in a name (util/checkName.js). Outside
// them it warns and the Home app may refuse the accessory; Blink's default
// names such as "Outdoor 2K+ - LXH8" fall outside.
const HOMEKIT_NAME =
  /^[\p{L}\p{N}](?:[\p{L}\p{N}\p{Zs}’'&!._:;()/,-]*[\p{L}\p{N}])?$/u;

export function isHomeKitName(name: string): boolean {
  return HOMEKIT_NAME.test(name);
}

// A name HomeKit accepts: composed to NFC, symbols such as `+` and emoji
// become spaces, and the ends are trimmed to a letter, number or mark.
// Combining marks stay after a letter, number or mark, and joiners between
// letters, since Thai, Devanagari, Hebrew or Persian names need them even
// where HAP's rule still warns. Emoji selectors and keycaps go with their
// emoji.
const BASE = /[\p{L}\p{N}]/u;
const MARK = /[\p{Mn}\p{Mc}]/u;
const SELECTOR = /[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/u;
const PUNCTUATION = /[\p{Zs}\u2019'&!._:;()/,-]/u;
const JOINER = /\u200c|\u200d/u;
const EDGE = /[\p{L}\p{N}\p{M}]/u;

function keepsCharacter(c: string, prev?: string, next?: string): boolean {
  if (BASE.test(c) || PUNCTUATION.test(c)) {
    return true;
  }
  if (SELECTOR.test(c)) {
    return false;
  }
  const attached = prev !== undefined && (BASE.test(prev) || MARK.test(prev));
  if (MARK.test(c)) {
    return attached;
  }
  if (JOINER.test(c)) {
    return attached && next !== undefined && /[\p{L}\p{M}]/u.test(next);
  }
  return false;
}

export function homeKitName(name: string, fallback = 'Blink'): string {
  const composed = name.normalize('NFC');
  if (isHomeKitName(composed)) {
    return composed;
  }
  const source = Array.from(composed);
  const chars: string[] = [];
  source.forEach((c, i) => {
    chars.push(keepsCharacter(c, chars.at(-1), source[i + 1]) ? c : ' ');
  });
  let start = 0;
  let end = chars.length;
  while (start < end && !EDGE.test(chars[start])) {
    start++;
  }
  while (end > start && !EDGE.test(chars[end - 1])) {
    end--;
  }
  const cleaned = chars
    .slice(start, end)
    .join('')
    .replace(/\p{Zs}+/gu, ' ');
  return cleaned || fallback;
}
