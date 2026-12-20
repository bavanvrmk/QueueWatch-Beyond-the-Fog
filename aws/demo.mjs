import { DynamoDBClient, GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { exchange } from '../src/demo-exchange.mjs';

const client = new DynamoDBClient({ region: process.env.AWS_REGION, maxAttempts: 1 });
const TableName = process.env.TABLE;
const store = {
  async get(id) {
    const { Item } = await client.send(
      new GetItemCommand({ TableName, Key: { sessionId: { S: id } }, ConsistentRead: true }),
    );
    return Item && JSON.parse(Item.scenario.S);
  },
  async put(id, item) {
    try {
      await client.send(
        new PutItemCommand({
          TableName,
          Item: {
            sessionId: { S: id },
            sampleMs: { N: String(item.stamp) },
            scenario: { S: JSON.stringify(item) },
            purgeAt: { N: String(Math.ceil((item.stamp + 2000) / 1000)) },
          },
          ConditionExpression: 'attribute_not_exists(sampleMs) OR sampleMs < :stamp',
          ExpressionAttributeValues: { ':stamp': { N: String(item.stamp) } },
        }),
      );
      return true;
    } catch (e) {
      if (e.name === 'ConditionalCheckFailedException') return false;
      throw e;
    }
  },
};
export const handler = exchange(store, Date.now, (metrics) => console.log(JSON.stringify(metrics)));
