; Inno Setup Blueprint for General Physician Clinic Management System (Windows 10/11 64-bit)
; STATUS: Blueprint ready — NOT yet compiled or executed on a target Windows installer build machine.

#define MyAppName "Clinic Management System"
#define MyAppVersion "0.1.0"
#define MyAppPublisher "Clinic Management"
#define MyAppInstallDir "{autopf}\ClinicManagement\app"
#define MyDataRoot "{commonappdata}\ClinicManagement"

[Setup]
AppId={{8F9E2B6C-5D24-4C9A-9D4B-CLINICLOCAL01}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={#MyAppInstallDir}
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=admin
OutputBaseFilename=ClinicManagement-Setup-{#MyAppVersion}-x64
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\..\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\next.config.ts"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\.next\*"; DestDir: "{app}\.next"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\..\database\sqlserver\*"; DestDir: "{app}\database\sqlserver"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\..\deploy\windows\*"; DestDir: "{app}\deploy\windows"; Flags: ignoreversion recursesubdirs createallsubdirs

[Dirs]
; Separate persistent patient data directories — NEVER marked with uninsdelete* flags.
Name: "{#MyDataRoot}\data"; Permissions: system-full admins-full
Name: "{#MyDataRoot}\attachments"; Permissions: system-full admins-full
Name: "{#MyDataRoot}\backups"; Permissions: system-full admins-full
Name: "{#MyDataRoot}\logs"; Permissions: system-full admins-full
Name: "{#MyDataRoot}\config"; Permissions: system-full admins-full

[Run]
Filename: "powershell.exe"; Parameters: "-ExecutionPolicy Bypass -File ""{app}\deploy\windows\install-clinic.ps1"" -InstallDir ""{app}"" -DataRoot ""{#MyDataRoot}"""; StatusMsg: "Preparing local clinic directories and permissions..."; Flags: runhidden

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-ExecutionPolicy Bypass -File ""{app}\deploy\windows\stop-clinic.ps1"" -DataRoot ""{#MyDataRoot}"""; Flags: runhidden; RunOnceId: "StopClinicApp"
; IMPORTANT: Uninstall NEVER deletes {commonappdata}\ClinicManagement (patient records & backups preserved).
