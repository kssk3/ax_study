import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { Pool } from "pg";
import {
  PostgresContactRepository, PostgresMailSender, setupVoiceMailRecords,
} from "../adapters/outbound/postgres/PostgresVoiceMailRecords.js";
import { buildVoiceMailApp, demoContact, type VoiceMailAppOptions } from "./httpApp.js";

export async function buildPostgresVoiceMailApp(options: VoiceMailAppOptions, connectionString: string) {
  const pool = new Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  try {
    const checkpointer = new PostgresSaver(pool);
    await checkpointer.setup();
    await setupVoiceMailRecords(pool);
    const contacts = new PostgresContactRepository(pool);
    await contacts.upsert(demoContact);
    const sender = new PostgresMailSender(pool, options.dispatchLog);
    const app = buildVoiceMailApp({
      ...options, checkpointer, contacts, sender,
      createHistory: (checkpoints) => sender.withCheckpointHistory(checkpoints),
    });
    app.addHook("onClose", async () => { await pool.end(); });
    return app;
  } catch (error) {
    await pool.end();
    throw error;
  }
}
