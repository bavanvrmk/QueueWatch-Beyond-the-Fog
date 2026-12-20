import { sample, publish, pilotRoad, epoch } from '../src/pilot.mjs';
let store;
export async function repository() {
  if (store) return store;
  const { DynamoDBClient, PutItemCommand, GetItemCommand } =
    await import('@aws-sdk/client-dynamodb');
  const client = new DynamoDBClient({ maxAttempts: 2 });
  const TableName = process.env.TABLE,
    Key = { corridor: { S: pilotRoad.id } };
  store = {
    async save(row) {
      try {
        await client.send(
          new PutItemCommand({
            TableName,
            Item: {
              ...Key,
              snapshot: { S: JSON.stringify(row) },
              expiresAt: { N: String(row.expiresAt) },
            },
            ConditionExpression: 'attribute_not_exists(expiresAt) OR expiresAt < :expiry',
            ExpressionAttributeValues: { ':expiry': { N: String(row.expiresAt) } },
          }),
        );
      } catch (e) {
        if (e.name !== 'ConditionalCheckFailedException') throw e;
      }
    },
    async read() {
      const result = await client.send(
        new GetItemCommand({ TableName, Key, ConsistentRead: true }),
      );
      return JSON.parse(result.Item?.snapshot?.S ?? 'null');
    },
  };
  return store;
}
export async function collectOnce(db) {
  const data = publish(await sample());
  if (!data) throw Error('Invalid observation');
  await db.save(data);
  return { observedAt: data.observedAt, fixCount: data.fixCount, state: data.state };
}
export async function collect() {
  return collectOnce(await repository());
}
export async function respond(event, db, now = epoch()) {
  const reply = (statusCode, value) => ({
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(value),
  });
  if (
    event?.requestContext?.http?.method !== 'GET' ||
    event.pathParameters?.id !== pilotRoad.id ||
    event.rawQueryString
  )
    return reply(404, { state: 'unknown-route' });
  try {
    const out = publish(await db.read(), Math.max(now, epoch()));
    if (out) return reply(200, out);
  } catch {}
  return reply(503, { state: 'unavailable' });
}
export async function api(event) {
  return respond(event, await repository());
}
