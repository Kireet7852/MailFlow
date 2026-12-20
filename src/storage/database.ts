import * as SQLite from 'expo-sqlite';

import {
  AccountAuthStatus,
  AppSettings,
  ComposeDraft,
  EmailProvider,
  EmailTemplate,
  SendHistoryRecord,
  SenderAccount,
  SendStatus,
  ThemePreference,
} from '@/src/types/mailflow';
import { createId } from '@/src/utils/email';
import {
  extractLinksFromHtml,
  htmlToPlainTextPreview,
  sanitizeEmailHtml,
} from '@/src/utils/html';

const DB_NAME = 'mailflow.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const DEFAULT_SETTINGS: AppSettings = {
  themePreference: 'system',
  confirmBeforeSend: true,
  googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '',
  googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  microsoftClientId: process.env.EXPO_PUBLIC_MICROSOFT_CLIENT_ID ?? '',
  microsoftTenantId: process.env.EXPO_PUBLIC_MICROSOFT_TENANT_ID ?? 'common',
};

const STARTER_TEMPLATES: { name: string; htmlBody: string }[] = [
  {
    name: 'Project Document Review',
    htmlBody: [
      '<p>Hello,</p>',
      '<p>Please review the following information before our upcoming sync.</p>',
      '<p><a href="https://example.com">Open Document</a></p>',
      '<p>Let me know if you have any questions.</p>',
      '<p>Thank you.</p>',
    ].join('\n'),
  },
  {
    name: 'Weekly Status Update',
    htmlBody: [
      '<p>Hi team,</p>',
      '<p>Here is a quick summary of this week&#39;s progress:</p>',
      '<ul><li><strong>Completed:</strong> Core feature implementation and QA review</li><li><strong>In Progress:</strong> Final release checklist</li></ul>',
      '<p>View the full tracker on our <a href="https://example.com/status">Project Portal</a>.</p>',
      '<p>Best regards,</p>',
    ].join('\n'),
  },
];

async function initializeDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY NOT NULL,
      provider TEXT NOT NULL,
      email TEXT NOT NULL,
      display_name TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      auth_status TEXT NOT NULL DEFAULT 'connected',
      last_error TEXT,
      last_used_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_provider_email
      ON accounts(provider, lower(email));

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      html_body TEXT NOT NULL,
      plain_preview TEXT NOT NULL,
      link_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS send_history (
      id TEXT PRIMARY KEY NOT NULL,
      batch_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      account_email TEXT NOT NULL,
      provider TEXT NOT NULL,
      to_addresses TEXT NOT NULL,
      cc_addresses TEXT NOT NULL,
      bcc_addresses TEXT NOT NULL,
      subject TEXT NOT NULL,
      html_body TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_message_id TEXT,
      error_message TEXT,
      sent_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_send_history_sent_at
      ON send_history(sent_at DESC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS compose_draft (
      id TEXT PRIMARY KEY NOT NULL,
      selected_account_ids TEXT NOT NULL,
      to_addresses TEXT NOT NULL,
      cc_addresses TEXT NOT NULL,
      bcc_addresses TEXT NOT NULL,
      subject TEXT NOT NULL,
      html_body TEXT NOT NULL,
      source_template_id TEXT,
      updated_at INTEGER NOT NULL
    );
  `);

  const seeded = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_settings WHERE key = 'seeded_starter_templates'`
  );

  if (!seeded) {
    const now = Date.now();
    await db.withTransactionAsync(async () => {
      for (let i = 0; i < STARTER_TEMPLATES.length; i += 1) {
        const item = STARTER_TEMPLATES[i];
        const cleanHtml = sanitizeEmailHtml(item.htmlBody);
        const plainPreview = htmlToPlainTextPreview(cleanHtml);
        const linkCount = extractLinksFromHtml(cleanHtml).length;
        const ts = now - (STARTER_TEMPLATES.length - i) * 1000;
        await db.runAsync(
          `INSERT INTO templates (id, name, html_body, plain_preview, link_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [createId('tpl'), item.name, cleanHtml, plainPreview, linkCount, ts, ts]
        );
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, value) VALUES ('seeded_starter_templates', '1')`
      );
    });
  }
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initializeDatabase(db);
      return db;
    })();
  }
  return dbPromise;
}

// ---------- Accounts ----------

interface AccountRow {
  id: string;
  provider: string;
  email: string;
  display_name: string;
  label: string;
  is_enabled: number;
  auth_status: string;
  last_error: string | null;
  last_used_at: number | null;
  created_at: number;
  updated_at: number;
}

function mapAccountRow(row: AccountRow): SenderAccount {
  return {
    id: row.id,
    provider: row.provider as EmailProvider,
    email: row.email,
    displayName: row.display_name,
    label: row.label,
    isEnabled: row.is_enabled === 1,
    authStatus: row.auth_status as AccountAuthStatus,
    lastError: row.last_error,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listAccounts(): Promise<SenderAccount[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<AccountRow>(
    `SELECT * FROM accounts ORDER BY created_at ASC`
  );
  return rows.map(mapAccountRow);
}

export async function getAccountById(id: string): Promise<SenderAccount | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<AccountRow>(
    `SELECT * FROM accounts WHERE id = ?`,
    [id]
  );
  return row ? mapAccountRow(row) : null;
}

export async function upsertConnectedAccount(input: {
  provider: EmailProvider;
  email: string;
  displayName: string;
  label?: string;
}): Promise<SenderAccount> {
  const db = await getDatabase();
  const now = Date.now();
  const existing = await db.getFirstAsync<AccountRow>(
    `SELECT * FROM accounts WHERE provider = ? AND lower(email) = lower(?)`,
    [input.provider, input.email]
  );

  if (existing) {
    await db.runAsync(
      `UPDATE accounts
       SET display_name = ?, label = ?, is_enabled = 1, auth_status = 'connected', last_error = NULL, updated_at = ?
       WHERE id = ?`,
      [
        input.displayName || existing.display_name,
        input.label ?? existing.label,
        now,
        existing.id,
      ]
    );
    const updated = await getAccountById(existing.id);
    if (!updated) throw new Error('Failed to load updated account.');
    return updated;
  }

  const id = createId('acc');
  await db.runAsync(
    `INSERT INTO accounts (id, provider, email, display_name, label, is_enabled, auth_status, last_error, last_used_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, 'connected', NULL, NULL, ?, ?)`,
    [
      id,
      input.provider,
      input.email.trim(),
      input.displayName.trim() || input.email.trim(),
      (input.label ?? '').trim(),
      now,
      now,
    ]
  );

  const created = await getAccountById(id);
  if (!created) throw new Error('Failed to load created account.');
  return created;
}

export async function updateAccountMetadata(
  id: string,
  updates: Partial<{
    displayName: string;
    label: string;
    isEnabled: boolean;
    authStatus: AccountAuthStatus;
    lastError: string | null;
    lastUsedAt: number | null;
  }>
): Promise<SenderAccount | null> {
  const existing = await getAccountById(id);
  if (!existing) return null;

  const db = await getDatabase();
  const now = Date.now();

  await db.runAsync(
    `UPDATE accounts
     SET display_name = ?, label = ?, is_enabled = ?, auth_status = ?, last_error = ?, last_used_at = ?, updated_at = ?
     WHERE id = ?`,
    [
      updates.displayName !== undefined ? updates.displayName.trim() : existing.displayName,
      updates.label !== undefined ? updates.label.trim() : existing.label,
      updates.isEnabled !== undefined ? (updates.isEnabled ? 1 : 0) : existing.isEnabled ? 1 : 0,
      updates.authStatus ?? existing.authStatus,
      updates.lastError !== undefined ? updates.lastError : existing.lastError,
      updates.lastUsedAt !== undefined ? updates.lastUsedAt : existing.lastUsedAt,
      now,
      id,
    ]
  );

  return getAccountById(id);
}

export async function deleteAccountRecord(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM accounts WHERE id = ?`, [id]);
}

// ---------- Templates ----------

interface TemplateRow {
  id: string;
  name: string;
  html_body: string;
  plain_preview: string;
  link_count: number;
  created_at: number;
  updated_at: number;
}

function mapTemplateRow(row: TemplateRow): EmailTemplate {
  return {
    id: row.id,
    name: row.name,
    htmlBody: row.html_body,
    plainPreview: row.plain_preview,
    linkCount: row.link_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTemplates(searchQuery?: string): Promise<EmailTemplate[]> {
  const db = await getDatabase();
  const q = searchQuery?.trim();
  if (q) {
    const rows = await db.getAllAsync<TemplateRow>(
      `SELECT * FROM templates WHERE lower(name) LIKE lower(?) ORDER BY updated_at DESC`,
      [`%${q}%`]
    );
    return rows.map(mapTemplateRow);
  }
  const rows = await db.getAllAsync<TemplateRow>(
    `SELECT * FROM templates ORDER BY updated_at DESC`
  );
  return rows.map(mapTemplateRow);
}

export async function getTemplateById(id: string): Promise<EmailTemplate | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<TemplateRow>(
    `SELECT * FROM templates WHERE id = ?`,
    [id]
  );
  return row ? mapTemplateRow(row) : null;
}

export async function createTemplate(input: {
  name: string;
  htmlBody: string;
}): Promise<EmailTemplate> {
  const db = await getDatabase();
  const id = createId('tpl');
  const now = Date.now();
  const cleanHtml = sanitizeEmailHtml(input.htmlBody);
  const plainPreview = htmlToPlainTextPreview(cleanHtml);
  const linkCount = extractLinksFromHtml(cleanHtml).length;

  await db.runAsync(
    `INSERT INTO templates (id, name, html_body, plain_preview, link_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, input.name.trim(), cleanHtml, plainPreview, linkCount, now, now]
  );

  const created = await getTemplateById(id);
  if (!created) throw new Error('Failed to create template.');
  return created;
}

export async function updateTemplate(
  id: string,
  input: { name: string; htmlBody: string }
): Promise<EmailTemplate | null> {
  const db = await getDatabase();
  const now = Date.now();
  const cleanHtml = sanitizeEmailHtml(input.htmlBody);
  const plainPreview = htmlToPlainTextPreview(cleanHtml);
  const linkCount = extractLinksFromHtml(cleanHtml).length;

  await db.runAsync(
    `UPDATE templates
     SET name = ?, html_body = ?, plain_preview = ?, link_count = ?, updated_at = ?
     WHERE id = ?`,
    [input.name.trim(), cleanHtml, plainPreview, linkCount, now, id]
  );

  return getTemplateById(id);
}

export async function duplicateTemplate(id: string): Promise<EmailTemplate | null> {
  const source = await getTemplateById(id);
  if (!source) return null;
  return createTemplate({
    name: `${source.name} (Copy)`,
    htmlBody: source.htmlBody,
  });
}

export async function deleteTemplate(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM templates WHERE id = ?`, [id]);
}

// ---------- Send History ----------

interface SendHistoryRow {
  id: string;
  batch_id: string;
  account_id: string;
  account_email: string;
  provider: string;
  to_addresses: string;
  cc_addresses: string;
  bcc_addresses: string;
  subject: string;
  html_body: string;
  status: string;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: number;
}

function safeParseStringArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapHistoryRow(row: SendHistoryRow): SendHistoryRecord {
  return {
    id: row.id,
    batchId: row.batch_id,
    accountId: row.account_id,
    accountEmail: row.account_email,
    provider: row.provider as EmailProvider,
    toAddresses: safeParseStringArray(row.to_addresses),
    ccAddresses: safeParseStringArray(row.cc_addresses),
    bccAddresses: safeParseStringArray(row.bcc_addresses),
    subject: row.subject,
    htmlBody: row.html_body,
    status: row.status as SendStatus,
    providerMessageId: row.provider_message_id,
    errorMessage: row.error_message,
    sentAt: row.sent_at,
  };
}

export async function recordSendHistory(
  entry: Omit<SendHistoryRecord, 'id'>
): Promise<SendHistoryRecord> {
  const db = await getDatabase();
  const id = createId('hist');
  await db.runAsync(
    `INSERT INTO send_history (
      id, batch_id, account_id, account_email, provider,
      to_addresses, cc_addresses, bcc_addresses,
      subject, html_body, status, provider_message_id, error_message, sent_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      entry.batchId,
      entry.accountId,
      entry.accountEmail,
      entry.provider,
      JSON.stringify(entry.toAddresses),
      JSON.stringify(entry.ccAddresses),
      JSON.stringify(entry.bccAddresses),
      entry.subject,
      entry.htmlBody,
      entry.status,
      entry.providerMessageId,
      entry.errorMessage,
      entry.sentAt,
    ]
  );

  const created = await getSendHistoryById(id);
  if (!created) throw new Error('Failed to persist send history.');
  return created;
}

export async function listSendHistory(limit = 100): Promise<SendHistoryRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SendHistoryRow>(
    `SELECT * FROM send_history ORDER BY sent_at DESC LIMIT ?`,
    [limit]
  );
  return rows.map(mapHistoryRow);
}

export async function getSendHistoryById(id: string): Promise<SendHistoryRecord | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<SendHistoryRow>(
    `SELECT * FROM send_history WHERE id = ?`,
    [id]
  );
  return row ? mapHistoryRow(row) : null;
}

export async function clearSendHistory(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM send_history`);
}

// ---------- Compose Draft ----------

interface DraftRow {
  id: string;
  selected_account_ids: string;
  to_addresses: string;
  cc_addresses: string;
  bcc_addresses: string;
  subject: string;
  html_body: string;
  source_template_id: string | null;
  updated_at: number;
}

export async function getComposeDraft(): Promise<ComposeDraft | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<DraftRow>(
    `SELECT * FROM compose_draft WHERE id = 'current'`
  );
  if (!row) return null;
  return {
    selectedAccountIds: safeParseStringArray(row.selected_account_ids),
    toAddresses: safeParseStringArray(row.to_addresses),
    ccAddresses: safeParseStringArray(row.cc_addresses),
    bccAddresses: safeParseStringArray(row.bcc_addresses),
    subject: row.subject,
    htmlBody: row.html_body,
    sourceTemplateId: row.source_template_id,
    updatedAt: row.updated_at,
  };
}

export async function saveComposeDraft(draft: ComposeDraft): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR REPLACE INTO compose_draft (
      id, selected_account_ids, to_addresses, cc_addresses, bcc_addresses,
      subject, html_body, source_template_id, updated_at
    ) VALUES ('current', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      JSON.stringify(draft.selectedAccountIds),
      JSON.stringify(draft.toAddresses),
      JSON.stringify(draft.ccAddresses),
      JSON.stringify(draft.bccAddresses),
      draft.subject,
      draft.htmlBody,
      draft.sourceTemplateId,
      draft.updatedAt,
    ]
  );
}

export async function clearComposeDraft(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(`DELETE FROM compose_draft WHERE id = 'current'`);
}

// ---------- App Settings ----------

export async function getAppSettings(): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM app_settings`
  );

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const theme = map.get('themePreference');
  const validTheme: ThemePreference =
    theme === 'light' || theme === 'dark' || theme === 'system' ? theme : 'system';

  return {
    themePreference: validTheme,
    confirmBeforeSend: map.get('confirmBeforeSend') !== '0',
    googleClientId: map.get('googleClientId') ?? DEFAULT_SETTINGS.googleClientId,
    googleAndroidClientId:
      map.get('googleAndroidClientId') ?? DEFAULT_SETTINGS.googleAndroidClientId,
    googleIosClientId: map.get('googleIosClientId') ?? DEFAULT_SETTINGS.googleIosClientId,
    microsoftClientId: map.get('microsoftClientId') ?? DEFAULT_SETTINGS.microsoftClientId,
    microsoftTenantId: map.get('microsoftTenantId') || DEFAULT_SETTINGS.microsoftTenantId,
  };
}

export async function updateAppSettings(
  patch: Partial<AppSettings>
): Promise<AppSettings> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      const serialized = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
        [key, serialized]
      );
    }
  });
  return getAppSettings();
}
