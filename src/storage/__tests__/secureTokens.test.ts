import assert from 'node:assert/strict';
import { before, beforeEach, describe, it, mock } from 'node:test';

const memoryStore = new Map<string, string>();

mock.module('expo-secure-store', {
  exports: {
    isAvailableAsync: async () => true,
    getItemAsync: async (key: string) => memoryStore.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      if (value.length > 2048) {
        throw new Error(`Value exceeded 2048 byte SecureStore limit for key ${key}`);
      }
      memoryStore.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      memoryStore.delete(key);
    },
  },
});

describe('SecureStore Encrypted Token Storage', () => {
  let saveAccountTokens: typeof import('../secureTokens').saveAccountTokens;
  let getAccountTokens: typeof import('../secureTokens').getAccountTokens;
  let deleteAccountTokens: typeof import('../secureTokens').deleteAccountTokens;

  before(async () => {
    const mod = await import('../secureTokens');
    saveAccountTokens = mod.saveAccountTokens;
    getAccountTokens = mod.getAccountTokens;
    deleteAccountTokens = mod.deleteAccountTokens;
  });

  beforeEach(() => {
    memoryStore.clear();
  });

  it('stores, reads, and deletes standard OAuth tokens', async () => {
    const tokens = {
      accessToken: 'access-123',
      refreshToken: 'refresh-456',
      expiresAt: 1_900_000_000_000,
      tokenType: 'Bearer',
      scope: 'https://www.googleapis.com/auth/gmail.send',
    };

    await saveAccountTokens('acc_1', tokens);
    const loaded = await getAccountTokens('acc_1');
    assert.deepEqual(loaded, tokens);

    await deleteAccountTokens('acc_1');
    assert.equal(await getAccountTokens('acc_1'), null);
    assert.equal(memoryStore.size, 0);
  });

  it('chunks large OAuth tokens (> 2048 bytes) safely without hitting SecureStore size limits', async () => {
    const largeTokens = {
      accessToken: 'a'.repeat(2400),
      refreshToken: 'r'.repeat(1800),
      idToken: 'i'.repeat(1500),
      expiresAt: 1_900_000_000_000,
    };

    await saveAccountTokens('acc:outlook/1', largeTokens);
    assert.ok(memoryStore.has('mailflow.oauth.v1.acc_outlook_1.chunks'));

    const loaded = await getAccountTokens('acc:outlook/1');
    assert.deepEqual(loaded, largeTokens);

    await deleteAccountTokens('acc:outlook/1');
    assert.equal(await getAccountTokens('acc:outlook/1'), null);
    assert.equal(memoryStore.size, 0);
  });
});
