import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createId,
  formatShortTime,
  isValidEmail,
  mergeEmails,
  parseEmailInput,
  validateRecipientGroups,
} from '../email';
import {
  buildPreviewDocumentHtml,
  decodeHtmlEntities,
  escapeHtml,
  extractLinksFromHtml,
  hasMeaningfulContent,
  htmlToPlainTextPreview,
  normalizeUrl,
  plainTextToEmailHtml,
  sanitizeEmailHtml,
  wrapHtmlForEmail,
} from '../html';
import { buildRawMimeEmail, utf8ToBase64, utf8ToBase64Url } from '../mime';

describe('HTML Email Preservation & Sanitization', () => {
  it('preserves multi-paragraph HTML with clickable custom anchor links exactly', () => {
    const input = [
      '<p>Hello,</p>',
      '<p>Please review the following information.</p>',
      '<p><a href="https://example.com">Open Document</a></p>',
      '<p>Thank you.</p>',
    ].join('\n');

    const sanitized = sanitizeEmailHtml(input);
    assert.equal(sanitized, input);

    const links = extractLinksFromHtml(sanitized);
    assert.deepEqual(links, [
      { href: 'https://example.com', text: 'Open Document' },
    ]);

    const wrapped = wrapHtmlForEmail(sanitized);
    assert.ok(wrapped.includes('<a href="https://example.com">Open Document</a>'));
    assert.ok(wrapped.includes('<p>Hello,</p>'));
  });

  it('converts pasted div/b/i/span styles into semantic HTML while keeping hyperlinks', () => {
    const pasted =
      '<div><span style="font-weight: 700;">Important:</span> <span style="font-style: italic; text-decoration: underline;">Review</span> <a href="https://docs.example.com/a?x=1&amp;y=2" style="color:red" onclick="evil()">Spec Sheet</a></div>';

    const sanitized = sanitizeEmailHtml(pasted);
    assert.equal(
      sanitized,
      '<p><strong>Important:</strong> <em><u>Review</u></em> <a href="https://docs.example.com/a?x=1&amp;y=2">Spec Sheet</a></p>'
    );
  });

  it('preserves nested formatting, blockquotes, bullet lists, numbered lists, and line breaks', () => {
    const input =
      '<p>Agenda:<br>Line two</p><ul><li><strong>Item 1</strong></li><li><em>Item 2</em></li></ul><ol><li><u>First</u></li></ol><blockquote>Note</blockquote>';
    const sanitized = sanitizeEmailHtml(input);
    assert.ok(sanitized.includes('Agenda:<br>Line two'));
    assert.ok(
      sanitized.includes('<ul><li><strong>Item 1</strong></li><li><em>Item 2</em></li></ul>')
    );
    assert.ok(sanitized.includes('<ol><li><u>First</u></li></ol>'));
    assert.ok(sanitized.includes('<blockquote>Note</blockquote>'));
  });

  it('strips dangerous scripts and unwraps javascript:/data: links without losing text', () => {
    const unsafe =
      '<p>Click <a href="javascript:alert(1)">Safe Label</a> and <a href="data:text/html,hi">Second Label</a> now</p><script>alert(2)</script>';
    const sanitized = sanitizeEmailHtml(unsafe);
    assert.equal(sanitized, '<p>Click Safe Label and Second Label now</p>');
  });

  it('normalizes URLs and validates protocols', () => {
    assert.equal(normalizeUrl('example.com/docs'), 'https://example.com/docs');
    assert.equal(normalizeUrl('mailto:team@example.com'), 'mailto:team@example.com');
    assert.equal(normalizeUrl('tel:+15551234567'), 'tel:+15551234567');
    assert.equal(normalizeUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
    assert.equal(normalizeUrl('javascript:void(0)'), null);
    assert.equal(normalizeUrl('vbscript:msgbox(1)'), null);
    assert.equal(normalizeUrl(''), null);
  });

  it('converts plain text pastes into paragraphs and clickable links', () => {
    const html = plainTextToEmailHtml(
      'Hello team,\n\nSee https://example.com/report for details.'
    );
    assert.equal(
      html,
      '<p>Hello team,</p>\n<p>See <a href="https://example.com/report">https://example.com/report</a> for details.</p>'
    );
    assert.equal(
      htmlToPlainTextPreview(html),
      'Hello team,\n\nSee https://example.com/report for details.'
    );
  });

  it('extracts multiple hyperlinks with decoded anchor text and handles meaningful content checks', () => {
    const html =
      '<p>Read <a href="https://a.example.com?q=1&amp;b=2">Doc &amp; Spec</a> or email <a href="mailto:help@example.com">Support</a>.</p>';
    assert.deepEqual(extractLinksFromHtml(html), [
      { href: 'https://a.example.com?q=1&b=2', text: 'Doc & Spec' },
      { href: 'mailto:help@example.com', text: 'Support' },
    ]);
    assert.equal(hasMeaningfulContent(html), true);
    assert.equal(hasMeaningfulContent('<p><br></p>   '), false);
    assert.equal(escapeHtml('<a "b">'), '&lt;a &quot;b&quot;&gt;');
    assert.equal(decodeHtmlEntities('Tom &amp; Jerry &#39;26&#39;'), "Tom & Jerry '26'");
  });

  it('builds light and dark preview HTML documents preserving links', () => {
    const body = '<p><a href="https://example.com">Open Document</a></p>';
    const lightDoc = buildPreviewDocumentHtml(body, false);
    const darkDoc = buildPreviewDocumentHtml(body, true);
    assert.ok(lightDoc.includes('#FFFFFF'));
    assert.ok(darkDoc.includes('#131C2B'));
    assert.ok(lightDoc.includes('<a href="https://example.com">Open Document</a>'));
    assert.ok(darkDoc.includes('<a href="https://example.com">Open Document</a>'));
  });
});

describe('Email Validation, Helpers & MIME Encoding', () => {
  it('parses, merges, and deduplicates multiple email recipients case-insensitively', () => {
    const parsed = parseEmailInput(
      'alice@example.com, bob@example.com; Alice@example.com\ncharlie@test.org'
    );
    assert.deepEqual(parsed, [
      'alice@example.com',
      'bob@example.com',
      'charlie@test.org',
    ]);

    const merged = mergeEmails(['Alice@example.com'], ['alice@example.com', 'dave@example.com']);
    assert.deepEqual(merged, ['Alice@example.com', 'dave@example.com']);
  });

  it('validates recipient groups accurately', () => {
    assert.equal(isValidEmail('user@domain.com'), true);
    assert.equal(isValidEmail('bad-email'), false);
    assert.equal(validateRecipientGroups([], [], []).valid, false);
    assert.equal(validateRecipientGroups(['ok@test.com'], ['bad@'], []).valid, false);
    assert.equal(
      validateRecipientGroups(['ok@test.com'], ['cc@test.com'], ['bcc@test.com']).valid,
      true
    );
  });

  it('formats timestamps and generates unique prefixed IDs', () => {
    assert.equal(formatShortTime(Date.now()), 'Just now');
    assert.equal(formatShortTime(Date.now() - 5 * 60_000), '5m ago');
    const id1 = createId('tpl');
    const id2 = createId('tpl');
    assert.ok(id1.startsWith('tpl_'));
    assert.notEqual(id1, id2);
  });

  it('encodes UTF-8 HTML MIME email safely and preserves HTML payload on decode', () => {
    const body =
      '<p>Hello,</p>\n<p><a href="https://example.com">Open Document</a></p>';
    const htmlDoc = wrapHtmlForEmail(body);
    const mime = buildRawMimeEmail({
      fromEmail: 'sender@gmail.com',
      fromName: 'Kireet',
      to: ['to@example.com'],
      cc: ['cc@example.com'],
      bcc: [],
      subject: 'Review — Document',
      htmlDocument: htmlDoc,
    });

    assert.ok(mime.includes('From: Kireet <sender@gmail.com>'));
    assert.ok(mime.includes('To: to@example.com'));
    assert.ok(mime.includes('Cc: cc@example.com'));
    assert.ok(!mime.includes('Bcc:'));
    assert.ok(mime.includes('Content-Type: text/html; charset="UTF-8"'));
    assert.ok(mime.includes('Content-Transfer-Encoding: base64'));

    const [, base64Body] = mime.split('\r\n\r\n');
    const decodedHtml = Buffer.from(base64Body.replace(/\r\n/g, ''), 'base64').toString(
      'utf8'
    );
    assert.ok(decodedHtml.includes('<p>Hello,</p>'));
    assert.ok(decodedHtml.includes('<a href="https://example.com">Open Document</a>'));

    const raw = utf8ToBase64Url(mime);
    assert.ok(!raw.includes('+'));
    assert.ok(!raw.includes('/'));
    assert.ok(!raw.includes('='));
    assert.ok(utf8ToBase64('MailFlow ✓').length > 0);
  });
});
