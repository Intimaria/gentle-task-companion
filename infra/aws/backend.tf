# Estado remoto en S3, con configuración parcial por modo:
#   real:     tofu init -reconfigure -backend-config=backend.real.hcl      (no versionado; plantilla backend.real.hcl.example)
#   emulated: tofu init -reconfigure -backend-config=backend.emulated.hcl  (bucket dentro de MiniStack)
# El bucket real lo crea infra/bootstrap (state.tf).
terraform {
  backend "s3" {}
}
