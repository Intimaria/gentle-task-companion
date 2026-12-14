# Backend del modo emulado: un bucket dentro de MiniStack. El estado vive y muere con
# MiniStack, igual que los recursos emulados. Nunca toca AWS real.
# Antes del primer init, con MiniStack arriba y el .envrc en modo emulated:
#   aws s3api create-bucket --bucket gentle-tfstate-local
# Uso: tofu init -reconfigure -backend-config=backend.emulated.hcl
bucket                      = "gentle-tfstate-local"
key                         = "infra/aws/terraform.tfstate"
region                      = "us-east-1"
endpoints                   = { s3 = "http://localhost:4566" }
use_path_style              = true
skip_credentials_validation = true
skip_requesting_account_id  = true
skip_metadata_api_check     = true
skip_region_validation      = true
access_key                  = "test"
secret_key                  = "test"
