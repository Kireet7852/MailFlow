import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import {
  deleteAccountRecord,
  updateAccountMetadata,
  upsertConnectedAccount,
} from '@/src/storage/database';
import {
  deleteAccountTokens,
  getAccountTokens,
  saveAccountTokens,
} from '@/src/storage/secureTokens';
import {
  AppSettings,
  EmailProvider,
  SenderAccount,
  StoredOAuthTokens,
} from '@/src/types/mailflow';

WebBrowser.maybeCompleteAuthSession();

export const GMAIL_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
  userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
};

export function getMicrosoftDiscovery(
  tenantId = 'common'
): AuthSession.DiscoveryDocument {
  const cleanTenant = tenantId.trim() || 'common';
  return {
    authorizationEndpoint: `https://login.microsoftonline.com/${cleanTenant}/oauth2/v2.0/authorize`,
    tokenEndpoint: `https://login.microsoftonline.com/${cleanTenant}/oauth2/v2.0/token`,
  };
}

export const GMAIL_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.send',
];

export const OUTLOOK_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'User.Read',
  'Mail.Send',
];

export class OAuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OAuthConfigurationError';
  }
}

export function resolveGoogleClientId(settings: AppSettings): string {
  if (Platform.OS === 'android' && settings.googleAndroidClientId.trim()) {
    return settings.googleAndroidClientId.trim();
  }
  if (Platform.OS === 'ios' && settings.googleIosClientId.trim()) {
    return settings.googleIosClientId.trim();
  }
  return (
    settings.googleClientId.trim() ||
    settings.googleAndroidClientId.trim() ||
    settings.googleIosClientId.trim()
  );
}

export function getOAuthRedirectUri(
  provider: EmailProvider,
  settings: AppSettings
): string {
  if (provider === 'gmail') {
    const nativeId =
      Platform.OS === 'android'
        ? settings.googleAndroidClientId.trim()
        : Platform.OS === 'ios'
          ? settings.googleIosClientId.trim()
          : '';

    if (nativeId.endsWith('.apps.googleusercontent.com')) {
      const prefix = nativeId.replace(/\.apps\.googleusercontent\.com$/, '');
      return AuthSession.makeRedirectUri({
        native: `com.googleusercontent.apps.${prefix}:/oauthredirect`,
      });
    }
    return AuthSession.makeRedirectUri({
      scheme: 'mailflow',
      path: 'oauth/gmail',
    });
  }

  return AuthSession.makeRedirectUri({
    scheme: 'mailflow',
    path: 'oauth/outlook',
  });
}

function resolveClientIdForProvider(
  provider: EmailProvider,
  settings: AppSettings
): string {
  if (provider === 'gmail') {
    const clientId = resolveGoogleClientId(settings);
    if (!clientId) {
      throw new OAuthConfigurationError(
        'Google OAuth Client ID is not configured. Open Settings -> OAuth Configuration to add your Client ID.'
      );
    }
    return clientId;
  }

  const clientId = settings.microsoftClientId.trim();
  if (!clientId) {
    throw new OAuthConfigurationError(
      'Microsoft OAuth Client ID is not configured. Open Settings -> OAuth Configuration to add your Client ID.'
    );
  }
  return clientId;
}

function getDiscoveryForProvider(
  provider: EmailProvider,
  settings: AppSettings
): AuthSession.DiscoveryDocument {
  return provider === 'gmail'
    ? GMAIL_DISCOVERY
    : getMicrosoftDiscovery(settings.microsoftTenantId);
}

async function fetchProviderProfile(
  provider: EmailProvider,
  accessToken: string
): Promise<{ email: string; displayName: string }> {
  if (provider === 'gmail') {
    const res = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Failed to load Google profile (${res.status}): ${body}`);
    }
    const data = (await res.json()) as {
      email?: string;
      name?: string;
    };
    if (!data.email) {
      throw new Error('Google profile did not return an email address.');
    }
    return {
      email: data.email,
      displayName: data.name || data.email,
    };
  }

  const res = await fetch('https://graph.microsoft.com/v1.0/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to load Microsoft profile (${res.status}): ${body}`);
  }
  const data = (await res.json()) as {
    mail?: string | null;
    userPrincipalName?: string | null;
    displayName?: string | null;
  };
  const email = (data.mail || data.userPrincipalName || '').trim();
  if (!email) {
    throw new Error('Microsoft Graph profile did not return an email address.');
  }
  return {
    email,
    displayName: data.displayName?.trim() || email,
  };
}

export type ConnectAccountOutcome =
  | { status: 'connected'; account: SenderAccount }
  | { status: 'cancelled' };

export async function connectOAuthAccount(
  provider: EmailProvider,
  settings: AppSettings,
  options?: { loginHint?: string; label?: string }
): Promise<ConnectAccountOutcome> {
  const clientId = resolveClientIdForProvider(provider, settings);
  const discovery = getDiscoveryForProvider(provider, settings);
  const redirectUri = getOAuthRedirectUri(provider, settings);
  const scopes = provider === 'gmail' ? GMAIL_SCOPES : OUTLOOK_SCOPES;

  const extraParams: Record<string, string> =
    provider === 'gmail'
      ? {
          access_type: 'offline',
          prompt: 'consent select_account',
        }
      : {
          prompt: 'select_account',
        };

  if (options?.loginHint) {
    extraParams.login_hint = options.loginHint;
  }

  const authRequest = new AuthSession.AuthRequest({
    clientId,
    scopes,
    redirectUri,
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
    extraParams,
  });

  const authResult = await authRequest.promptAsync(discovery);

  if (
    authResult.type === 'cancel' ||
    authResult.type === 'dismiss' ||
    authResult.type === 'locked'
  ) {
    return { status: 'cancelled' };
  }

  if (authResult.type !== 'success') {
    const errMsg =
      authResult.type === 'error'
        ? authResult.error?.message || authResult.params?.error_description || 'Authentication failed.'
        : 'Authentication did not complete.';
    throw new Error(errMsg);
  }

  const code = authResult.params?.code;
  if (!code) {
    throw new Error('Authorization code was not returned by the provider.');
  }

  const tokenResponse = await AuthSession.exchangeCodeAsync(
    {
      clientId,
      code,
      redirectUri,
      extraParams: authRequest.codeVerifier
        ? { code_verifier: authRequest.codeVerifier }
        : undefined,
    },
    discovery
  );

  const profile = await fetchProviderProfile(provider, tokenResponse.accessToken);
  const account = await upsertConnectedAccount({
    provider,
    email: profile.email,
    displayName: profile.displayName,
    label: options?.label,
  });

  const expiresAt = tokenResponse.expiresIn
    ? (tokenResponse.issuedAt + tokenResponse.expiresIn) * 1000
    : undefined;

  const tokens: StoredOAuthTokens = {
    accessToken: tokenResponse.accessToken,
    refreshToken: tokenResponse.refreshToken,
    expiresAt,
    tokenType: tokenResponse.tokenType,
    scope: tokenResponse.scope,
    idToken: tokenResponse.idToken,
  };

  await saveAccountTokens(account.id, tokens);
  return { status: 'connected', account };
}

export async function getValidAccessToken(
  account: SenderAccount,
  settings: AppSettings
): Promise<string> {
  const tokens = await getAccountTokens(account.id);
  if (!tokens || !tokens.accessToken) {
    await updateAccountMetadata(account.id, {
      authStatus: 'needs_reauth',
      lastError: 'Missing stored OAuth credentials. Please reconnect account.',
    });
    throw new Error(
      `Account ${account.email} needs to be reconnected before sending.`
    );
  }

  const refreshThresholdMs = 90_000;
  const isExpiredOrExpiring =
    typeof tokens.expiresAt === 'number' &&
    Date.now() >= tokens.expiresAt - refreshThresholdMs;

  if (!isExpiredOrExpiring) {
    return tokens.accessToken;
  }

  if (!tokens.refreshToken) {
    await updateAccountMetadata(account.id, {
      authStatus: 'expired',
      lastError: 'Access token expired and no refresh token is available.',
    });
    throw new Error(
      `Session expired for ${account.email}. Please reconnect the account.`
    );
  }

  try {
    const clientId = resolveClientIdForProvider(account.provider, settings);
    const discovery = getDiscoveryForProvider(account.provider, settings);
    const refreshed = await AuthSession.refreshAsync(
      {
        clientId,
        refreshToken: tokens.refreshToken,
      },
      discovery
    );

    const updatedTokens: StoredOAuthTokens = {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? tokens.refreshToken,
      expiresAt: refreshed.expiresIn
        ? (refreshed.issuedAt + refreshed.expiresIn) * 1000
        : undefined,
      tokenType: refreshed.tokenType ?? tokens.tokenType,
      scope: refreshed.scope ?? tokens.scope,
      idToken: refreshed.idToken ?? tokens.idToken,
    };

    await saveAccountTokens(account.id, updatedTokens);
    await updateAccountMetadata(account.id, {
      authStatus: 'connected',
      lastError: null,
    });

    return updatedTokens.accessToken;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to refresh OAuth token.';
    await updateAccountMetadata(account.id, {
      authStatus: 'needs_reauth',
      lastError: message,
    });
    throw new Error(`Token refresh failed for ${account.email}: ${message}`);
  }
}

export async function disconnectAndRemoveAccount(
  account: SenderAccount,
  settings: AppSettings
): Promise<void> {
  try {
    const tokens = await getAccountTokens(account.id);
    if (account.provider === 'gmail' && tokens?.refreshToken) {
      const clientId = resolveGoogleClientId(settings);
      if (clientId) {
        await AuthSession.revokeAsync(
          { clientId, token: tokens.refreshToken },
          GMAIL_DISCOVERY
        ).catch(() => undefined);
      }
    }
  } finally {
    await deleteAccountTokens(account.id);
    await deleteAccountRecord(account.id);
  }
}
