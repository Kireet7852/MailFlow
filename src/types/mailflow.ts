export type EmailProvider = 'gmail' | 'outlook';

export type AccountAuthStatus = 'connected' | 'expired' | 'needs_reauth';

export interface SenderAccount {
  id: string;
  provider: EmailProvider;
  email: string;
  displayName: string;
  label: string;
  isEnabled: boolean;
  authStatus: AccountAuthStatus;
  lastError: string | null;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface StoredOAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // epoch ms
  tokenType?: string;
  scope?: string;
  idToken?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  htmlBody: string;
  plainPreview: string;
  linkCount: number;
  createdAt: number;
  updatedAt: number;
}

export type SendStatus = 'sent' | 'failed';

export interface SendHistoryRecord {
  id: string;
  batchId: string;
  accountId: string;
  accountEmail: string;
  provider: EmailProvider;
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject: string;
  htmlBody: string;
  status: SendStatus;
  providerMessageId: string | null;
  errorMessage: string | null;
  sentAt: number;
}

export interface ComposeDraft {
  selectedAccountIds: string[];
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject: string;
  htmlBody: string;
  sourceTemplateId: string | null;
  updatedAt: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  themePreference: ThemePreference;
  confirmBeforeSend: boolean;
  googleClientId: string;
  googleAndroidClientId: string;
  googleIosClientId: string;
  microsoftClientId: string;
  microsoftTenantId: string;
}

export interface EmailLink {
  href: string;
  text: string;
}

export interface SendResultItem {
  accountId: string;
  accountEmail: string;
  provider: EmailProvider;
  status: SendStatus;
  providerMessageId?: string;
  errorMessage?: string;
}
