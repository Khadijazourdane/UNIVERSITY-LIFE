param(
  [Parameter(Mandatory = $true)][uri]$ApiOrigin,
  [string]$FirebaseWebPublicDefines,
  [string]$FirebaseAndroidPublicDefines
)

$ErrorActionPreference = 'Stop'
if (!$ApiOrigin.IsAbsoluteUri -or $ApiOrigin.Scheme -ne 'https' -or $ApiOrigin.AbsolutePath -ne '/' -or
    $ApiOrigin.Query -or $ApiOrigin.Fragment -or $ApiOrigin.UserInfo -or $ApiOrigin.IsLoopback) {
  throw 'Indiquez l’origine HTTPS publique de la passerelle.'
}

$allowed = @('FIREBASE_PROJECT_ID', 'FIREBASE_APP_ID', 'FIREBASE_API_KEY', 'FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_WEB_VAPID_KEY')
foreach ($config in @($FirebaseWebPublicDefines, $FirebaseAndroidPublicDefines)) {
  if (!$config) { continue }
  $parsed = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
  foreach ($property in $parsed.PSObject.Properties) {
    if ($property.Name -cnotin $allowed) { throw 'Le fichier doit contenir uniquement les champs Firebase publics attendus.' }
  }
}
$base = '--dart-define=API_BASE_URL=' + $ApiOrigin.GetLeftPart([UriPartial]::Authority)
$web = @($base)
$android = @($base)
if ($FirebaseWebPublicDefines) { $web += "--dart-define-from-file=$FirebaseWebPublicDefines" }
if ($FirebaseAndroidPublicDefines) { $android += "--dart-define-from-file=$FirebaseAndroidPublicDefines" }

Push-Location (Join-Path $PSScriptRoot '..')
try {
  flutter build web --release @web
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  flutter build apk --release --target-platform android-arm64 --split-per-abi @android
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}
