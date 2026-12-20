import { getValidAccessToken } from '@/src/services/oauth';
import {
  recordSendHistory,
  updateAccountMetadata,
} from '@/src/storage/database';
import {
  AppSettings,
  SenderAccount,
  SendResultItem,
} from '@/src/types/mailflow';
import { createId } from '@/src/utils/email';
import { sanitizeEmailHtml, wrapHtmlForEmail } from '@/src/utils/html';
import { buildRawMimeEmail, utf8ToBase64Url } from '@/src/utils/mime';

async function sendViaGmailApi(params: {
  accessToken: string;
  account: SenderAccount;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  htmlDocument: string;
}): Promise<string> {
  const mime = buildRawMimeEmail({
    fromEmail: params.account.email,
    fromName: params.account.displayName,
    to: params.to,
    cc: params.cc,
    bcc: params.bcc,
    subject: params.subject,
    htmlDocument: params.htmlDocument,
  });

  const raw = utf8ToBase64Url(mime);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );

  const responseText = await response.text();
  if (!response.ok) {
    let message = `Gmail API error (${response.status})`;
    try {
      const parsed = JSON.parse(responseText) as {
        error?: { message?: string };
      };
      if (parsed.error?.message) {
        message = `${message}: ${parsed.error.message}`;
      }
    } catch {
      if (responseText) message = `${message}: ${responseText}`;
    }
    throw new Error(message);
  }

  try {
    const parsed = JSON.parse(responseText) as { id?: string };
    return parsed.id ?? 'gmail-sent';
  } catch {
    return 'gmail-sent';
  }
}

async function sendViaMicrosoftGraph(params: {
  accessToken: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  htmlDocument: string;
}): Promise<string> {
  const toRecipientObjects = (list: string[]) =>
    list.map((address) => ({ emailAddress: { address } }));

  const payload = {
    message: {
      subject: params.subject,
      body: {
        contentType: 'HTML',
        content: params.htmlDocument,
      },
      toRecipients: toRecipientObjects(params.to),
      ...(params.cc.length > 0
        ? { ccRecipients: toRecipientObjects(params.cc) }
        : {}),
      ...(params.bcc.length > 0
        ? { bccRecipients: toRecipientObjects(params.bcc) }
        : {}),
    },
    saveToSentItems: true,
  };

  const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const responseText = await response.text();
    let message = `Microsoft Graph error (${response.status})`;
    try {
      const parsed = JSON.parse(responseText) as {
        error?: { code?: string; message?: string };
      };
      if (parsed.error?.message) {
        message = `${message}: ${parsed.error.message}`;
      }
    } catch {
      if (responseText) message = `${message}: ${responseText}`;
    }
    throw new Error(message);
  }

  return response.headers.get('request-id') ?? 'graph-accepted';
}

export interface SendEmailBatchInput {
  accounts: SenderAccount[];
  toAddresses: string[];
  ccAddresses: string[];
  bccAddresses: string[];
  subject: string;
  htmlBody: string;
  settings: AppSettings;
}

/**
 * Independently sends an HTML email from each selected sender account via its real OAuth API
 * and records every outcome in local SQLite send_history. Never simulates success.
 */
export async function sendEmailBatch(
  input: SendEmailBatchInput
): Promise<SendResultItem[]> {
  const cleanBodyHtml = sanitizeEmailHtml(input.htmlBody);
  const fullHtmlDocument = wrapHtmlForEmail(cleanBodyHtml);
  const batchId = createId('batch');

  const tasks = input.accounts.map(async (account): Promise<SendResultItem> => {
    const sentAt = Date.now();
    try {
      const accessToken = await getValidAccessToken(account, input.settings);
      const providerMessageId =
        account.provider === 'gmail'
          ? await sendViaGmailApi({
              accessToken,
              account,
              to: input.toAddresses,
              cc: input.ccAddresses,
              bcc: input.bccAddresses,
              subject: input.subject,
              htmlDocument: fullHtmlDocument,
            })
          : await sendViaMicrosoftGraph({
              accessToken,
              to: input.toAddresses,
              cc: input.ccAddresses,
              bcc: input.bccAddresses,
              subject: input.subject,
              htmlDocument: fullHtmlDocument,
            });

      await updateAccountMetadata(account.id, {
        authStatus: 'connected',
        lastError: null,
        lastUsedAt: sentAt,
      });

      await recordSendHistory({
        batchId,
        accountId: account.id,
        accountEmail: account.email,
        provider: account.provider,
        toAddresses: input.toAddresses,
        ccAddresses: input.ccAddresses,
        bccAddresses: input.bccAddresses,
        subject: input.subject,
        htmlBody: cleanBodyHtml,
        status: 'sent',
        providerMessageId,
        errorMessage: null,
        sentAt,
      });

      return {
        accountId: account.id,
        accountEmail: account.email,
        provider: account.provider,
        status: 'sent',
        providerMessageId,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown sending error';

      await updateAccountMetadata(account.id, {
        lastError: errorMessage,
      }).catch(() => undefined);

      await recordSendHistory({
        batchId,
        accountId: account.id,
        accountEmail: account.email,
        provider: account.provider,
        toAddresses: input.toAddresses,
        ccAddresses: input.ccAddresses,
        bccAddresses: input.bccAddresses,
        subject: input.subject,
        htmlBody: cleanBodyHtml,
        status: 'failed',
        providerMessageId: null,
        errorMessage,
        sentAt,
      });

      return {
        accountId: account.id,
        accountEmail: account.email,
        provider: account.provider,
        status: 'failed',
        errorMessage,
      };
    }
  });

  return Promise.all(tasks);
}
