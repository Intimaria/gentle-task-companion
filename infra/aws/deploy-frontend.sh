#!/usr/bin/env bash
# Despliega el frontend a AWS real: build estático con las variables de `tofu output`,
# subida a S3 e invalidación de CloudFront.
# Requisitos: workspace `real` seleccionado, `backend.real.hcl` inicializado, `real.tfvars`,
# y sesión SSO activa (aws sso login).
# Uso:
#   ./deploy-frontend.sh            # sube sin borrar archivos viejos (seguro para la PWA instalada)
#   ./deploy-frontend.sh --delete   # además borra de S3 lo que ya no está en el build
set -euo pipefail
cd "$(dirname "$0")"

DELETE=""
[ "${1:-}" = "--delete" ] && DELETE="--delete"

[ "$(tofu workspace show)" = "real" ] || { echo "Error: el workspace no es 'real' (tofu workspace select real)"; exit 1; }

BUCKET=$(sed -n 's/^frontend_bucket_name *= *"\(.*\)"/\1/p' real.tfvars)
DIST=$(tofu output -raw frontend_distribution_id)
DOMAIN=$(tofu output -raw frontend_domain)
[ -n "$BUCKET" ] && [ -n "$DIST" ] || { echo "Error: falta frontend_bucket_name en real.tfvars o la distribución"; exit 1; }

echo "== Build (variables de tofu output)"
eval "$(./frontend-env.sh)"
(cd ../../frontend && rm -rf out && NEXT_EXPORT=1 npm run build)

# Chequeo: la URL de retorno de Cognito tiene que haber quedado dentro del build.
grep -rqs "${DOMAIN}/auth/callback/" ../../frontend/out || { echo "Error: el build no tiene la URL de retorno de Cognito"; exit 1; }

echo "== Subida a S3 ${DELETE}"
aws s3 sync ../../frontend/out "s3://${BUCKET}" --only-show-errors ${DELETE}

echo "== Invalidación de CloudFront"
INV=$(aws cloudfront create-invalidation --distribution-id "$DIST" --paths '/*' --query 'Invalidation.Id' --output text)
aws cloudfront wait invalidation-completed --distribution-id "$DIST" --id "$INV"

echo "Listo: https://${DOMAIN}/"
