# 変数（docs/infrastructure.md）。値を変えたいときは terraform.tfvars に書く（Git には入れない）

variable "project_name" {
  description = "名前の頭に付ける言葉。作るものの名前と札（Project）に使う"
  type        = string
  default     = "raisetechtimeline"
}

variable "region" {
  description = "AWS のリージョン。組織の決まりで東京は断られるので、シドニーだけ許す（CloudFront は全世界で、リージョンを選ばない）"
  type        = string
  default     = "ap-southeast-2"

  validation {
    condition     = var.region == "ap-southeast-2"
    error_message = "リージョンは ap-southeast-2（シドニー）だけです。東京は組織の決まりで使えません。"
  }
}

variable "alert_email" {
  description = "アラームの知らせを送るメールアドレス（terraform.tfvars に書く。Git には入れない）"
  type        = string

  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.alert_email))
    error_message = "alert_email はメールアドレスの形にしてください。"
  }
}

variable "create_budget" {
  description = "月の予算（AWS Budgets）を作るか。アカウントにはゼロ支出予算がすでにあり、Budgets が組織の決まりで断られるかも分からないので、既定では作らない"
  type        = bool
  default     = false
}

variable "budget_limit_usd" {
  description = "create_budget が true のときの、月の予算（USD）。AWS Projects の月の上限は 20"
  type        = number
  default     = 20
}

variable "image_digest" {
  description = "ECS で動かすサーバーのイメージの digest（sha256:...）。空のうちは、ECS のタスク定義とサービスを作らない（段階1）。deploy/deploy-backend.ps1 が image.auto.tfvars に書く"
  type        = string
  default     = ""

  validation {
    condition     = var.image_digest == "" || can(regex("^sha256:[0-9a-f]{64}$", var.image_digest))
    error_message = "image_digest は空か、sha256:（小文字の16進数 64 文字）の形にしてください。"
  }
}

variable "task_cpu" {
  description = "Fargate のタスクの CPU（1024 = 1 vCPU）"
  type        = number
  default     = 1024
}

variable "task_memory" {
  description = "Fargate のタスクのメモリ（MiB）"
  type        = number
  default     = 2048
}

variable "db_instance_class" {
  description = "RDS の大きさ"
  type        = string
  default     = "db.t4g.micro"
}
