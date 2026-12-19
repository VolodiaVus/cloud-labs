resource "aws_db_subnet_group" "main" {
  name       = "cloud-labs-db"
  subnet_ids = aws_subnet.private[*].id
}
resource "aws_db_instance" "main" {
  identifier              = "cloud-labs-postgres"
  engine                  = "postgres"
  instance_class          = "db.t4g.micro"
  allocated_storage       = 20
  storage_type            = "gp3"
  db_name                 = "posts"
  username                = "postsadmin"
  password                = var.db_password
  db_subnet_group_name    = aws_db_subnet_group.main.name
  vpc_security_group_ids  = [aws_security_group.db.id]
  publicly_accessible     = false
  multi_az                = false
  storage_encrypted       = true
  backup_retention_period = 0
  deletion_protection     = false
  skip_final_snapshot     = true
  apply_immediately       = true
}
resource "aws_ssm_parameter" "database_url" {
  name  = "/cloud-labs/database-url"
  type  = "SecureString"
  value = "postgresql://postsadmin:${var.db_password}@${aws_db_instance.main.address}:5432/posts?sslmode=verify-full"
}
