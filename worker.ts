import type { D1Database, ExecutionContext, Queue, MessageBatch } from "@cloudflare/workers-types";
// @ts-ignore OpenNext generates this entry point during cf:build.
import openNextWorker from "./.open-next/worker.js";
import { deliverNotification, scheduledJobs, type Job, type NotificationConfig } from "./src/lib/background";

import { d1 } from "./src/lib/db";

type Env = { DB: D1Database; NOTIFICATIONS: Queue<Job> } & NotificationConfig;
export default {
  fetch: openNextWorker.fetch,
  async scheduled(_event: unknown, env: Env, context: ExecutionContext) {
    context.waitUntil(scheduledJobs(d1(env.DB)).then(async jobs => {
      if (jobs.length) await env.NOTIFICATIONS.sendBatch(jobs.map(body => ({ body })));
    }));
  },
  async queue(batch: MessageBatch<Job>, env: Env) {
    await Promise.all(batch.messages.map(async message => {
      try { await deliverNotification(message.body, env, d1(env.DB)); message.ack(); }
      catch { message.retry(); }
    }));
  }
};
