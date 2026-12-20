const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    const c0 = b0 >> 2;
    const c1 = ((b0 & 0x03) << 4) | (b1 >> 4);
    const c2 = ((b1 & 0x0f) << 2) | (b2 >> 6);
    const c3 = b2 & 0x3f;

    result += BASE64_CHARS[c0];
    result += BASE64_CHARS[c1];
    result += i + 1 < bytes.length ? BASE64_CHARS[c2] : '=';
    result += i + 2 < bytes.length ? BASE64_CHARS[c3] : '=';
  }
  return result;
}

export function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  return bytesToBase64(bytes);
}

export function utf8ToBase64Url(input: string): string {
  return utf8ToBase64(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function encodeRfc2047Header(text: string): string {
  if (/^[\x20-\x7E]*$/.test(text)) {
    return text;
  }
  return `=?UTF-8?B?${utf8ToBase64(text)}?=`;
}

function wrapBase64Lines(b64: string, width = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
}

function formatFromHeader(displayName: string, email: string): string {
  const cleanName = displayName.replace(/[\r\n"]/g, '').trim();
  if (!cleanName || cleanName.toLowerCase() === email.toLowerCase()) {
    return email;
  }
  return `${encodeRfc2047Header(cleanName)} <${email}>`;
}

/**
 * Builds an RFC 2822 UTF-8 HTML MIME email message for Gmail API `raw` upload.
 */
export function buildRawMimeEmail(params: {
  fromEmail: string;
  fromName: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  htmlDocument: string;
}): string {
  const headers: string[] = [
    `From: ${formatFromHeader(params.fromName, params.fromEmail)}`,
    `To: ${params.to.join(', ')}`,
  ];

  if (params.cc.length > 0) {
    headers.push(`Cc: ${params.cc.join(', ')}`);
  }
  if (params.bcc.length > 0) {
    headers.push(`Bcc: ${params.bcc.join(', ')}`);
  }

  headers.push(
    `Subject: ${encodeRfc2047Header(params.subject.replace(/[\r\n]+/g, ' '))}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64'
  );

  const encodedBody = wrapBase64Lines(utf8ToBase64(params.htmlDocument));
  return `${headers.join('\r\n')}\r\n\r\n${encodedBody}`;
}
