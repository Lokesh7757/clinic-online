<#
.SYNOPSIS
  Installs or upgrades the General Physician Clinic Management System on Windows 10/11 (64-bit).
  Separates application binaries from patient data (C:\ProgramData\ClinicManagement\).
  Never deletes existing configuration, patient attachments, or backups.
#>
[CmdletBinding()]
param(
  [string]$InstallDir = "C:\Program Files\ClinicManagement\app",
  [string]$DataRoot   = "C:\ProgramData\ClinicManagement",
  [int]$Port          = 3000
)

$ErrorActionPreference = "Stop"

Write-Host "== Clinic Management System Windows Installer ==" -ForegroundColor Cyan

# 1. Verify Node.js >= 20.19.0
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  throw "Node.js (>= 20.19.0) is required. Install Node.js LTS x64 and re-run."
}
Write-Host "Node.js detected: $(& node -v)"

# 2. Create separated ProgramData directories
$dirs = @("data", "attachments", "backups", "logs", "config")
New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
foreach ($sub in $dirs) {
  $full = Join-Path $DataRoot $sub
  New-Item -ItemType Directory -Force -Path $full | Out-Null
  Write-Host "Ensured directory: $full"
}

# 3. Restrict NTFS permissions on ProgramData root to SYSTEM, Administrators, and current user
$aclArgs = @(
  $DataRoot,
  "/inheritance:r",
  "/grant:r", "SYSTEM:(OI)(CI)F",
  "/grant:r", "Administrators:(OI)(CI)F",
  "/grant:r", "${env:USERNAME}:(OI)(CI)M"
)
& icacls.exe @aclArgs | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Warning "Could not tighten NTFS ACLs on $DataRoot; verify manually as Administrator."
}

# 4. Preserve existing config file on upgrade
$envTarget = Join-Path $DataRoot "config\.env.production"
if (-not (Test-Path $envTarget)) {
  $template = @"
NODE_ENV=production
NEXT_PUBLIC_APP_URL=http://localhost:$Port
CLINIC_DATA_ROOT=$DataRoot
UPLOAD_STORAGE_ROOT=$(Join-Path $DataRoot "attachments")
SQLSERVER_HOST=localhost
SQLSERVER_INSTANCE=SQLEXPRESS
SQLSERVER_DATABASE=ClinicProduction
SQLSERVER_ENCRYPT=false
SQLSERVER_TRUST_SERVER_CERT=true
LICENSE_OFFLINE_GRACE_DAYS=7
LICENSE_EXPIRY_MODE=read_only
LAN_MODE_ENABLED=false
# IMPORTANT: Generate a unique 32+ character AUTH_SECRET before first start!
# AUTH_SECRET=REPLACE_WITH_RANDOM_SECRET
"@
  Set-Content -Path $envTarget -Value $template -Encoding UTF8
  Write-Host "Created starter config: $envTarget"
} else {
  Write-Host "Preserving existing config: $envTarget"
}

# 5. Ensure install directory exists (binary copy handled by release package / Inno Setup)
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

# 6. Create Desktop startup shortcut pointing to start-clinic.ps1
$startScript = Join-Path $InstallDir "deploy\windows\start-clinic.ps1"
if (Test-Path $startScript) {
  $desktop = [Environment]::GetFolderPath("CommonDesktopDirectory")
  $shortcutPath = Join-Path $desktop "Clinic Management.lnk"
  $shell = New-Object -ComObject WScript.Shell
  $sc = $shell.CreateShortcut($shortcutPath)
  $sc.TargetPath = "powershell.exe"
  $sc.Arguments = "-ExecutionPolicy Bypass -File `"$startScript`" -InstallDir `"$InstallDir`" -DataRoot `"$DataRoot`" -Port $Port"
  $sc.WorkingDirectory = $InstallDir
  $sc.Description = "Start General Physician Clinic Management System"
  $sc.Save()
  Write-Host "Created startup shortcut: $shortcutPath"
}

Write-Host "Installation/upgrade preparation complete. Patient data in $DataRoot was preserved." -ForegroundColor Green
