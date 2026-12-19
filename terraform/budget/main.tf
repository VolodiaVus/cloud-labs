variable "alert_email" {
  description = "Email address that receives budget notifications."
  type        = string
  sensitive   = true
}

variable "monthly_budget_usd" {
  description = "Monthly usage-cost alert threshold in USD."
  type        = number
  default     = 10
}

resource "aws_budgets_budget" "monthly" {
  name         = "cloud-labs-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Monitor resource usage before promotional credits reduce the billed cost.
  cost_types {
    include_credit = false
    include_refund = false
  }

  dynamic "notification" {
    for_each = toset([50, 80, 100])
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.alert_email]
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
