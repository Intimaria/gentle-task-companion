# Infraestructura AWS (emulada y real) con OpenTofu

Aprovisiona Gentle Task Companion en dos modos, con **el mismo código** de backend
(Hono) y frontend (Next.js), solo cambia contra qué apunta:

- **Emulado**: MiniStack (compat LocalStack) en un contenedor local. Para desarrollo y
  prueba del IaC sin tocar AWS real.
- **Real**: tu cuenta AWS (`us-east-1` por defecto). Backend serverless
  (Lambda + API GW + DynamoDB + S3 + SQS + Cognito) y frontend estático por
  **S3 static website + Cloudflare**.

Recursos: DynamoDB (tabla única, PITR, SSE) · S3 media (versioning, lifecycle, SSE) ·
S3 frontend (website hosting) · SQS + DLQ · Lambda (backend, rol IAM de mínimo
privilegio) · API Gateway HTTP v2 · Cognito (User Pool + dominio + cliente + grupo) ·
Cloudflare (DNS/HTTPS) · AWS Budgets (tope $5).

---

## ⚠️ Seguridad de credenciales (leer primero)

Hay **dos contextos de credenciales**, no los mezcles:

### Modo emulado (MiniStack)

Se aísla con un **triple candado** para que nada toque AWS real por accidente:

1. `~/.aws` desconectado: `AWS_CONFIG_FILE` y `AWS_SHARED_CREDENTIALS_FILE` apuntan a `/dev/null`.
2. Credenciales dummy `test`/`test` por variables de entorno (MiniStack no las valida).
3. Endpoint forzado a `http://localhost:4566`.

Lo arma el `.envrc` versionado de esta carpeta (direnv). El modo se elige en `.envrc.local`
(no versionado; plantilla `.envrc.local.example`): `GENTLE_MODE=emulated` (default) o `real`.

Además, `versions.tf` con `emulated = true` (default) fuerza los endpoints a localhost y
usa creds dummy, así `tofu` es seguro por config aparte del env.

### Modo real (AWS)

Se usa **IAM Identity Center (SSO)** — credenciales temporales, sin access keys de larga
vida. El perfil `YOUR_AWS_PROFILE` de `~/.aws/config` apunta a SSO (`sso_session`,
role `gentle-deploy`). La infra de SSO se codifica en `../bootstrap/`.

---

## Prerequisitos

- OpenTofu ≥ 1.6 (`tofu`)
- AWS CLI v2
- Node 20 + npm (buildear el bundle de la Lambda y el frontend)
- Solo emulado: Docker (MiniStack; la Lambda corre vía Docker RIE, necesita `/var/run/docker.sock`)
- Solo real: SSO configurado (`../bootstrap/`) y `aws sso login` con el perfil `YOUR_AWS_PROFILE`

---

## Modo emulado (MiniStack)

### Setup (una vez)

```bash
cp .envrc.local.example .envrc.local   # GENTLE_MODE=emulated
direnv allow
```

direnv muestra el modo al entrar a la carpeta (`gentle infra/aws: modo emulated`).
El `.envrc` solo fija credenciales y endpoint: el workspace se elige siempre a mano.

Verificá el aislamiento (debe devolver la cuenta dummy, no una real):

```bash
aws sts get-caller-identity   # → Account: 000000000000
```

### Uso

```bash
# 1) MiniStack
docker run -d --name ministack -p 4566:4566 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  ministackorg/ministack:latest

# 2) build Lambda
cd ../../backend && npm run build:lambda
cd - && rm -f lambda.zip && (cd ../../backend/dist/lambda && zip -qr "$OLDPWD/lambda.zip" .)

# 3) aprovisionar (workspace default, emulated=true por default)
# El estado emulado vive en un bucket dentro de MiniStack (backend.emulated.hcl).
aws s3api create-bucket --bucket gentle-tfstate-local   # una vez por MiniStack nuevo
tofu init -reconfigure -backend-config=backend.emulated.hcl
tofu workspace select default
tofu plan
tofu apply

# 4) smoke
API=$(tofu output -raw api_url)
curl "${API}companion?species=nope"
```

---

## Modo real (AWS `YOUR_AWS_PROFILE`)

### 1. Bootstrap SSO (una vez)

El módulo `../bootstrap/` crea el usuario SSO, el permission set `gentle-deploy` (policy
acotada por servicio, no `AdministratorAccess`) y la asignación a la cuenta. Se aplica
**como admin** (root o un IAM user con `ssoadmin:*`), una sola vez:

```bash
cd ../bootstrap
cp .envrc.local.example .envrc.local   # GENTLE_AWS_PROFILE=<tu-perfil>
direnv allow
tofu init && tofu apply
```

El bootstrap guarda su estado **local** a propósito (también crea el bucket de estado).
Después de cada apply, actualizá el respaldo cifrado con SOPS:
`sops -e --input-type json --output-type json --filename-override terraform.tfstate.sops.json terraform.tfstate > terraform.tfstate.sops.json`.

Después: `aws configure sso` (perfil `YOUR_AWS_PROFILE`) y `aws sso login`.

**Advertencia:** hoy el permission set `gentle-deploy` incluye `sso:*` y `ssoadmin:*` sobre
`*`, así que el usuario de despliegue **sí** puede modificar sus propios permisos. Está
pendiente recortarlo.

### 2. Aprovisionar la app

```bash
cd infra/aws
# .envrc.local: GENTLE_MODE=real y GENTLE_AWS_PROFILE=<tu-perfil>
direnv allow
aws sso login
# Estado remoto en el bucket que crea ../bootstrap (state.tf). Plantilla: backend.real.hcl.example
tofu init -reconfigure -backend-config=backend.real.hcl
tofu workspace select real          # estado separado del emulado
tofu plan  -var-file=real.tfvars
tofu apply -var-file=real.tfvars
```

`real.tfvars` (no versionado) fija `emulated = false`, el email de alerta y los nombres
reales: `frontend_bucket_name`, `frontend_domain`, `bucket_name` y `cognito_domain`.
Sin ellos, OpenTofu usa los defaults y **reemplaza** los buckets y el dominio de Cognito.

El apply es **una sola fase**: las `callback_urls`/`logout_urls` de Cognito derivan del
`var.frontend_domain` (`YOUR_DOMAIN`), no hay placeholder ni two-phase.

### 3. Frontend estático → S3 + Cloudflare

```bash
# env NEXT_PUBLIC_* leídos de `tofu output` (requiere workspace real)
eval "$(./frontend-env.sh)"

# build estático (NEXT_EXPORT=1 → output "export" → out/)
cd ../../frontend && NEXT_EXPORT=1 npm run build

# subir a S3
aws s3 sync out/ s3://YOUR_DOMAIN
```

En Cloudflare (`YOUR_DOMAIN`):

1. **DNS → CNAME**: `gentle` → `YOUR_DOMAIN.s3-website-us-east-1.amazonaws.com`, **Proxied** (nube naranja).
2. **SSL/TLS → modo `Flexible`** (el endpoint de S3 website es solo HTTP).

El bucket se llama `YOUR_DOMAIN` **a propósito**: S3 website resuelve el bucket por el
`Host` header, así que el bucket debe coincidir con el dominio. Con eso no hace falta ninguna
regla de Host/Origin en Cloudflare.

Resultado: `https://YOUR_DOMAIN`.

### Budget

`budget.tf` crea `gentle-monthly`: tope **$5/mes** (COST), con alerta por email al 80%
(ACTUAL) y 100% (FORECASTED). Guarda contra anomalías (Lambda en loop, escrituras
on-demand disparadas), no contra el uso normal (que ronda centavos).

---

## Archivos

| Archivo | Rol |
|---|---|
| `versions.tf` | provider AWS (emulado vs real) + required_providers |
| `variables.tf` | endpoints, nombres, dominio, email de alerta, budget |
| `data.tf` | DynamoDB + S3 media (módulos; PITR/versioning/lifecycle/SSE) |
| `queue.tf` | SQS + DLQ (módulo) |
| `compute.tf` | Lambda + rol IAM de mínimo privilegio (módulo) |
| `auth.tf` | Cognito (pool, dominio, cliente, grupo admin) |
| `apigw.tf` | API Gateway HTTP v2 (recursos crudos) |
| `frontend.tf` | S3 website hosting público + policy (Cloudflare da HTTPS) |
| `budget.tf` | AWS Budgets (`gentle-monthly`, $5) |
| `outputs.tf` | api_url, ids, nombres, frontend_domain, website_endpoint |
| `frontend-env.sh` | emite `NEXT_PUBLIC_*` para el build del frontend |
| `real.tfvars` | valores del deploy real (no versionado) |
| `.envrc` | modos `emulated` / `real` (versionado) |
| `.envrc.local.example` | plantilla del `.envrc.local` (modo y perfil, no versionado) |

`../bootstrap/` (estado local, respaldo cifrado con SOPS): usuario SSO + permission set
`gentle-deploy` + asignación a la cuenta + bucket de estado.
