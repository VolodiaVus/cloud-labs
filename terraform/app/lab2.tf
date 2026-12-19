variable "alert_email" {
  type        = string
  sensitive   = true
  description = "Email for the SNS alarm subscription."
}

resource "aws_appautoscaling_target" "app" {
  max_capacity       = 3
  min_capacity       = 1
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.app.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}
resource "aws_appautoscaling_policy" "requests" {
  name               = "cloud-labs-requests-per-target"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.app.resource_id
  scalable_dimension = aws_appautoscaling_target.app.scalable_dimension
  service_namespace  = aws_appautoscaling_target.app.service_namespace
  target_tracking_scaling_policy_configuration {
    target_value       = 300
    scale_out_cooldown = 60
    scale_in_cooldown  = 120
    disable_scale_in   = true
    predefined_metric_specification {
      predefined_metric_type = "ALBRequestCountPerTarget"
      resource_label         = "${aws_lb.app.arn_suffix}/${aws_lb_target_group.app.arn_suffix}"
    }
  }
}
resource "aws_appautoscaling_policy" "scale_in" {
  name               = "cloud-labs-low-requests-scale-in"
  policy_type        = "StepScaling"
  resource_id        = aws_appautoscaling_target.app.resource_id
  scalable_dimension = aws_appautoscaling_target.app.scalable_dimension
  service_namespace  = aws_appautoscaling_target.app.service_namespace
  step_scaling_policy_configuration {
    adjustment_type         = "ChangeInCapacity"
    cooldown                = 120
    metric_aggregation_type = "Average"
    step_adjustment {
      metric_interval_upper_bound = 0
      scaling_adjustment          = -1
    }
  }
}
resource "aws_cloudwatch_metric_alarm" "low_requests" {
  alarm_name          = "cloud-labs-low-requests"
  alarm_description   = "Reduce ECS capacity after sustained low traffic."
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 2
  datapoints_to_alarm = 2
  metric_name         = "RequestCountPerTarget"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 100
  treat_missing_data  = "breaching"
  dimensions          = { LoadBalancer = aws_lb.app.arn_suffix, TargetGroup = aws_lb_target_group.app.arn_suffix }
  alarm_actions       = [aws_appautoscaling_policy.scale_in.arn]
}
resource "aws_sns_topic" "alerts" { name = "cloud-labs-alerts" }
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}
resource "aws_cloudwatch_metric_alarm" "maximum_tasks" {
  alarm_name          = "cloud-labs-max-tasks"
  alarm_description   = "The ECS service reached its maximum number of running tasks."
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  metric_name         = "RunningTaskCount"
  namespace           = "ECS/ContainerInsights"
  period              = 60
  statistic           = "Maximum"
  threshold           = 3
  treat_missing_data  = "notBreaching"
  dimensions          = { ClusterName = aws_ecs_cluster.main.name, ServiceName = aws_ecs_service.app.name }
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}
resource "aws_cloudwatch_dashboard" "lab2" {
  dashboard_name = "cloud-labs-lab2"
  dashboard_body = jsonencode({ widgets = [
    { type = "metric", x = 0, y = 0, width = 12, height = 6, properties = {
      title   = "ECS tasks: desired and running", region = var.region, period = 60, stat = "Average", view = "timeSeries"
      metrics = [["ECS/ContainerInsights", "DesiredTaskCount", "ClusterName", aws_ecs_cluster.main.name, "ServiceName", aws_ecs_service.app.name], [".", "RunningTaskCount", ".", ".", ".", "."]]
    } },
    { type = "metric", x = 12, y = 0, width = 12, height = 6, properties = {
      title   = "ECS CPU utilization (%)", region = var.region, period = 60, stat = "Average", view = "timeSeries"
      metrics = [["AWS/ECS", "CPUUtilization", "ClusterName", aws_ecs_cluster.main.name, "ServiceName", aws_ecs_service.app.name]]
    } },
    { type = "metric", x = 0, y = 6, width = 12, height = 6, properties = {
      title   = "Requests per minute", region = var.region, period = 60, stat = "Sum", view = "timeSeries"
      metrics = [["AWS/ApplicationELB", "RequestCount", "LoadBalancer", aws_lb.app.arn_suffix]]
    } },
    { type = "metric", x = 12, y = 6, width = 12, height = 6, properties = {
      title   = "Target response time p95 (seconds)", region = var.region, period = 60, stat = "p95", view = "timeSeries"
      metrics = [["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", aws_lb.app.arn_suffix]]
    } },
    { type = "metric", x = 0, y = 12, width = 12, height = 6, properties = {
      title   = "Target 5xx responses", region = var.region, period = 60, stat = "Sum", view = "timeSeries"
      metrics = [["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", aws_lb.app.arn_suffix]]
    } },
    { type = "metric", x = 12, y = 12, width = 12, height = 6, properties = {
      title       = "Requests per target and scaling target", region = var.region, period = 60, stat = "Sum", view = "timeSeries"
      metrics     = [["AWS/ApplicationELB", "RequestCountPerTarget", "LoadBalancer", aws_lb.app.arn_suffix, "TargetGroup", aws_lb_target_group.app.arn_suffix]]
      annotations = { horizontal = [{ label = "Scaling target: 300/min", value = 300, color = "#d62728" }] }
    } }
  ] })
}
output "dashboard_name" { value = aws_cloudwatch_dashboard.lab2.dashboard_name }
