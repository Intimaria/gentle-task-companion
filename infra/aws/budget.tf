# Budget de costo: tope mensual + alertas por email. Guarda contra anomalías
# (Lambda en loop, escrituras on-demand disparadas, transfer inesperada), no contra
# el uso normal, que para esta app ronda centavos por mes.

resource "aws_budgets_budget" "monthly" {
  name         = "gentle-monthly"
  budget_type  = "COST"
  limit_amount = var.budget_limit
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Aviso temprano: al gastar el 80% ($4) de lo permitido.
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  # Aviso antes de pasarse: si el forecast del mes supera el 100% ($5).
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}

# --- Acción automática: cortar escrituras si el gasto real llega al 100% del budget ---
# Los avisos por email no frenan un abuso: llegan horas tarde y nadie actúa de noche.
# Al 100% del gasto REAL, AWS Budgets adjunta una política de denegación al rol de la Lambda:
# la app sigue respondiendo y leyendo, pero deja de escribir en DynamoDB y S3.
# Para volver a la normalidad: desadjuntar "gentle-spend-stop" del rol de la Lambda a mano.
# Ojo: los datos de facturación llegan con demora (horas), así que no es instantáneo; el
# throttling y la concurrencia reservada son la primera barrera.

resource "aws_iam_policy" "spend_stop" {
  count       = var.emulated ? 0 : 1
  name        = "gentle-spend-stop"
  description = "Denegación que aplica AWS Budgets al pasar el tope: corta escrituras de la app."
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "DenyWrites"
        Effect   = "Deny"
        Action   = ["dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:BatchWriteItem", "s3:PutObject"]
        Resource = "*"
      }
    ]
  })
}

# Rol que asume AWS Budgets para adjuntar (o desadjuntar) esa política al rol de la Lambda, y nada más.
resource "aws_iam_role" "budgets_action" {
  count = var.emulated ? 0 : 1
  name  = "gentle-budgets-action"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Principal = { Service = "budgets.amazonaws.com" }
        Action    = "sts:AssumeRole"
      }
    ]
  })
}

resource "aws_iam_role_policy" "budgets_action" {
  count = var.emulated ? 0 : 1
  name  = "attach-spend-stop"
  role  = aws_iam_role.budgets_action[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Action    = ["iam:AttachRolePolicy", "iam:DetachRolePolicy"]
        Resource  = module.backend_lambda.lambda_role_arn
        Condition = { ArnEquals = { "iam:PolicyARN" = aws_iam_policy.spend_stop[0].arn } }
      }
    ]
  })
}

resource "aws_budgets_budget_action" "spend_stop" {
  count              = var.emulated ? 0 : 1
  budget_name        = aws_budgets_budget.monthly.name
  action_type        = "APPLY_IAM_POLICY"
  approval_model     = "AUTOMATIC"
  notification_type  = "ACTUAL"
  execution_role_arn = aws_iam_role.budgets_action[0].arn

  action_threshold {
    action_threshold_type  = "PERCENTAGE"
    action_threshold_value = 100
  }

  definition {
    iam_action_definition {
      policy_arn = aws_iam_policy.spend_stop[0].arn
      roles      = [module.backend_lambda.lambda_role_name]
    }
  }

  subscriber {
    address           = var.alert_email
    subscription_type = "EMAIL"
  }
}
