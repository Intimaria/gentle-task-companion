variable "emulated" {
  description = "true = MiniStack (emulador local); false = AWS real"
  type        = bool
  default     = true
}

variable "region" {
  type    = string
  default = "us-east-1"
}

variable "ministack_endpoint" {
  description = "Endpoint de MiniStack visto por OpenTofu (host)"
  type        = string
  default     = "http://localhost:4566"
}

variable "ministack_internal_endpoint" {
  description = "Endpoint de MiniStack en la red docker (lo usa la Lambda para llegar a DynamoDB/S3)"
  type        = string
  default     = "http://ministack:4566"
}

variable "ministack_public_endpoint" {
  description = "Endpoint que ve el NAVEGADOR (presigned S3, API GW, Cognito)"
  type        = string
  default     = "http://localhost:4566"
}

variable "table_name" {
  type    = string
  default = "gentle"
}

variable "bucket_name" {
  description = "Bucket S3 de media. En AWS real debe ser único globalmente."
  type        = string
  default     = "gentle-media"
}

variable "frontend_bucket_name" {
  description = "Bucket S3 del frontend estático. Debe coincidir con el dominio (patrón S3 website + dominio custom: S3 resuelve el bucket por el Host)."
  type        = string
  default     = "gentle.example.com"
}

variable "frontend_domain" {
  description = "Dominio/subdominio (Cloudflare) desde donde se sirve el frontend."
  type        = string
  default     = "gentle.example.com"
}

variable "api_custom_id" {
  description = "ID fijo del API GW (tag ms-custom-id de MiniStack) para URL determinista"
  type        = string
  default     = "gentleapi"
}

variable "cognito_domain" {
  description = "Dominio fijo del Hosted UI de Cognito → issuer/authority determinista"
  type        = string
  default     = "gentle-app"
}

variable "alert_email" {
  description = "Email que recibe las alertas del budget (AWS Budgets)."
  type        = string
}

variable "budget_limit" {
  description = "Tope mensual del budget de costo, en USD."
  type        = string
  default     = "5"
}

# --- Techo de costo y operación (etapa 1) ---

variable "lambda_reserved_concurrency" {
  description = "Copias simultáneas máximas de la Lambda. -1 = sin reserva (usa el pool de la cuenta). Revisar la cuota de la cuenta antes de fijarla."
  type        = number
  default     = -1
}

variable "api_throttle_rate" {
  description = "Pedidos por segundo sostenidos que acepta la API (por stage)."
  type        = number
  default     = 5
}

# Medido el 2026-12-18: con ráfaga 20, 23 de 40 pedidos simultáneos terminaron en 503 porque la
# cuenta permite 10 ejecuciones concurrentes de Lambda. Con ráfaga 10 el exceso recibe 429 limpio
# en API Gateway y no dispara la alarma de 5xx.
variable "api_throttle_burst" {
  description = "Ráfaga máxima de pedidos que acepta la API. No mayor que la concurrencia de Lambda de la cuenta (10)."
  type        = number
  default     = 10
}

variable "log_retention_days" {
  description = "Días que se guardan los logs de las Lambdas."
  type        = number
  default     = 14
}

variable "anomaly_monitor_arn" {
  description = "ARN del monitor de anomalías por servicio que ya existe en la cuenta (Default-Services-Monitor). Vacío = sin suscripción."
  type        = string
  default     = ""
}
