import { metrics } from './metrics.mjs';
import { createHmac } from 'node:crypto';
import { createDetector } from '../src/braking.mjs';
import { pilotRoad as road, epoch, summarize, publish, combinedScreen } from '../src/pilot.mjs';
import { fresh, feedURLs, readGPS, requestFeed, WINDOW_TTL } from '../src/traffic.mjs';
import { screenEvidence } from '../src/groups.mjs';
import { repository } from './pilot.mjs';

export function screenDrops(active, extraStops) {
  return screenEvidence(active, extraStops, road.id).state;
}

// Poll counters describe new drops. The per-direction breakdown describes
// distinct buses still supporting a drop, including those from earlier polls.
export function directionalEvidence(active, stops) {
  return [1, -1].map((dir) => {
    const tracks = active.filter((t) => t.heading === dir);
    const rapid = tracks.filter((t) => t.drop.end - t.drop.start <= 30).length;
    const { state, group } = screenEvidence(tracks, stops, road.id);
    return { dir, rapid, coarse: tracks.length - rapid, screen: state, group };
  });
}

// A single retry shares the original poll deadline. Never reuse a stale body.
export async function fetchGPS(url, signal, request = fetch) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await request(url, { signal, cache: 'no-store' });
      if (response.ok) return await response.json();
      if (response.status < 500) break;
    } catch {
      if (signal.aborted) break;
    }
  }
  throw Error('GPS unavailable');
}

export async function advance(previous, secret) {
  const start = epoch(),
    rotation = Math.floor(start / 300),
    until = (rotation + 1) * 300;
  const resume = previous?.rotation === rotation && fresh(previous.time, start, 75);
  const old = resume ? previous : {};
  const signal = AbortSignal.timeout(9500);
  const [body, context] = await Promise.all([
    fetchGPS(feedURLs(road).gps, signal),
    old.context?.due > start
      ? old.context
      : requestFeed(road, 'speeds', signal)
          .then((s) => ({
            time: s.time,
            count: s.segments.length,
            due: start + 120,
            stops: [...new Set(s.segments.flatMap((x) => [x.start, x.end]))],
          }))
          .catch(() => ({ due: start + 120, stops: [] })),
  ]);
  const now = epoch();
  if (now >= until) throw Error('Window rotated');
  const salt = createHmac('sha256', secret)
    .update(road.id + '/' + rotation)
    .digest();
  const gps = readGPS(road, body, now, (id) =>
    createHmac('sha256', salt).update(id).digest('hex').slice(0, 32),
  );
  const summary = summarize(gps, now);
  if (fresh(context.time, now, WINDOW_TTL)) {
    summary.updates.speeds = context.time;
    summary.sampleCounts.speeds = context.count ?? null;
  }
  if (old.sourceAt > gps.time) throw Error('Source clock regressed');
  const tracks = new Map(old.tracks ?? []);
  // Only process rejected reports for buses already on this corridor.
  gps.rejected = gps.rejected.filter((x) => tracks.has(x.key));
  let pairs = 0;
  const detect = createDetector(
    {},
    { onPair: () => pairs++, tracks, corridor: road.id, epoch: until },
  );
  const { events, intervals } = detect(road.id, gps, now, until);
  const active = [...tracks.values()].filter(
    (t) => t.drop && t.drop.start >= now - 300 && fresh(t.at, now, 75),
  );
  const stops = fresh(context.time, now, WINDOW_TTL) ? context.stops : null;
  const directions = directionalEvidence(active, stops);
  const evidence = {
    ...events,
    intervals,
    active: active.length,
    screen: combinedScreen(directions),
    directions,
    until: Math.min(until, now + 60, ...active.map((t) => t.at + 75)),
  };
  const snapshot = publish({ ...summary, evidence }, now);
  if (!snapshot) throw Error('Invalid summary');
  return {
    snapshot,
    pairs,
    history: { rotation, time: now, sourceAt: gps.time, tracks: [...tracks], context },
  };
}

const end = () => Date.parse(process.env.STOP_AT + 'Z') / 1000;
export function slots(now, stop) {
  return [0, 15, 30, 45].map((delay) => ({ delay, at: now + delay })).filter((x) => x.at < stop);
}
export async function dispatch() {
  const jobs = slots(epoch(), end());
  if (!jobs.length) return;
  const { SQSClient, SendMessageBatchCommand } = await import('@aws-sdk/client-sqs');
  const out = await new SQSClient({ maxAttempts: 2 }).send(
    new SendMessageBatchCommand({
      QueueUrl: process.env.QUEUE,
      Entries: jobs.map(({ at, delay }) => ({
        Id: String(at),
        MessageBody: String(at),
        DelaySeconds: delay,
      })),
    }),
  );
  if (out.Failed?.length) throw Error('Dispatch incomplete');
}

let key;
async function secret() {
  if (!key) {
    const { SecretsManagerClient, GetSecretValueCommand } =
      await import('@aws-sdk/client-secrets-manager');
    key = (
      await new SecretsManagerClient({ maxAttempts: 2 }).send(
        new GetSecretValueCommand({ SecretId: process.env.SECRET }),
      )
    ).SecretString;
  }
  if (!key) throw Error('Missing key');
  return key;
}

const logCounters = (outcome, snapshot, pairs) =>
  console.log(
    JSON.stringify(metrics(epoch(), snapshot, pairs, outcome, process.env.PILOT_METRICS === 'emf')),
  );
export async function work(event) {
  try {
    await poll(event);
  } catch {
    logCounters('failed');
    throw Error('Pilot poll failed');
  }
}
async function poll(event) {
  const at = Number(event.Records[0].body),
    now = epoch();
  if (!Number.isSafeInteger(at) || !fresh(at, now, 12) || !(now < end()))
    return logCounters('missed');
  const { DynamoDBClient, UpdateItemCommand } = await import('@aws-sdk/client-dynamodb');
  const client = new DynamoDBClient({ maxAttempts: 2 });
  const base = { TableName: process.env.HISTORY, Key: { corridor: { S: road.id } } };
  const slot = { N: String(Math.floor(at / 15)) };
  let prior;
  try {
    const r = await client.send(
      new UpdateItemCommand({
        ...base,
        ReturnValues: 'ALL_OLD',
        UpdateExpression: 'SET pollSlot = :s, leaseUntil = :lock, expiresAt = :ttl',
        ConditionExpression:
          'attribute_not_exists(pollSlot) OR (pollSlot < :s AND leaseUntil <= :now)',
        ExpressionAttributeValues: {
          ':s': slot,
          ':now': { N: String(now) },
          ':lock': { N: String(now + 14) },
          ':ttl': { N: String(now + 300) },
        },
      }),
    );
    prior = JSON.parse(r.Attributes?.history?.S ?? 'null');
  } catch (e) {
    if (e.name === 'ConditionalCheckFailedException') return;
    throw e;
  }
  const { history, snapshot, pairs } = await advance(prior, await secret());
  if (epoch() >= end()) return;
  const serialized = JSON.stringify(history);
  if (Buffer.byteLength(serialized) > 350000) throw Error('History too large');
  await client.send(
    new UpdateItemCommand({
      ...base,
      UpdateExpression: 'SET history = :data, leaseUntil = :free',
      ConditionExpression: 'pollSlot = :s',
      ExpressionAttributeValues: { ':s': slot, ':data': { S: serialized }, ':free': { N: '0' } },
    }),
  );
  await (await repository()).save(snapshot);
  logCounters('success', snapshot, pairs);
}
