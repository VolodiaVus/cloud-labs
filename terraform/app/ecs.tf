resource "aws_ecr_repository" "app" {
  name                 = "cloud-labs-api"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = true
  image_scanning_configuration { scan_on_push = true }
}
resource "terraform_data" "bootstrap_image" {
  triggers_replace = [aws_ecr_repository.app.arn, var.image_tag]
  provisioner "local-exec" {
    command     = "node bootstrap-image.cjs"
    working_dir = path.module
    environment = {
      BOOTSTRAP_REPOSITORY = aws_ecr_repository.app.name
      BOOTSTRAP_IMAGE      = aws_ecr_repository.app.repository_url
      BOOTSTRAP_REGION     = var.region
      BOOTSTRAP_TAG        = var.image_tag
    }
  }
}
resource "aws_cloudwatch_log_group" "app" {
  name              = "/ecs/cloud-labs-api"
  retention_in_days = 7
}
resource "aws_ecs_cluster" "main" {
  name = "cloud-labs"
  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}
resource "aws_iam_role" "execution" {
  name = "cloud-labs-ecs-execution"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}
resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_iam_role_policy" "execution_secrets" {
  role = aws_iam_role.execution.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = ["ssm:GetParameters"], Resource = [aws_ssm_parameter.database_url.arn] }]
  })
}
resource "aws_ecs_task_definition" "app" {
  family                   = "cloud-labs-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.execution.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }
  container_definitions = jsonencode([{
    name         = "app"
    image        = "${aws_ecr_repository.app.repository_url}:${var.image_tag}"
    essential    = true
    portMappings = [{ containerPort = 3000, protocol = "tcp" }]
    environment  = [{ name = "PORT", value = "3000" }]
    secrets      = [{ name = "DATABASE_URL", valueFrom = aws_ssm_parameter.database_url.arn }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.app.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "app"
      }
    }
  }])
  depends_on = [terraform_data.bootstrap_image]
}
resource "aws_ecs_service" "app" {
  name                              = "cloud-labs-api"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.app.arn
  desired_count                     = 1
  launch_type                       = "FARGATE"
  platform_version                  = "1.4.0"
  health_check_grace_period_seconds = 90
  network_configuration {
    subnets          = aws_subnet.public[*].id
    security_groups  = [aws_security_group.app.id]
    assign_public_ip = true
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.app.arn
    container_name   = "app"
    container_port   = 3000
  }
  depends_on = [aws_lb_listener.http, aws_iam_role_policy_attachment.execution, aws_iam_role_policy.execution_secrets]
  # Subsequent image revisions are registered by GitHub Actions.
  lifecycle { ignore_changes = [task_definition, desired_count] }
}
output "ecr_repository_url" { value = aws_ecr_repository.app.repository_url }
