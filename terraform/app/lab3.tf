resource "random_password" "lab3_api_key" {
  length  = 48
  special = false
}
data "archive_file" "lab3" {
  type        = "zip"
  source_dir  = "${path.module}/../../lab3/functions"
  output_path = "${path.module}/lab3-functions.zip"
  excludes    = ["test", "test.js"]
}
resource "aws_sqs_queue" "lab3" {
  name                       = "cloud-labs-sensors"
  visibility_timeout_seconds = 180
  message_retention_seconds  = 86400
  sqs_managed_sse_enabled    = true
}
resource "aws_security_group" "lab3_lambda" {
  name   = "cloud-labs-lab3-lambda"
  vpc_id = aws_vpc.main.id
  egress {
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [aws_vpc.main.cidr_block]
  }
}
data "aws_iam_policy_document" "lab3_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}
resource "aws_iam_role" "lab3" {
  for_each           = toset(["ingest", "process", "history"])
  name               = "cloud-labs-lab3-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.lab3_assume.json
}
resource "aws_iam_role_policy_attachment" "lab3_logs" {
  for_each   = aws_iam_role.lab3
  role       = each.value.name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}
resource "aws_iam_role_policy_attachment" "lab3_vpc" {
  for_each   = toset(["process", "history"])
  role       = aws_iam_role.lab3[each.key].name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}
resource "aws_iam_role_policy" "lab3_sqs" {
  for_each = {
    ingest  = ["sqs:SendMessage"]
    process = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
  }
  role   = aws_iam_role.lab3[each.key].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Action = each.value, Resource = aws_sqs_queue.lab3.arn }] })
}
resource "aws_cloudwatch_log_group" "lab3" {
  for_each          = aws_iam_role.lab3
  name              = "/aws/lambda/cloud-labs-lab3-${each.key}"
  retention_in_days = 7
}
resource "aws_lambda_function" "lab3" {
  for_each                       = aws_iam_role.lab3
  function_name                  = "cloud-labs-lab3-${each.key}"
  role                           = each.value.arn
  runtime                        = "nodejs22.x"
  handler                        = "${each.key}.handler"
  filename                       = data.archive_file.lab3.output_path
  source_code_hash               = data.archive_file.lab3.output_base64sha256
  timeout                        = each.key == "process" ? 30 : 15
  memory_size                    = 256
  environment {
    variables = each.key == "ingest" ? { API_KEY = random_password.lab3_api_key.result, QUEUE_URL = aws_sqs_queue.lab3.url } : merge({ DATABASE_URL = aws_ssm_parameter.database_url.value, NODE_EXTRA_CA_CERTS = "/var/runtime/ca-cert.pem" }, each.key == "history" ? { API_KEY = random_password.lab3_api_key.result } : {})
  }
  dynamic "vpc_config" {
    for_each = each.key == "ingest" ? [] : [1]
    content {
      subnet_ids         = aws_subnet.private[*].id
      security_group_ids = [aws_security_group.lab3_lambda.id]
    }
  }
  depends_on = [aws_iam_role_policy_attachment.lab3_logs, aws_iam_role_policy_attachment.lab3_vpc, aws_iam_role_policy.lab3_sqs, aws_cloudwatch_log_group.lab3]
}
resource "aws_lambda_event_source_mapping" "lab3" {
  event_source_arn        = aws_sqs_queue.lab3.arn
  function_name           = aws_lambda_function.lab3["process"].arn
  batch_size              = 10
  function_response_types = ["ReportBatchItemFailures"]
  scaling_config { maximum_concurrency = 5 }
}
resource "aws_apigatewayv2_api" "lab3" {
  name          = "cloud-labs-sensors"
  protocol_type = "HTTP"
}
resource "aws_apigatewayv2_stage" "lab3" {
  api_id      = aws_apigatewayv2_api.lab3.id
  name        = "$default"
  auto_deploy = true
  default_route_settings {
    throttling_burst_limit = 50
    throttling_rate_limit  = 30
  }
}
resource "aws_apigatewayv2_integration" "lab3" {
  for_each               = toset(["ingest", "history"])
  api_id                 = aws_apigatewayv2_api.lab3.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.lab3[each.key].invoke_arn
  payload_format_version = "2.0"
}
resource "aws_apigatewayv2_route" "lab3" {
  for_each  = { "POST /measurements" = "ingest", "GET /sensors/{sensor_id}/history" = "history" }
  api_id    = aws_apigatewayv2_api.lab3.id
  route_key = each.key
  target    = "integrations/${aws_apigatewayv2_integration.lab3[each.value].id}"
}
resource "aws_lambda_permission" "lab3" {
  for_each      = toset(["ingest", "history"])
  statement_id  = "AllowApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.lab3[each.key].function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.lab3.execution_arn}/*/*"
}
output "lab3_url" { value = aws_apigatewayv2_api.lab3.api_endpoint }
output "lab3_api_key" {
  value     = random_password.lab3_api_key.result
  sensitive = true
}
