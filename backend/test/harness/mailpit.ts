import { randomBytes } from 'node:crypto';
import { testRunId } from './env';

const MAILPIT_API = 'http://localhost:8025/api/v1';

export interface MailpitAddress {
  Name: string;
  Address: string;
}

export interface MailpitMessage {
  ID: string;
  From: MailpitAddress;
  To: MailpitAddress[];
  Subject: string;
  Text: string;
  HTML: string;
}

/** Mailpit is shared by concurrent runs, so every test sends only to an address of its own. */
export function uniqueRecipient(tag: string): string {
  return `${tag}-${testRunId}-${randomBytes(4).toString('hex')}@example.test`.toLowerCase();
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${MAILPIT_API}${path}`, init);
  if (!res.ok) throw new Error(`Mailpit ${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Full messages sent to `to`. */
export async function messagesTo(to: string): Promise<MailpitMessage[]> {
  const { messages } = await api<{ messages: { ID: string }[] }>(
    `/search?query=${encodeURIComponent(`to:"${to}"`)}`,
  );
  return Promise.all(messages.map(({ ID }) => api<MailpitMessage>(`/message/${ID}`)));
}

/** Mailpit stores a message shortly after SMTP accepted it, so poll. */
export async function waitForMessage(to: string, timeoutMs = 5000): Promise<MailpitMessage> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const [message] = await messagesTo(to);
    if (message) return message;
    if (Date.now() > deadline) throw new Error(`No e-mail to ${to} in Mailpit`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export async function deleteMessagesTo(to: string): Promise<void> {
  const IDs = (await messagesTo(to)).map(({ ID }) => ID);
  if (!IDs.length) return;
  await fetch(`${MAILPIT_API}/messages`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ IDs }),
  });
}
