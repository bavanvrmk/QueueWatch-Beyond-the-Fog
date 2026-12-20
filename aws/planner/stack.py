"""Render a standalone CloudFormation template without a staging bucket."""
import json
from pathlib import Path

from handler import MODEL, REGION
from event_stack import add_events

resources = {
    "Role": {"Type": "AWS::IAM::Role", "Properties": {
        "AssumeRolePolicyDocument": {"Version": "2012-10-17", "Statement": [{
            "Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"},
            "Action": "sts:AssumeRole"}]},
        "Policies": [{"PolicyName": "MumbaiReviewOnly", "PolicyDocument": {
            "Version": "2012-10-17", "Statement": [
                {"Effect": "Allow", "Action": "bedrock-mantle:CreateInference",
                 "Resource": {"Fn::Sub": "arn:aws:bedrock-mantle:" + REGION + ":${AWS::AccountId}:project/default"},
                 "Condition": {"StringEquals": {"bedrock-mantle:Model": MODEL}}},
                {"Effect": "Allow", "Action": "dynamodb:UpdateItem",
                  "Resource": {"Fn::GetAtt": ["Budget", "Arn"]}}
            ]}}]}},
    "Planner": {"Type": "AWS::Lambda::Function", "Properties": {
        "Role": {"Fn::GetAtt": ["Role", "Arn"]}, "Runtime": "python3.13",
        "Architectures": ["arm64"], "Handler": "index.http", "Timeout": 10, "MemorySize": 256,
        "Environment": {"Variables": {"DEVICE_DIGEST": {"Ref": "DeviceDigest"},
                                       "BUDGET_TABLE": {"Ref": "Budget"}}},
        "Code": {"ZipFile": Path(__file__).with_name("handler.py").read_text(encoding="utf8")}
    }}
}

resources.update({
    "Budget": {"Type": "AWS::DynamoDB::Table", "Properties": {
        "BillingMode": "PAY_PER_REQUEST",
        "AttributeDefinitions": [{"AttributeName": "slot", "AttributeType": "S"}],
        "KeySchema": [{"AttributeName": "slot", "KeyType": "HASH"}]}},
    "Api": {"Type": "AWS::ApiGatewayV2::Api", "Properties": {
        "Name": "queuewatch-parked", "ProtocolType": "HTTP"}},
    "Backend": {"Type": "AWS::ApiGatewayV2::Integration", "Properties": {
        "ApiId": {"Ref": "Api"}, "IntegrationType": "AWS_PROXY", "PayloadFormatVersion": "2.0",
        "IntegrationUri": {"Fn::GetAtt": ["Planner", "Arn"]}, "TimeoutInMillis": 10500}},
    "Route": {"Type": "AWS::ApiGatewayV2::Route", "Properties": {
        "ApiId": {"Ref": "Api"}, "RouteKey": "POST /review",
        "Target": {"Fn::Join": ["/", ["integrations", {"Ref": "Backend"}]]}}},
    "Stage": {"Type": "AWS::ApiGatewayV2::Stage", "DependsOn": "Route", "Properties": {
        "ApiId": {"Ref": "Api"}, "StageName": "$default", "AutoDeploy": True,
        "DefaultRouteSettings": {"ThrottlingRateLimit": 0.2, "ThrottlingBurstLimit": 2}}},
    "Permission": {"Type": "AWS::Lambda::Permission", "Properties": {
        "FunctionName": {"Ref": "Planner"}, "Action": "lambda:InvokeFunction",
        "Principal": "apigateway.amazonaws.com",
        "SourceArn": {"Fn::Sub": "arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${Api}/*/POST/review"}}}
})
add_events(resources)
print(json.dumps({"Resources": resources,
    "Parameters": {"DeviceDigest": {"Type": "String", "Default": "0" * 64,
        "AllowedPattern": "[a-f0-9]{64}", "NoEcho": True}},
    "Outputs": {"ApiId": {"Value": {"Ref": "Api"}}}}))
