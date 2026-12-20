import * as SecureStore from 'expo-secure-store';

import type { StoredOAuthTokens } from '../types/mailflow';

const KEY_PREFIX = 'mailflow.oauth.v1.';
const CHUNK_SIZE = 1600;

function sanitizeAccountKey(accountId: string): string {
  // SecureStore keys may contain alphanumeric characters, '.', '-', and '_'
  return accountId.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getBaseKey(accountId: string): string {
  return `${KEY_PREFIX}${sanitizeAccountKey(accountId)}`;
}

async function deleteChunkedValue(baseKey: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(`${baseKey}.chunks`);
  if (countRaw) {
    const count = Number.parseInt(countRaw, 10);
    if (Number.isFinite(count) && count > 0) {
      for (let i = 0; i < count; i += 1) {
        await SecureStore.deleteItemAsync(`${baseKey}.${i}`);
      }
    }
    await SecureStore.deleteItemAsync(`${baseKey}.chunks`);
  }
  await SecureStore.deleteItemAsync(baseKey);
}

async function writeChunkedValue(baseKey: string, value: string): Promise<void> {
  await deleteChunkedValue(baseKey);

  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(baseKey, value);
    return;
  }

  const chunks: string[] = [];
  for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
    chunks.push(value.slice(offset, offset + CHUNK_SIZE));
  }

  for (let i = 0; i < chunks.length; i += 1) {
    await SecureStore.setItemAsync(`${baseKey}.${i}`, chunks[i]);
  }
  await SecureStore.setItemAsync(`${baseKey}.chunks`, String(chunks.length));
}

async function readChunkedValue(baseKey: string): Promise<string | null> {
  const direct = await SecureStore.getItemAsync(baseKey);
  if (direct !== null) {
    return direct;
  }

  const countRaw = await SecureStore.getItemAsync(`${baseKey}.chunks`);
  if (!countRaw) {
    return null;
  }

  const count = Number.parseInt(countRaw, 10);
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }

  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part = await SecureStore.getItemAsync(`${baseKey}.${i}`);
    if (part === null) {
      return null;
    }
    parts.push(part);
  }
  return parts.join('');
}

export async function saveAccountTokens(
  accountId: string,
  tokens: StoredOAuthTokens
): Promise<void> {
  const available = await SecureStore.isAvailableAsync();
  if (!available) {
    throw new Error('SecureStore is not available on this device.');
  }
  const baseKey = getBaseKey(accountId);
  const payload = JSON.stringify(tokens);
  await writeChunkedValue(baseKey, payload);
}

export async function getAccountTokens(
  accountId: string
): Promise<StoredOAuthTokens | null> {
  const available = await SecureStore.isAvailableAsync();
  if (!available) {
    return null;
  }
  const baseKey = getBaseKey(accountId);
  const raw = await readChunkedValue(baseKey);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as StoredOAuthTokens;
  } catch {
    return null;
  }
}

export async function deleteAccountTokens(accountId: string): Promise<void> {
  const available = await SecureStore.isAvailableAsync();
  if (!available) {
    return;
  }
  const baseKey = getBaseKey(accountId);
  await deleteChunkedValue(baseKey);
}
