# Puxa as variaveis de ambiente originais da Vercel para o .env local.
# Uso (na raiz do repo):
#   npm run env:pull                          # Development (padrao, seguro)
#   npm run env:pull -- -Environment preview
#   npm run env:pull -- -Environment production   # pede confirmacao
#   npm run env:pull -- -UrlsLocais              # forca APP_URL/BETTER_AUTH_URL = http://localhost:3000
# Escreve em .env (dotenv dos scripts e o Next leem esse arquivo). Faz backup do .env atual em .env.bak-<data>.
# .env* e .vercel estao no .gitignore: nada disso vai pro git.
param(
  [ValidateSet('development', 'preview', 'production')][string]$Environment = 'development',
  [string]$Project = 'venancor',
  [switch]$UrlsLocais
)

Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
  throw 'Vercel CLI nao encontrada. Instale com: npm i -g vercel'
}

vercel whoami
if ($LASTEXITCODE -ne 0) { throw 'Nao logado na Vercel. Rode: vercel login' }

if (-not (Test-Path '.vercel\project.json')) {
  Write-Host "Linkando este diretorio ao projeto '$Project'..."
  vercel link --yes --project $Project
  if ($LASTEXITCODE -ne 0) { throw "Falha ao linkar. Rode 'vercel link' manualmente e escolha o projeto." }
}

if ($Environment -eq 'production') {
  Write-Warning 'Voce vai trazer segredos de PRODUCAO (banco, Asaas, Meta) para esta maquina.'
  Write-Warning 'Rodar o app local com eles mexe em dados reais.'
  if ((Read-Host 'Digite PRODUCAO para continuar') -ne 'PRODUCAO') { Write-Host 'Cancelado.'; exit 1 }
}

if (Test-Path '.env') {
  $backup = ".env.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
  Copy-Item '.env' $backup
  Write-Host "Backup do .env atual: $backup"
}

vercel env pull .env --environment=$Environment --yes
if ($LASTEXITCODE -ne 0) { throw 'Falha no vercel env pull.' }

$utf8 = New-Object System.Text.UTF8Encoding($false)

if ($UrlsLocais) {
  $texto = [IO.File]::ReadAllText((Resolve-Path '.env'))
  foreach ($chave in 'APP_URL', 'BETTER_AUTH_URL') {
    $texto = [regex]::Replace($texto, "(?m)^$chave=.*$", "$chave=http://localhost:3000")
  }
  [IO.File]::WriteAllText((Resolve-Path '.env'), $texto, $utf8)
  Write-Host 'APP_URL e BETTER_AUTH_URL ajustados para http://localhost:3000.'
}

# Confere o que o .env.example espera (so nomes, nunca valores).
function Ler-Variaveis($arquivo) {
  $mapa = @{}
  foreach ($linha in Get-Content $arquivo) {
    if ($linha -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') {
      $mapa[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
  return $mapa
}
$esperadas = Ler-Variaveis '.env.example'
$puxadas = Ler-Variaveis '.env'
$ausentes = @($esperadas.Keys | Where-Object { -not $puxadas.ContainsKey($_) } | Sort-Object)
$vazias = @($esperadas.Keys | Where-Object { $puxadas.ContainsKey($_) -and $puxadas[$_] -eq '' } | Sort-Object)

Write-Host ''
Write-Host "Pronto: $($puxadas.Count) variaveis em .env (ambiente: $Environment)."
if ($ausentes.Count) { Write-Warning "Faltam na Vercel (existem no .env.example): $($ausentes -join ', ')" }
if ($vazias.Count) {
  Write-Warning "Vazias: $($vazias -join ', ')"
  Write-Host 'Variaveis marcadas como Sensitive na Vercel nao podem ser baixadas e voltam vazias; copie-as do backup/cofre.'
}
if ($Environment -ne 'development' -and -not $UrlsLocais) {
  Write-Host "Dica: para rodar local com esse ambiente, use -UrlsLocais (APP_URL/BETTER_AUTH_URL costumam apontar para o dominio publico)."
}
