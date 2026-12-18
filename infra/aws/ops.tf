# Operación mínima en AWS real: avisos por email cuando algo falla o el gasto se dispara.
# En MiniStack no se crea nada de esto (count = 0).

locals {
  ops_enabled = var.emulated ? 0 : 1
}

# Tema SNS (Simple Notification Service): un canal que reenvía cada alarma por email.
# La suscripción por email llega como un mensaje "Confirm subscription" que hay que aceptar una vez.
resource "aws_sns_topic" "alerts" {
  count = local.ops_enabled
  name  = "gentle-alerts"
}

resource "aws_sns_topic_subscription" "alerts_email" {
  count     = local.ops_enabled
  topic_arn = aws_sns_topic.alerts[0].arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# 1. Errores de la Lambda del backend: cualquier error en 5 minutos avisa.
resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  count               = local.ops_enabled
  alarm_name          = "gentle-backend-errors"
  alarm_description   = "La Lambda gentle-backend tuvo errores en los últimos 5 minutos."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = module.backend_lambda.lambda_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts[0].arn]
  ok_actions          = [aws_sns_topic.alerts[0].arn]
}

# 2. Respuestas 5xx de la API: 5 o más en 5 minutos avisa.
resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  count               = local.ops_enabled
  alarm_name          = "gentle-api-5xx"
  alarm_description   = "La API devolvió 5 o más errores 5xx en 5 minutos."
  namespace           = "AWS/ApiGateway"
  metric_name         = "5xx"
  dimensions          = { ApiId = aws_apigatewayv2_api.http.id, Stage = aws_apigatewayv2_stage.default.name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts[0].arn]
  ok_actions          = [aws_sns_topic.alerts[0].arn]
}

# 3. Mensajes en la cola de fallidos (DLQ): cualquiera avisa. Hoy la cola no tiene
# productores; la alarma queda lista por si se empieza a usar (o se borra junto con la cola).
resource "aws_cloudwatch_metric_alarm" "dlq_messages" {
  count               = local.ops_enabled
  alarm_name          = "gentle-dlq-messages"
  alarm_description   = "Hay mensajes en la cola de fallidos de gentle-task-events."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = module.events_queue.dead_letter_queue_name }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts[0].arn]
}

# Cost Anomaly Detection (gratis): detecta gasto fuera de lo habitual por servicio y avisa
# por email una vez por día. Complementa al budget, que mira el total del mes.
resource "aws_ce_anomaly_monitor" "services" {
  count             = local.ops_enabled
  name              = "gentle-services"
  monitor_type      = "DIMENSIONAL"
  monitor_dimension = "SERVICE"
}

resource "aws_ce_anomaly_subscription" "daily_email" {
  count            = local.ops_enabled
  name             = "gentle-anomalies"
  frequency        = "DAILY"
  monitor_arn_list = [aws_ce_anomaly_monitor.services[0].arn]

  subscriber {
    type    = "EMAIL"
    address = var.alert_email
  }

  # Avisar si el impacto de la anomalía es de al menos 1 USD.
  threshold_expression {
    dimension {
      key           = "ANOMALY_TOTAL_IMPACT_ABSOLUTE"
      match_options = ["GREATER_THAN_OR_EQUAL"]
      values        = ["1"]
    }
  }
}
