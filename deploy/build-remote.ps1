
param(
  [Parameter(Mandatory = $true)][uri]$ApiOrigin,
  [string]$FirebaseWebPublicDefines,
  [string]$FirebaseAndroidPublicDefines,
  [switch]$NoPub
)

$ErrorActionPreference = 'Stop'
if (!$ApiOrigin.IsAbsoluteUri -or $ApiOrigin.Scheme -ne 'https' -or $ApiOrigin.AbsolutePath -ne '/' -or
    $ApiOrigin.Query -or $ApiOrigin.Fragment -or $ApiOrigin.UserInfo -or $ApiOrigin.IsLoopback) {
  throw 'Indiquez l’origine HTTPS publique de la passerelle.'
}

$allowed = @('FIREBASE_PROJECT_ID', 'FIREBASE_APP_ID', 'FIREBASE_API_KEY', 'FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_WEB_VAPID_KEY')
$configurations = @{}
foreach ($config in @($FirebaseWebPublicDefines, $FirebaseAndroidPublicDefines)) {
  if (!$config) { continue }
  $path = (Resolve-Path -LiteralPath $config).Path
  $parsed = Get-Content -LiteralPath $path -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($property in $parsed.PSObject.Properties) {
    if ($property.Name -cnotin $allowed -or $property.Value -isnot [string] -or !$property.Value.Trim()) {
      throw 'Le fichier doit contenir uniquement les champs Firebase publics attendus.'
    }
  }
  foreach ($key in $allowed[0..3]) {
    if (!$parsed.$key) { throw "Paramètre Firebase public manquant : $key" }
  }
  if ($config -eq $FirebaseWebPublicDefines -and !$parsed.FIREBASE_WEB_VAPID_KEY) {
    throw 'La configuration Web doit inclure la clé VAPID publique.'
  }
  $configurations[$config] = @{ Path = $path; Values = $parsed }
}

$base = '--dart-define=API_BASE_URL=' + $ApiOrigin.GetLeftPart([UriPartial]::Authority)
$web = @($base)
$android = @($base)
if ($NoPub) {
  $web += '--no-pub'
  $android += '--no-pub'
}
if ($FirebaseWebPublicDefines) { $web += "--dart-define-from-file=$($configurations[$FirebaseWebPublicDefines].Path)" }
if ($FirebaseAndroidPublicDefines) { $android += "--dart-define-from-file=$($configurations[$FirebaseAndroidPublicDefines].Path)" }

function Invoke-FlutterBuild([string[]]$Arguments) {
  # Flutter utilise aussi stderr pour transmettre ses avertissements.
  $ErrorActionPreference = 'Continue'
  & flutter @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Échec Flutter (code $LASTEXITCODE)." }
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
  Invoke-FlutterBuild (@('build', 'web', '--release', '--no-wasm-dry-run') + $web)
  Copy-Item -LiteralPath 'deploy/gateway/_headers' -Destination 'build/web/_headers'
  if ($FirebaseWebPublicDefines) {
    $values = $configurations[$FirebaseWebPublicDefines].Values
    $workerConfig = [ordered]@{
      projectId = $values.FIREBASE_PROJECT_ID
      appId = $values.FIREBASE_APP_ID
      apiKey = $values.FIREBASE_API_KEY
      messagingSenderId = $values.FIREBASE_MESSAGING_SENDER_ID
    } | ConvertTo-Json -Compress
    $destination = Join-Path (Get-Location) 'build/web/firebase-push-config.js'
    [IO.File]::WriteAllText($destination, "self.universityLifeFirebasePushConfig = $workerConfig;" + [Environment]::NewLine, [Text.UTF8Encoding]::new($false))
  }

  Invoke-FlutterBuild (@('build', 'apk', '--release', '--target-platform', 'android-arm64', '--split-per-abi') + $android)
} finally {
  Pop-Location
}
