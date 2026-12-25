import { createHash } from 'crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BlinkAuthClient } from '../auth.js';

function token(claims: object): string {
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `header.${body}.signature`;
}

describe('BlinkAuthClient.getSignallingHeaders', () => {
  let dir: string;
  let client: BlinkAuthClient;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'blink-auth-'));
    mkdirSync(join(dir, 'blink'));
    writeFileSync(join(dir, 'blink', 'hardware_id'), 'HARDWARE\n');
    client = new BlinkAuthClient(dir);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true });
  });

  it('identifies this installation and account', async () => {
    const accessToken = token({ user_id: 42 });
    vi.spyOn(client, 'getAccessToken').mockResolvedValue(accessToken);

    const headers = await client.getSignallingHeaders();

    const id = createHash('sha256').update('HARDWARE42').digest('hex');
    expect(headers).toMatchObject({
      'X-Sig-Client-ID': `blink_android-${id}`,
      'X-Sig-Auth-Type': 'blink_oauth',
      Authorization: `Bearer ${accessToken}`,
    });
    // Blink answers 400 without one.
    expect(headers['User-Agent']).toBeTruthy();
  });

  it.each(['not-a-jwt', token({}), token({ user_id: 'x' })])(
    'rejects a token that names no user',
    async accessToken => {
      vi.spyOn(client, 'getAccessToken').mockResolvedValue(accessToken);
      await expect(client.getSignallingHeaders()).rejects.toThrow(
        'names no user'
      );
    }
  );
});
