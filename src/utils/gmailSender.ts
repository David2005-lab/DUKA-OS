/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client-side Gmail API Mail Dispatch Helper
 * Uses in-memory Google OAuth Bearer token obtained via Firebase Auth popup.
 */

import {
  clearGmailAccessToken,
  firebaseAuth,
  getGmailAccessToken
} from './firebaseSync';

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x4000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
  }
  return btoa(binary);
}

function wrapBase64(b64: string): string {
  return b64.replace(/\s+/g, '').replace(/(.{76})/g, '$1\r\n');
}

function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export interface EmailAttachment {
  filename: string;
  mimeType: string;
  contentBase64: string;
}

function encodeRfc2822Base64Url(params: {
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  body: string;
  replyToEmail?: string;
  attachments?: EmailAttachment[];
}): string {
  const safeName = params.fromName.replace(/[\r\n"]/g, '').trim() || 'Duka OS';
  const safeTo = params.toEmail.replace(/[\r\n]/g, '').trim();
  const safeSubject = params.subject.replace(/[\r\n]/g, ' ').trim();
  const encodedSubject = `=?UTF-8?B?${utf8ToBase64(safeSubject)}?=`;
  const encodedBody = wrapBase64(utf8ToBase64(params.body));

  const headers: string[] = [];
  if (params.fromEmail) {
    headers.push(`From: =?UTF-8?B?${utf8ToBase64(safeName)}?= <${params.fromEmail.replace(/[\r\n<>]/g, '').trim()}>`);
  }
  headers.push(`To: ${safeTo}`);
  if (params.replyToEmail && params.replyToEmail.includes('@')) {
    headers.push(`Reply-To: ${params.replyToEmail.replace(/[\r\n<>]/g, '').trim()}`);
  }
  headers.push(`Subject: ${encodedSubject}`);
  headers.push('MIME-Version: 1.0');

  const validAttachments = (params.attachments || []).filter(
    (att) => att && att.filename && att.contentBase64
  );

  let rawMime = '';
  if (validAttachments.length === 0) {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    headers.push('Content-Transfer-Encoding: base64');
    rawMime = `${headers.join('\r\n')}\r\n\r\n${encodedBody}`;
  } else {
    const boundary = `----=_DukaOS_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

    const parts: string[] = [
      `--${boundary}\r\nContent-Type: text/plain; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${encodedBody}`
    ];

    for (const att of validAttachments) {
      const safeFile = att.filename.replace(/[\r\n"\\]/g, '_');
      const safeMime = (att.mimeType || 'application/pdf').replace(/[\r\n;]/g, '');
      parts.push(
        `--${boundary}\r\nContent-Type: ${safeMime}; name="${safeFile}"\r\nContent-Disposition: attachment; filename="${safeFile}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrapBase64(att.contentBase64)}`
      );
    }

    rawMime = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}\r\n--${boundary}--`;
  }

  return toBase64Url(utf8ToBase64(rawMime));
}

export interface GmailSendRequest {
  toEmail: string;
  subject: string;
  body: string;
  fromName?: string;
  replyToEmail?: string;
  attachments?: EmailAttachment[];
}

export interface GmailSendResult {
  ok: boolean;
  messageId?: string;
  senderEmail?: string;
  needsAuth?: boolean;
  error?: string;
}

export async function sendEmailViaGmailApi(req: GmailSendRequest): Promise<GmailSendResult> {
  const accessToken = getGmailAccessToken();
  const senderEmail = firebaseAuth.currentUser?.email || '';

  if (!accessToken) {
    return {
      ok: false,
      needsAuth: true,
      error: 'Please sign in with Google to authorize Gmail sending.'
    };
  }

  const raw = encodeRfc2822Base64Url({
    fromEmail: senderEmail,
    fromName: req.fromName || 'Duka OS',
    toEmail: req.toEmail,
    subject: req.subject,
    body: req.body,
    replyToEmail: req.replyToEmail,
    attachments: req.attachments
  });

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ raw })
  });

  if (res.status === 401 || res.status === 403) {
    clearGmailAccessToken();
    return {
      ok: false,
      needsAuth: true,
      error: 'Gmail session expired or needs permission. Please click Sign in with Google again.'
    };
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: data?.error?.message || `Gmail send failed (HTTP ${res.status}).`
    };
  }

  return {
    ok: true,
    messageId: data?.id || `gmail-${Date.now()}`,
    senderEmail
  };
}
