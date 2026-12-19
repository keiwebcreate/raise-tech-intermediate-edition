# deploy-backend.ps1 と deploy-frontend.ps1 が読み込む、共通の部品。単独では流さない。
# 決まり（docs/operations.md 7章）：
#   - デプロイは、変更のない main（origin/main と同じ）でだけ流す。流した版がどのコミットかを、はっきりさせるため
#   - AWS はシドニー（ap-southeast-2）だけ
#   - 秘密の値は扱わない（表示・引数・ファイルに出さない）
#   - AWS を作る・変える（terraform apply）はしない。ユーザーが plan を見て確かめてから流す

$script:Region = 'ap-southeast-2'

# 流す前の確かめ。リポジトリの一番上に移って、その場所を返す
function Initialize-Deploy {
    $root = (git rev-parse --show-toplevel).Trim()
    Set-Location $root

    # 1. AWS のリージョン（設定と環境変数）
    try { $configured = "$(aws configure get region)".Trim() } catch { $configured = '' }
    if ($configured -ne $script:Region) {
        throw "AWS のリージョンが「$configured」です。$($script:Region)（シドニー）にしてください（aws configure set region $($script:Region)）。"
    }
    foreach ($name in 'AWS_REGION', 'AWS_DEFAULT_REGION') {
        $value = [Environment]::GetEnvironmentVariable($name)
        if ($value -and $value -ne $script:Region) {
            throw "環境変数 $name が $value です。$($script:Region)（シドニー）にするか、消してください。"
        }
    }

    # 2. 変更のない main で、origin/main と同じか
    $branch = (git rev-parse --abbrev-ref HEAD).Trim()
    if ($branch -ne 'main') {
        throw "今のブランチは $branch です。デプロイは main でだけ流します（git checkout main）。"
    }
    if (git status --porcelain) {
        throw '手元に変更があります。デプロイは変更のない main でだけ流します（コミットするか、変更を片付けてください）。'
    }
    git fetch origin main --quiet
    if ((git rev-parse HEAD).Trim() -ne (git rev-parse origin/main).Trim()) {
        throw 'main が origin/main と違います（git pull --ff-only で最新にしてください）。'
    }

    return $root
}

# terraform の出力を文字列で読む（terraform apply の段階1が終わっていないと、ここで止まる）
function Get-TerraformOutput([string]$Name) {
    $value = (terraform -chdir=terraform output -raw $Name)
    if (-not $value) {
        throw "terraform の出力 $Name が読めません。先に terraform apply（段階1）を終えてください。"
    }
    return $value.Trim()
}
