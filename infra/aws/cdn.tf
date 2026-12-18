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

# --- Apply B: distribución. El DNS todavía apunta al sitio viejo; se prueba la distribución
# directo antes de cambiar el CNAME en Cloudflare. ---

# Espera a que ACM emita el certificado (el CNAME de validación se cargó a mano en Cloudflare).
resource "aws_acm_certificate_validation" "frontend" {
  count           = var.emulated ? 0 : 1
  provider        = aws.us_east_1
  certificate_arn = aws_acm_certificate.frontend[0].arn
}

# OAC (Origin Access Control): CloudFront firma cada pedido a S3; el bucket solo acepta esos.
resource "aws_cloudfront_origin_access_control" "frontend" {
  count                             = var.emulated ? 0 : 1
  name                              = "gentle-frontend"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# El export de Next.js (trailingSlash) genera carpeta/index.html; el origen REST de S3 no
# resuelve carpetas. Esta función agrega index.html antes de ir a S3 (la URL del navegador no cambia).
resource "aws_cloudfront_function" "index_rewrite" {
  count   = var.emulated ? 0 : 1
  name    = "gentle-index-rewrite"
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = <<-JS
    function handler(event) {
      var req = event.request;
      var uri = req.uri;
      if (uri.endsWith('/')) {
        req.uri = uri + 'index.html';
      } else if (uri.lastIndexOf('.') < uri.lastIndexOf('/')) {
        req.uri = uri + '/index.html';
      }
      return req;
    }
  JS
}

data "aws_cloudfront_cache_policy" "optimized" {
  count = var.emulated ? 0 : 1
  name  = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  count = var.emulated ? 0 : 1
  name  = "Managed-CachingDisabled"
}

# HTML y el resto: caché corta en el borde; se invalida en cada despliegue.
resource "aws_cloudfront_cache_policy" "html" {
  count       = var.emulated ? 0 : 1
  name        = "gentle-html"
  min_ttl     = 0
  default_ttl = 300
  max_ttl     = 3600

  parameters_in_cache_key_and_forwarded_to_origin {
    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "none"
    }
    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true
  }
}

locals {
  media_hosts = "https://${var.bucket_name}.s3.${var.region}.amazonaws.com https://${var.bucket_name}.s3.amazonaws.com"
  # Hosts reales de las imágenes (verificados el 2026-12-16).
  animal_hosts = "https://cdn2.thecatapi.com https://*.thedogapi.com https://api.capy.lol"
  # CSP (Content Security Policy): de qué orígenes puede cargar cosas el navegador.
  csp = join("; ", [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: ${local.media_hosts} ${local.animal_hosts}",
    "media-src 'self' blob: ${local.media_hosts}",
    "font-src 'self'",
    "connect-src 'self' ${aws_apigatewayv2_api.http.api_endpoint} https://cognito-idp.${var.region}.amazonaws.com https://${var.cognito_domain}.auth.${var.region}.amazoncognito.com ${local.media_hosts} ${local.animal_hosts}",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ])
}

# Cabeceras de seguridad. La CSP va primero en modo Report-Only: avisa en la consola del
# navegador sin bloquear. Cuando un recorrido completo no muestre avisos, pasa a la cabecera real.
resource "aws_cloudfront_response_headers_policy" "html" {
  count = var.emulated ? 0 : 1
  name  = "gentle-html"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }

  custom_headers_config {
    items {
      header   = "Content-Security-Policy-Report-Only"
      value    = local.csp
      override = true
    }
    items {
      header   = "Permissions-Policy"
      value    = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
      override = true
    }
    items {
      header   = "Cache-Control"
      value    = "no-cache"
      override = true
    }
  }
}

# Igual, pero con caché larga para archivos con hash en el nombre.
resource "aws_cloudfront_response_headers_policy" "static" {
  count = var.emulated ? 0 : 1
  name  = "gentle-static"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }
    content_type_options {
      override = true
    }
  }

  custom_headers_config {
    items {
      header   = "Cache-Control"
      value    = "public, max-age=31536000, immutable"
      override = true
    }
  }
}

resource "aws_cloudfront_distribution" "frontend" {
  count               = var.emulated ? 0 : 1
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  price_class         = "PriceClass_All" # incluye Sudamérica
  default_root_object = "index.html"
  aliases             = [var.frontend_domain]
  comment             = "gentle frontend"

  origin {
    origin_id                = "s3-frontend"
    domain_name              = aws_s3_bucket.frontend[0].bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend[0].id
  }

  default_cache_behavior {
    target_origin_id           = "s3-frontend"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = aws_cloudfront_cache_policy.html[0].id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.html[0].id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.index_rewrite[0].arn
    }
  }

  # Archivos con hash: caché larga en el borde y en el navegador.
  dynamic "ordered_cache_behavior" {
    for_each = ["/_next/static/*", "/workbox-*.js"]
    content {
      path_pattern               = ordered_cache_behavior.value
      target_origin_id           = "s3-frontend"
      viewer_protocol_policy     = "redirect-to-https"
      allowed_methods            = ["GET", "HEAD"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_id            = data.aws_cloudfront_cache_policy.optimized[0].id
      response_headers_policy_id = aws_cloudfront_response_headers_policy.static[0].id
    }
  }

  # Service worker y manifest: nunca viejos (si sw.js queda en caché, la app no se actualiza).
  dynamic "ordered_cache_behavior" {
    for_each = ["/sw.js", "/manifest.json"]
    content {
      path_pattern               = ordered_cache_behavior.value
      target_origin_id           = "s3-frontend"
      viewer_protocol_policy     = "redirect-to-https"
      allowed_methods            = ["GET", "HEAD"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_id            = data.aws_cloudfront_cache_policy.disabled[0].id
      response_headers_policy_id = aws_cloudfront_response_headers_policy.html[0].id
    }
  }

  # Sin s3:ListBucket, un objeto inexistente da 403: los dos van a la página 404 de Next.js.
  custom_error_response {
    error_code            = 403
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 10
  }
  custom_error_response {
    error_code            = 404
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 10
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.frontend[0].certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

output "frontend_distribution_domain" {
  description = "Destino del CNAME del sitio en Cloudflare (nube gris)."
  value       = var.emulated ? "" : aws_cloudfront_distribution.frontend[0].domain_name
}

output "frontend_distribution_id" {
  description = "Para invalidar la caché en cada despliegue."
  value       = var.emulated ? "" : aws_cloudfront_distribution.frontend[0].id
}
