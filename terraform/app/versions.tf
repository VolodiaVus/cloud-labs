terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = { source = "hashicorp/archive", version = "~> 2.0" }
    random  = { source = "hashicorp/random", version = "~> 3.0" }
  }
}

provider "aws" {
  region = var.region
}

data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}
data "aws_availability_zones" "available" { state = "available" }

variable "region" {
  type    = string
  default = "eu-north-1"
}
variable "db_password" {
  type      = string
  sensitive = true
  validation {
    condition     = can(regex("^[A-Za-z0-9]{20,64}$", var.db_password))
    error_message = "Use 20–64 letters and digits for the database password."
  }
}
variable "image_tag" {
  type        = string
  default     = "bootstrap"
  description = "Initial image tag built by Terraform. GitHub Actions replaces it on later deployments."
}
