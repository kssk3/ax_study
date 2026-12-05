import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { Pool } from "pg";
import { expect, it, vi } from "vitest";
import { FixedAudioAnalyzer, ScriptedCritic } from "../src/adapters/outbound/fake/FakeAdapters.js";
import type { AudioAnalyzer } from "../src/application/ports.js";
import { buildPostgresVoiceMailApp } from "../src/bootstrap/postgresApp.js";

const databaseUrl = process.env.VOICE_MAIL_TEST_DATABASE_URL;
import type { MemoExtraction } from "../src/domain/VoiceMailRun.js";

const fixtureDirectory = join(import.meta.dirname, "../../evaluation/fixtures");

it.skipIf(!databaseUrl).each([
  { storage: "dispatch outcome", legacy: false },
  { storage: "legacy checkpoint", legacy: true },
])("reloads the below-cutoff dispatch across restart from $storage", async ({ legacy }) => {
  const connectionString = databaseUrl!;
  const threadId = `pg-${randomUUID()}`;
  const historyUrl = `/v1/voice-mail/${threadId}/history`;
  const recipientName = `Eval ${threadId}`;
  const recipientEmail = `${threadId}@example.com`;
  const post = {
    method: "POST" as const,
    url: "/v1/voice-mail/process",
    payload: { thread_id: threadId, file_path: "known-recipient.wav" },
  };
  const analyzer = (spokenEmail: string | null): AudioAnalyzer => ({
    async analyze() {
      return {
        transcript: "검토 요청을 회신해 주세요.", recipientName, spokenEmail,
        request: "검토", dueDate: "2026-12-09", subject: "검토 요청", body: "검토 부탁드립니다.",
      };
    },
  });

  const critic = new ScriptedCritic([3, 3, 3]);
  const review = vi.spyOn(critic, "review");
  const first = await buildPostgresVoiceMailApp({ fixtureDirectory, analyzer: analyzer(recipientEmail), critic }, connectionString);
  let original: unknown;
  try {
    const result = await first.inject(post);
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({
      status: "simulated_sent", score: 3, revisionCount: 2, stopReason: null,
      contactChange: { kind: "created", name: recipientName, email: recipientEmail },
    });
    expect(review).toHaveBeenCalledTimes(3);
    original = result.json();
  } finally {
    await first.close();
  }

  if (legacy) {
    const database = new Pool({ connectionString });
    try {
      await database.query("UPDATE voice_mail_simulated_dispatches SET outcome = NULL WHERE thread_id = $1", [threadId]);
    } finally {
      await database.end();
    }
  }

  const replayCritic = new ScriptedCritic([3, 3, 3]);
  const replayReview = vi.spyOn(replayCritic, "review");
  const restarted = await buildPostgresVoiceMailApp({
    fixtureDirectory, analyzer: analyzer(null), critic: replayCritic,
  }, connectionString);
  try {
    const history = await restarted.inject(historyUrl);
    expect(history.statusCode).toBe(200);
    expect(history.json()).toMatchObject({ threadId, result: original, steps: [{ name: "process_audio" },
      { name: "sync_contacts" }, { name: "critique_draft" }, { name: "refine_draft" },
      { name: "critique_draft" }, { name: "refine_draft" }, { name: "critique_draft" }, { name: "send_email" }] });
    expect((await restarted.inject(post)).json()).toEqual(original);
    expect(replayReview).not.toHaveBeenCalled();
    const differentAudio = await restarted.inject({
      ...post, payload: { ...post.payload, file_path: "missing-recipient.wav" },
    });
    expect(differentAudio.statusCode).toBe(409);
    expect(differentAudio.json().error.code).toBe("thread_conflict");
    const later = await restarted.inject({ ...post, payload: { ...post.payload, thread_id: `${threadId}-later` } });
    expect(later.statusCode).toBe(200);
    expect(later.json().contactChange).toEqual({ kind: "matched", name: recipientName, email: recipientEmail });

    const database = new Pool({ connectionString });
    try {
      const { rows } = await database.query(
        "SELECT count(*)::int AS count FROM voice_mail_simulated_dispatches WHERE thread_id = $1", [threadId],
      );
      expect(rows[0]?.count).toBe(1);
    } finally {
      await database.end();
    }
  } finally {
    await restarted.close();
  }
});

it.skipIf(!databaseUrl)("keeps a missing recipient awaiting clarification without a PostgreSQL dispatch", async () => {
  const connectionString = databaseUrl!;
  const threadId = `pg-missing-${randomUUID()}`;
  const app = await buildPostgresVoiceMailApp({
    fixtureDirectory, critic: new ScriptedCritic([3, 3, 3]),
  }, connectionString);
  try {
    const post = await app.inject({
      method: "POST",
      url: "/v1/voice-mail/process",
      payload: { thread_id: threadId, file_path: "missing-recipient.wav" },
    });
    expect(post.statusCode).toBe(200);
    expect(post.json()).toMatchObject({
      status: "needs_input", stopReason: "recipient_missing", recipientEmail: null,
      contactChange: null, score: null, revisionCount: 0,
    });
    const history = await app.inject(`/v1/voice-mail/${threadId}/history`);
    expect(history.json()).toMatchObject({ result: post.json(), steps: [
      { name: "process_audio" }, { name: "reprocess_audio" }, { name: "request_clarification" },
    ] });

    const database = new Pool({ connectionString });
    try {
      const { rows } = await database.query(
        "SELECT count(*)::int AS count FROM voice_mail_simulated_dispatches WHERE thread_id = $1", [threadId],
      );
      expect(rows[0]?.count).toBe(0);
    } finally {
      await database.end();
    }
  } finally {
    await app.close();
  }
});

it.skipIf(!databaseUrl)("recovers the committed dispatch when interrupted before the send checkpoint", async () => {
  const connectionString = databaseUrl!;
  const threadId = `pg-interrupted-${randomUUID()}`;
  const historyUrl = `/v1/voice-mail/${threadId}/history`;
  const post = {
    method: "POST" as const,
    url: "/v1/voice-mail/process",
    payload: { thread_id: threadId, file_path: "known-recipient.wav" },
  };
  const original = {
    recipientName: "First Recipient",
    recipientEmail: "first@example.com",
    subject: "First subject",
    body: "First committed draft.",
  };
  const alternate = {
    recipientName: "Retry Recipient",
    recipientEmail: "retry@example.com",
    subject: "Retry subject",
    body: "Different draft produced on restart.",
  };
  const analyzer = (mail: typeof original): AudioAnalyzer => ({
    async analyze() {
      return {
        ...mail, spokenEmail: mail.recipientEmail, transcript: "Review request",
        request: "Please review", dueDate: "2026-12-09",
      };
    },
  });
  const database = new Pool({ connectionString });
  const readDispatch = async () => (await database.query(
    `SELECT recipient_email AS "recipientEmail", subject, body
     FROM voice_mail_simulated_dispatches WHERE thread_id = $1`, [threadId],
  )).rows;
  try {
    const first = await buildPostgresVoiceMailApp({
      fixtureDirectory,
      analyzer: analyzer(original),
      dispatchLog() { throw new Error("Interrupted after the dispatch INSERT."); },
    }, connectionString);
    try {
      const interrupted = await first.inject(post);
      expect(interrupted.statusCode).toBe(500);
      expect(interrupted.json().error.code).toBe("processing_failed");
    } finally {
      await first.close();
    }

    const committedDraft = await readDispatch();
    expect(committedDraft).toEqual([{
      recipientEmail: original.recipientEmail, subject: original.subject, body: original.body,
    }]);
    const saver = new PostgresSaver(database);
    const checkpoint = await saver.get({ configurable: { thread_id: threadId, checkpoint_ns: "" } });
    expect(checkpoint?.channel_values.run).toMatchObject({ status: "reviewed" });

    const retryAnalyzer = analyzer(alternate);
    const analyzeAgain = vi.spyOn(retryAnalyzer, "analyze");
    const restarted = await buildPostgresVoiceMailApp({ fixtureDirectory, analyzer: retryAnalyzer }, connectionString);
    try {
      const beforeReplay = await restarted.inject(historyUrl);
      const replay = await restarted.inject(post);
      const history = await restarted.inject(historyUrl);
      expect(replay.statusCode).toBe(200);
      expect(history.statusCode).toBe(200);
      expect(history.json().result).toEqual(replay.json());
      expect(await readDispatch()).toEqual(committedDraft);
      expect(replay.json()).toMatchObject({
        ...committedDraft[0], recipientName: original.recipientName, status: "simulated_sent",
      });
      expect(history.json().steps.at(-1)).toEqual({ name: "send_email" });
      expect(beforeReplay.statusCode).toBe(200);
      expect(beforeReplay.json()).toEqual(history.json());
      const conflicting = await restarted.inject({
        ...post, payload: { ...post.payload, file_path: "missing-recipient.wav" },
      });
      expect(conflicting.statusCode).toBe(409);
      expect(analyzeAgain).not.toHaveBeenCalled();
    } finally {
      await restarted.close();
    }
  } finally {
    await database.end();
  }
});

it.skipIf(!databaseUrl)("blocks a legacy dispatch with only a partial checkpoint before replay can replace its history", async () => {
  const connectionString = databaseUrl!;
  const threadId = `pg-legacy-partial-${randomUUID()}`;
  const historyUrl = `/v1/voice-mail/${threadId}/history`;
  const post = {
    method: "POST" as const,
    url: "/v1/voice-mail/process",
    payload: { thread_id: threadId, file_path: "known-recipient.wav" },
  };
  const first = await buildPostgresVoiceMailApp({
    fixtureDirectory,
    dispatchLog() { throw new Error("Interrupted after the dispatch INSERT."); },
  }, connectionString);
  try {
    expect((await first.inject(post)).statusCode).toBe(500);
  } finally {
    await first.close();
  }

  const database = new Pool({ connectionString });
  try {
    const originalDispatch = await database.query(
      "UPDATE voice_mail_simulated_dispatches SET outcome = NULL WHERE thread_id = $1 RETURNING *", [threadId],
    );
    expect(originalDispatch.rows).toEqual([expect.objectContaining({ outcome: null })]);
    const saver = new PostgresSaver(database);
    const config = { configurable: { thread_id: threadId, checkpoint_ns: "" } };
    const before = await saver.getTuple(config);
    expect(before?.checkpoint.channel_values.run).toMatchObject({ status: "reviewed" });

    const retryAnalyzer = new FixedAudioAnalyzer({
      transcript: "Please review", recipientName: null, spokenEmail: null,
      request: "Review the plan", dueDate: null, subject: "Review", body: "Please review the plan.",
    });
    const restarted = await buildPostgresVoiceMailApp({ fixtureDirectory, analyzer: retryAnalyzer }, connectionString);
    try {
      const beforeReplay = await restarted.inject(historyUrl);
      const replay = await restarted.inject(post);
      const afterReplay = await restarted.inject(historyUrl);
      const after = await saver.getTuple(config);
      const dispatch = await database.query(
        "SELECT * FROM voice_mail_simulated_dispatches WHERE thread_id = $1", [threadId],
      );
      expect(dispatch.rows).toEqual(originalDispatch.rows);
      expect({
        initialLookup: beforeReplay.statusCode,
        replay: replay.statusCode,
        replayResult: replay.json().error?.code ?? replay.json().status,
        finalLookup: afterReplay.statusCode,
        analysisCalls: retryAnalyzer.calls.length,
        checkpointUnchanged: after?.checkpoint.id === before?.checkpoint.id,
      }).toEqual({
        initialLookup: 409, replay: 409, replayResult: "thread_conflict", finalLookup: 409,
        analysisCalls: 0, checkpointUnchanged: true,
      });
      expect(after).toEqual(before);
      for (const response of [beforeReplay, replay, afterReplay]) {
        expect(response.json()).toEqual({
          error: { code: "thread_conflict", message: expect.stringContaining("recover") },
        });
      }
      const missing = await restarted.inject(`/v1/voice-mail/${threadId}-missing/history`);
      expect(missing.statusCode).toBe(404);
      expect(missing.json().error.code).toBe("thread_not_found");
    } finally {
      await restarted.close();
    }
  } finally {
    await database.end();
  }
});

it.skipIf(!databaseUrl).each([
  { prior: "held" },
  { prior: "sent with different content" },
])("rejects legacy dispatch history previously completed as $prior", async ({ prior }) => {
  const connectionString = databaseUrl!;
  const threadId = `pg-legacy-inconsistent-${randomUUID()}`;
  const post = {
    method: "POST" as const,
    url: "/v1/voice-mail/process",
    payload: { thread_id: threadId, file_path: "known-recipient.wav" },
  };
  const first = await buildPostgresVoiceMailApp({
    fixtureDirectory,
    ...(prior === "held" ? { analyzer: new FixedAudioAnalyzer({
      transcript: "새 담당자에게 회의 자료 검토를 부탁하세요.", recipientName: "새 담당자", spokenEmail: null,
      request: "회의 자료 검토", dueDate: null, subject: "검토 요청", body: "검토를 부탁드려요.",
    }) } : {}),
  }, connectionString);
  try {
    const completed = await first.inject(post);
    expect(completed.statusCode).toBe(200);
    expect(completed.json().status).toBe(prior === "held" ? "needs_review" : "simulated_sent");
  } finally {
    await first.close();
  }

  const database = new Pool({ connectionString });
  try {
    // For a hold, seed an earlier dispatch. For a send, keep its identity but make the saved body disagree.
    await database.query(
      `INSERT INTO voice_mail_simulated_dispatches (thread_id, dispatch_id, recipient_email, subject, body)
       VALUES ($1, $2, 'legacy@example.com', 'Earlier subject', 'Earlier committed body.')
       ON CONFLICT (thread_id) DO UPDATE SET body = EXCLUDED.body, outcome = NULL`,
      [threadId, `sim-${threadId}`],
    );
  } finally {
    await database.end();
  }

  const restarted = await buildPostgresVoiceMailApp({ fixtureDirectory }, connectionString);
  try {
    const history = await restarted.inject(`/v1/voice-mail/${threadId}/history`);
    const replay = await restarted.inject(post);
    expect([history.statusCode, replay.statusCode]).toEqual([409, 409]);
    expect(history.json().error.code).toBe("thread_conflict");
    expect(replay.json()).toEqual(history.json());
  } finally {
    await restarted.close();
  }
});

it.skipIf(!databaseUrl).each(["awaiting reply", "interrupted reanalysis"] as const)(
  "recovers a question and sends once across PostgreSQL restart after %s", async (scenario) => {
    const connectionString = databaseUrl!;
    const threadId = `pg-clarify-${randomUUID()}`;
    const originalRequest = {
      method: "POST" as const, url: "/v1/voice-mail/process",
      payload: { thread_id: threadId, file_path: "known-recipient.wav" },
    };
    const unclear: MemoExtraction = {
      transcript: "(잡음) 님께 회의 안건 초안을 검토해 달라고 해주세요.",
      recipientName: "다른 사람", spokenEmail: "other@example.org",
      request: "회의 안건 초안 검토", dueDate: "2026-12-09",
      subject: "회의 안건 초안 검토 요청", body: "2026-12-09까지 검토해 주세요.",
      uncertainFields: ["recipient"],
    };
    let secondAnalysisStarted = false;
    const analyze = vi.fn(async (_audio, context) => {
      if (context) secondAnalysisStarted = true;
      return unclear;
    });
    const database = new Pool({ connectionString });
    const readEffects = async () => {
      const { rows } = await database.query<{ dispatches: number; unsafeContacts: number }>(
        `SELECT
          (SELECT count(*)::int FROM voice_mail_simulated_dispatches WHERE thread_id = $1) AS dispatches,
          (SELECT count(*)::int FROM voice_mail_contacts WHERE email = 'other@example.org') AS "unsafeContacts"`,
        [threadId],
      );
      return rows[0];
    };
    const first = await buildPostgresVoiceMailApp({ fixtureDirectory, analyzer: { analyze } }, connectionString);
    let initial: unknown;
    try {
      if (scenario === "interrupted reanalysis") {
        const saveCheckpoint = PostgresSaver.prototype.put;
        const loseCheckpoint = vi.spyOn(PostgresSaver.prototype, "put").mockImplementation(function (
          this: PostgresSaver, ...args
        ) {
          if (secondAnalysisStarted) return Promise.reject(new Error("Stopped before committing reanalysis."));
          return saveCheckpoint.apply(this, args);
        });
        const saveWrites = PostgresSaver.prototype.putWrites;
        const simulateCrash = vi.spyOn(PostgresSaver.prototype, "putWrites").mockImplementation(function (
          this: PostgresSaver, ...args
        ) {
          if (secondAnalysisStarted) return Promise.reject(new Error("Stopped after reserving reanalysis."));
          return saveWrites.apply(this, args);
        });
        try {
          expect((await first.inject(originalRequest)).statusCode).toBe(500);
        } finally {
          simulateCrash.mockRestore();
          loseCheckpoint.mockRestore();
        }
        const checkpoint = await new PostgresSaver(database).get({
          configurable: { thread_id: threadId, checkpoint_ns: "" },
        });
        expect(checkpoint?.channel_values).toMatchObject({
          extraction: unclear, steps: ["process_audio"],
        });
      } else {
        const response = await first.inject(originalRequest);
        expect(response.statusCode).toBe(200);
        initial = response.json();
      }
      expect(secondAnalysisStarted).toBe(true);
      expect(await readEffects()).toEqual({ dispatches: 0, unsafeContacts: 0 });
    } finally {
      await first.close();
    }

    const analyzeAfterRestart = vi.fn(async () => { throw new Error("An expired WAV must never be reopened."); });
    const restarted = await buildPostgresVoiceMailApp({ fixtureDirectory, analyzer: { analyze: analyzeAfterRestart } }, connectionString);
    try {
      const historyUrl = `/v1/voice-mail/${threadId}/history`;
      const pending = (await restarted.inject(historyUrl)).json();
      expect(pending.result).toMatchObject({
        status: "needs_input", transcript: unclear.transcript,
        reprompt: { missing: ["recipient"], attempt: 1, questionId: expect.any(String) },
      });
      if (initial) expect(pending.result).toEqual(initial);
      const correction = { method: "POST" as const, url: `/v1/voice-mail/${threadId}/clarify`, payload: {
        text: "받는 사람은 서지아입니다.", questionId: pending.result.reprompt.questionId,
      } };
      const sent = await restarted.inject(correction);
      expect(sent.statusCode).toBe(200);
      expect(sent.json()).toMatchObject({
        status: "simulated_sent", threadId, recipientName: "서지아", recipientEmail: "jia.seo@example.com",
      });
      expect((await restarted.inject(correction)).json()).toEqual(sent.json());
      expect((await restarted.inject(historyUrl)).json().result).toEqual(sent.json());
      expect((await restarted.inject(originalRequest)).json()).toEqual(sent.json());
      expect(analyzeAfterRestart).not.toHaveBeenCalled();
      expect(await readEffects()).toEqual({ dispatches: 1, unsafeContacts: 0 });
    } finally {
      await restarted.close();
      await database.end();
    }
  },
);
