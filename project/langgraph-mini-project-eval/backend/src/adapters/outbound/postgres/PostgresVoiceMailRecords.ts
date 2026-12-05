import type { Pool } from "pg";
import { VoiceMailThreadConflict } from "../../../application/VoiceMailRequests.js";
import type { ContactRepository, DispatchOutcome, MailSender, VoiceMailHistory } from "../../../application/ports.js";
import { Contact } from "../../../domain/Contact.js";
import { EmailAddress } from "../../../domain/EmailAddress.js";

interface ContactRow {
  name: string;
  email: string;
}

interface DispatchRow {
  dispatch_id: string;
  recipient_email: string;
  subject: string;
  body: string;
  outcome: DispatchOutcome | null;
}

export async function setupVoiceMailRecords(database: Pool): Promise<void> {
  await database.query(`
    CREATE TABLE IF NOT EXISTS voice_mail_contacts (
      name_key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS voice_mail_simulated_dispatches (
      thread_id TEXT PRIMARY KEY,
      dispatch_id TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL
    );
    ALTER TABLE voice_mail_simulated_dispatches ADD COLUMN IF NOT EXISTS outcome JSONB;
  `);
}

export class PostgresContactRepository implements ContactRepository {
  constructor(private readonly database: Pool) {}

  async findByName(name: string): Promise<Contact[]> {
    const { rows } = await this.database.query<ContactRow>(
      "SELECT name, email FROM voice_mail_contacts WHERE name_key = $1",
      [Contact.normalizeName(name)],
    );
    return rows.map(toContact);
  }

  async upsert(contact: Contact): Promise<Contact> {
    const { rows } = await this.database.query<ContactRow>(
      `INSERT INTO voice_mail_contacts (name_key, name, email)
       VALUES ($1, $2, $3)
       ON CONFLICT (name_key) DO UPDATE SET name_key = EXCLUDED.name_key
       RETURNING name, email`,
      [contact.key, contact.name, contact.email.value],
    );
    const stored = rows[0];
    if (!stored) throw new Error("Could not read the stored contact.");
    return toContact(stored);
  }
}

function toContact(row: ContactRow): Contact {
  return Contact.create(row.name, EmailAddress.create(row.email));
}

export class PostgresMailSender implements MailSender {
  constructor(
    private readonly database: Pool,
    private readonly log: (line: string) => void = () => {},
  ) {}

  async send(outcome: DispatchOutcome): Promise<DispatchOutcome> {
    const { threadId, dispatchId, recipientEmail, subject, body } = outcome.result;
    // Commit the result with the dispatch, before the graph writes its terminal checkpoint.
    const { rowCount } = await this.database.query(
      `INSERT INTO voice_mail_simulated_dispatches (thread_id, dispatch_id, recipient_email, subject, body, outcome)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (thread_id) DO NOTHING`,
      [threadId, dispatchId, recipientEmail, subject, body, outcome],
    );
    if (rowCount === 1) {
      this.log(`[simulated send] thread_id=${threadId}`);
      return outcome;
    }
    const existing = await this.findDispatch(threadId);
    if (!existing?.outcome) throw new Error("The existing dispatch has no recoverable outcome.");
    return existing.outcome;
  }

  withCheckpointHistory(checkpoints: VoiceMailHistory): VoiceMailHistory {
    return {
      findCompleted: async (threadId) => {
        const dispatch = await this.findDispatch(threadId);
        if (dispatch?.outcome) return dispatch.outcome;

        const completed = await checkpoints.findCompleted(threadId);
        if (!dispatch) return completed;

        const result = completed?.result;
        if (
          result?.status === "sent" &&
          result.threadId === threadId &&
          result.dispatchId === dispatch.dispatch_id &&
          result.recipientEmail === dispatch.recipient_email &&
          result.subject === dispatch.subject &&
          result.body === dispatch.body
        ) {
          return completed;
        }
        throw new VoiceMailThreadConflict("A dispatch exists for this thread, but its original result could not be recovered.");
      },
    };
  }

  private async findDispatch(threadId: string): Promise<DispatchRow | null> {
    const { rows } = await this.database.query<DispatchRow>(
      "SELECT dispatch_id, recipient_email, subject, body, outcome FROM voice_mail_simulated_dispatches WHERE thread_id = $1",
      [threadId],
    );
    return rows[0] ?? null;
  }
}
