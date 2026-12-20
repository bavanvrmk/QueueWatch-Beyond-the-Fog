"""Independent role, table and intake. Reuse only the paired HTTPS front door."""
from pathlib import Path


def add_events(resources):
    resources.update({
        "Events": {"Type": "AWS::DynamoDB::Table", "Properties": {
            "BillingMode": "PAY_PER_REQUEST",
            "AttributeDefinitions": [{"AttributeName": "alias", "AttributeType": "S"}],
            "KeySchema": [{"AttributeName": "alias", "KeyType": "HASH"}],
            "TimeToLiveSpecification": {"AttributeName": "expires", "Enabled": True}}},
        "EventRole": {"Type": "AWS::IAM::Role", "Properties": {
            "AssumeRolePolicyDocument": {"Version": "2012-10-17", "Statement": [{
                "Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"},
                "Action": "sts:AssumeRole"}]},
            "Policies": [{"PolicyName": "EventWriteOnly", "PolicyDocument": {
                "Version": "2012-10-17", "Statement": [{
                    "Effect": "Allow", "Action": "dynamodb:PutItem",
                    "Resource": {"Fn::GetAtt": ["Events", "Arn"]}}]}}]}},
        "Intake": {"Type": "AWS::Lambda::Function", "Properties": {
            "Role": {"Fn::GetAtt": ["EventRole", "Arn"]}, "Runtime": "python3.13",
            "Architectures": ["arm64"], "Handler": "index.http", "Timeout": 8, "MemorySize": 256,
            "Environment": {"Variables": {"DEVICE_DIGEST": {"Ref": "DeviceDigest"},
                                           "EVENT_TABLE": {"Ref": "Events"}}},
            "Code": {"ZipFile": Path(__file__).with_name("events.py").read_text(encoding="utf8")}}},
        "EventBackend": {"Type": "AWS::ApiGatewayV2::Integration", "Properties": {
            "ApiId": {"Ref": "Api"}, "IntegrationType": "AWS_PROXY", "PayloadFormatVersion": "2.0",
            "IntegrationUri": {"Fn::GetAtt": ["Intake", "Arn"]}, "TimeoutInMillis": 8500}}
    })
    for verb in ("POST", "DELETE"):
        route = verb + "Events"
        resources[route] = {"Type": "AWS::ApiGatewayV2::Route", "Properties": {
            "ApiId": {"Ref": "Api"}, "RouteKey": verb + " /events",
            "Target": {"Fn::Join": ["/", ["integrations", {"Ref": "EventBackend"}]]}}}
        resources[route + "Permission"] = {"Type": "AWS::Lambda::Permission", "Properties": {
            "FunctionName": {"Ref": "Intake"}, "Action": "lambda:InvokeFunction",
            "Principal": "apigateway.amazonaws.com",
            "SourceArn": {"Fn::Sub": "arn:aws:execute-api:${AWS::Region}:${AWS::AccountId}:${Api}/*/"
                          + verb + "/events"}}}
    resources["Stage"]["DependsOn"] = ["Route", "POSTEvents", "DELETEEvents"]
