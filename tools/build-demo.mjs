// Generate a single CloudFormation template. No artifact bucket or shared resources.
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { ROADS } from '../src/roads.mjs';
const result = await build({
  entryPoints: ['aws/demo.mjs'],
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  bundle: true,
  minify: true,
  write: false,
  external: ['@aws-sdk/client-dynamodb'],
  plugins: [
    {
      name: 'demo-axis',
      setup(b) {
        b.onLoad({ filter: /[\\/]src[\\/]roads\.mjs$/ }, () => ({
          contents:
            'export const ROADS=' + JSON.stringify(ROADS.filter((r) => r.id === 'mumbai-road')),
        }));
      },
    },
  ],
});
const ref = (Ref) => ({ Ref }),
  attr = (name, key = 'Arn') => ({ 'Fn::GetAtt': [name, key] }),
  sub = (s) => ({ 'Fn::Sub': s });
const resource = (Type, Properties) => ({ Type, Properties });
const disposable = (...args) => ({
  ...resource(...args),
  DeletionPolicy: 'Delete',
  UpdateReplacePolicy: 'Delete',
});
const resources = {
  State: disposable('AWS::DynamoDB::Table', {
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [{ AttributeName: 'sessionId', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'sessionId', KeyType: 'HASH' }],
    TimeToLiveSpecification: { AttributeName: 'purgeAt', Enabled: true },
    SSESpecification: { SSEEnabled: true },
  }),
  Logs: disposable('AWS::Logs::LogGroup', {
    LogGroupName: sub('/aws/lambda/${AWS::StackName}-demo'),
    RetentionInDays: 1,
  }),
  Role: resource('AWS::IAM::Role', {
    AssumeRolePolicyDocument: {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { Service: 'lambda.amazonaws.com' },
          Action: 'sts:AssumeRole',
        },
      ],
    },
    Policies: [
      {
        PolicyName: 'DemoOnly',
        PolicyDocument: {
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Action: ['dynamodb:GetItem', 'dynamodb:PutItem'],
              Resource: attr('State'),
            },
            {
              Effect: 'Allow',
              Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
              Resource: attr('Logs'),
            },
          ],
        },
      },
    ],
  }),
  Demo: resource('AWS::Lambda::Function', {
    FunctionName: sub('${AWS::StackName}-demo'),
    Role: attr('Role'),
    Runtime: 'nodejs22.x',
    Handler: 'index.handler',
    Architectures: ['arm64'],
    Timeout: 5,
    MemorySize: 256,
    Environment: { Variables: { TABLE: ref('State') } },
    Code: { ZipFile: result.outputFiles[0].text },
  }),
  Api: resource('AWS::ApiGatewayV2::Api', { Name: ref('AWS::StackName'), ProtocolType: 'HTTP' }),
  Integration: resource('AWS::ApiGatewayV2::Integration', {
    ApiId: ref('Api'),
    IntegrationType: 'AWS_PROXY',
    IntegrationUri: attr('Demo'),
    PayloadFormatVersion: '2.0',
    TimeoutInMillis: 6000,
  }),
  Stage: resource('AWS::ApiGatewayV2::Stage', {
    ApiId: ref('Api'),
    StageName: 'demo32',
    AutoDeploy: true,
    DefaultRouteSettings: { ThrottlingBurstLimit: 6, ThrottlingRateLimit: 4 },
  }),
};
for (const [method, path] of [
  ['POST', 'vehicles'],
  ['GET', 'awareness'],
]) {
  resources[method + 'Route'] = resource('AWS::ApiGatewayV2::Route', {
    ApiId: ref('Api'),
    RouteKey: method + ' /demo/' + path,
    AuthorizationType: 'AWS_IAM',
    Target: sub('integrations/${Integration}'),
  });
  resources[method + 'Permission'] = resource('AWS::Lambda::Permission', {
    FunctionName: ref('Demo'),
    Action: 'lambda:InvokeFunction',
    Principal: 'apigateway.amazonaws.com',
    SourceArn: sub(
      'arn:${AWS::Partition}:execute-api:${AWS::Region}:${AWS::AccountId}:${Api}/demo32/' +
        method +
        '/demo/' +
        path,
    ),
  });
}
const template = JSON.stringify({
  AWSTemplateFormatVersion: '2010-09-09',
  Description: 'Disposable QueueWatch synthetic telemetry only',
  Resources: resources,
  Outputs: {
    Endpoint: { Value: sub('${Api.ApiEndpoint}/demo32') },
    LogGroup: { Value: ref('Logs') },
  },
});
if (Buffer.byteLength(template) > 51200) throw Error('Template too large for inline upload');
mkdirSync('.aws-sam', { recursive: true });
writeFileSync('.aws-sam/demo32.json', template);
console.log('Inline demo template bytes', Buffer.byteLength(template));
