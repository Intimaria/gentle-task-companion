# Frontend por CloudFront (migración desde S3 static website + Cloudflare Flexible).
# Diseño: articles/estado-y-plan-2026-12-14.md, secciones 6 y 7.
# Paso actual (apply A): certificado de ACM y el registro de validación para Cloudflare.
# El sitio actual (S3 website + Cloudflare) sigue igual hasta el cambio de DNS.

resource "aws_acm_certificate" "frontend" {
  count             = var.emulated ? 0 : 1
  provider          = aws.us_east_1
  domain_name       = var.frontend_domain
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# Registro CNAME que hay que cargar en Cloudflare (nube gris) para que ACM emita el certificado.
output "acm_validation_records" {
  value = var.emulated ? [] : [
    for o in aws_acm_certificate.frontend[0].domain_validation_options : {
      name  = o.resource_record_name
      type  = o.resource_record_type
      value = o.resource_record_value
    }
  ]
}
