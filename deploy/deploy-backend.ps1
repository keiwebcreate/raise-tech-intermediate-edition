<#
.SYNOPSIS
  サーバー（Spring Boot）のイメージを作って ECR に置き、terraform/image.auto.tfvars に digest を書く。

.DESCRIPTION
  1. jar を作る（backend で gradlew bootJar。テストは CI で通っているので流さない）
  2. docker build（linux/amd64。Fargate と同じ x86_64）→ ECR に push
  3. ECR のイメージの digest（sha256:...）を terraform/image.auto.tfvars に書く

  ECR は同じタグを上書きできない（IMMUTABLE）。タグはコミットの短い ID。
  同じコミットのイメージがすでに ECR にあれば、作り直さずその digest を使う（画面だけ直したときなど）。

  このスクリプトは AWS を作ったり変えたりしない。最後に表示する terraform plan -out → apply は、
  ユーザーが内容を見て確かめてから流す。

  使い方：pwsh -File deploy\deploy-backend.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
# 外部のコマンド（git・aws・docker・gradlew・terraform）が失敗したら、ここで止める
$PSNativeCommandUseErrorActionPreference = $true

. "$PSScriptRoot\common.ps1"
$root = Initialize-Deploy

$repoUrl  = Get-TerraformOutput 'ecr_repository_url'
$repoName = Get-TerraformOutput 'ecr_repository_name'
$registry = $repoUrl.Split('/')[0]
$tag      = (git rev-parse --short HEAD).Trim()
$image    = "${repoUrl}:$tag"

# ECR にこのタグのイメージがあるか。あればその digest、なければ $null
function Find-ImageDigest {
    try {
        $digest = aws ecr describe-images --region $script:Region --repository-name $repoName `
            --image-ids "imageTag=$tag" --query 'imageDetails[0].imageDigest' --output text 2>$null
        if ($digest -match '^sha256:[0-9a-f]{64}$') { return $digest }
    }
    catch {
        # ImageNotFoundException（まだ置いていない）。そのまま作る
    }
    return $null
}

$digest = Find-ImageDigest
if ($digest) {
    Write-Host "ECR に $tag のイメージがすでにあります。作り直さず、その digest を使います。"
}
else {
    Write-Host "== 1/3 jar を作る"
    Push-Location (Join-Path $root 'backend')
    try { .\gradlew.bat bootJar --console=plain }
    finally { Pop-Location }

    Write-Host "== 2/3 イメージを作って ECR に置く（$image）"
    docker build --platform linux/amd64 -t $image backend
    # パスワードは引数ではなく、標準入力で渡す
    aws ecr get-login-password --region $script:Region | docker login --username AWS --password-stdin $registry
    docker push $image

    # タグを指定して取る（タグなしで先頭を読むと、別の版を取るおそれがある）
    $digest = Find-ImageDigest
    if (-not $digest) { throw "push したのに、ECR で $tag の digest が読めません。" }
}

Write-Host "== 3/3 terraform/image.auto.tfvars に digest を書く"
Set-Content -Path (Join-Path $root 'terraform\image.auto.tfvars') -Value "image_digest = `"$digest`"" -Encoding utf8NoBOM

Write-Host ''
Write-Host "できました。タグ $tag、digest $digest"
Write-Host 'AWS はまだ変えていません。次は、plan を見てから apply します（ユーザーが確かめてから）：'
Write-Host '  terraform -chdir=terraform plan -out=deploy.tfplan'
