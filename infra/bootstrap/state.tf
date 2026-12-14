# Bucket de estado remoto para infra/aws (backend "s3" con use_lockfile).
# Lo crea el bootstrap, que mantiene su propio estado LOCAL a propósito:
# no puede guardar su estado en un bucket que todavía no existe.
# Respaldo del estado del bootstrap: terraform.tfstate.sops.json (cifrado con SOPS + age).

# data "aws_caller_identity" "current" está declarado en main.tf.
locals {
  # Nombre único por cuenta, sin escribir el ID de cuenta en el código.
  state_bucket = "gentle-tfstate-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket" "tfstate" {
  bucket = local.state_bucket

  # El estado es la única fuente de verdad de lo desplegado: no se borra por accidente.
  lifecycle {
    prevent_destroy = true
  }
}

# Versionado: permite recuperar una versión anterior si un estado queda roto.
resource "aws_s3_bucket_versioning" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "tfstate" {
  bucket                  = aws_s3_bucket.tfstate.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "tfstate" {
  bucket = aws_s3_bucket.tfstate.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Solo HTTPS: rechaza cualquier pedido sin TLS.
resource "aws_s3_bucket_policy" "tfstate" {
  bucket     = aws_s3_bucket.tfstate.id
  depends_on = [aws_s3_bucket_public_access_block.tfstate]

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "DenyInsecureTransport"
        Effect    = "Deny"
        Principal = "*"
        Action    = "s3:*"
        Resource = [
          aws_s3_bucket.tfstate.arn,
          "${aws_s3_bucket.tfstate.arn}/*",
        ]
        Condition = {
          Bool = { "aws:SecureTransport" = "false" }
        }
      }
    ]
  })
}

output "state_bucket" {
  description = "Bucket del backend S3 de infra/aws."
  value       = aws_s3_bucket.tfstate.bucket
}
