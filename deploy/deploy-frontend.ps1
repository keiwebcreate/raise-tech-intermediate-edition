<#
.SYNOPSIS
  画面（React）をビルドして、画面用の S3 に送り、CloudFront のキャッシュを消す。

.DESCRIPTION
  1. 画面のビルド（Node 24。MEDIA_BUCKET_ORIGIN を渡して、CSP の S3 の住所をメディア用バケット 1 つに絞る）
  2. 画面用の S3 に送る。--delete は使わない（1 つ前の画面が使うハッシュ付きのファイルを残すため）
       assets/  ：長くキャッシュ（1 年・immutable）
       そのほか ：5 分
       index.html：キャッシュしない（いつも最新の assets を指すため）
  3. CloudFront のキャッシュを消す
  4. .js が text/javascript で置かれたかを確かめる（X-Content-Type-Options: nosniff のため、違うと画面が動かない）

  使い方：pwsh -File deploy\deploy-frontend.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

. "$PSScriptRoot\common.ps1"
$root = Initialize-Deploy

$bucket      = Get-TerraformOutput 'web_bucket'
$mediaOrigin = Get-TerraformOutput 'media_bucket_origin'
$distId      = Get-TerraformOutput 'cloudfront_distribution_id'
$url         = Get-TerraformOutput 'cloudfront_url'
$dist        = Join-Path $root 'frontend\dist'

# Node 24（fnm があれば切り替える）
if (Get-Command fnm -ErrorAction SilentlyContinue) {
    fnm env --shell powershell | Out-String | Invoke-Expression
    fnm use 24
}

Write-Host '== 1/4 画面をビルドする'
Push-Location (Join-Path $root 'frontend')
try {
    npm ci
    $env:MEDIA_BUCKET_ORIGIN = $mediaOrigin
    npm run build
}
finally {
    $env:MEDIA_BUCKET_ORIGIN = $null
    Pop-Location
}

# Windows の「ファイルの種類」の登録によって、.js が text/plain などで置かれることがあるので、
# 大事な種類ははっきり付ける（sync は --content-type を、送るファイルすべてに付ける）
function Send-Files {
    param(
        [string]$Source,
        [string]$Destination,
        [string]$CacheControl,
        [string[]]$Filter,
        [string]$ContentType
    )
    $awsArgs = @('s3', 'sync', $Source, $Destination, '--cache-control', $CacheControl) + $Filter
    if ($ContentType) { $awsArgs += @('--content-type', $ContentType) }
    aws @awsArgs
}

$immutable = 'public,max-age=31536000,immutable'
$short     = 'public,max-age=300'

Write-Host '== 2/4 S3 に送る（--delete なし）'
# assets/：.js・.css は種類をはっきり付け、それ以外（フォントなど）は拡張子から決める
Send-Files "$dist\assets" "s3://$bucket/assets" $immutable @('--exclude', '*', '--include', '*.js') 'text/javascript'
Send-Files "$dist\assets" "s3://$bucket/assets" $immutable @('--exclude', '*', '--include', '*.css') 'text/css'
Send-Files "$dist\assets" "s3://$bucket/assets" $immutable @('--exclude', '*.js', '--exclude', '*.css')
# assets/ と index.html 以外（favicon.svg など）
Send-Files $dist "s3://$bucket" $short @('--exclude', 'assets/*', '--exclude', 'index.html', '--exclude', '*.svg')
Send-Files $dist "s3://$bucket" $short @('--exclude', '*', '--include', '*.svg', '--exclude', 'assets/*') 'image/svg+xml'
# index.html は最後（新しい assets が置かれてから、画面の入口を替える）
aws s3 cp "$dist\index.html" "s3://$bucket/index.html" --cache-control 'no-cache' --content-type 'text/html; charset=utf-8'

Write-Host '== 3/4 CloudFront のキャッシュを消す'
$invalidation = aws cloudfront create-invalidation --distribution-id $distId --paths '/*' --query 'Invalidation.Id' --output text
Write-Host "  invalidation: $invalidation"

Write-Host '== 4/4 .js の Content-Type を確かめる'
$js = Get-ChildItem "$dist\assets" -Filter '*.js' | Select-Object -First 1
if (-not $js) { throw 'dist/assets に .js がありません。ビルドを確かめてください。' }
$type = (aws s3api head-object --bucket $bucket --key "assets/$($js.Name)" --query 'ContentType' --output text).Trim()
if ($type -notmatch '^(text|application)/javascript') {
    throw "assets/$($js.Name) の Content-Type が $type です（text/javascript のはず）。"
}
Write-Host "  assets/$($js.Name) : $type"

Write-Host ''
Write-Host "できました。$url を開いて確かめてください（キャッシュを消すのに 1〜2 分かかることがあります）。"
