#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef RepoRoot
  #define RepoRoot ".."
#endif

[Setup]
AppId={{7B6F5C4A-8D2E-4F19-9A3B-5E2C1D8F4A90}
AppName=PrintLayout Studio
AppVersion={#AppVersion}
AppVerName=PrintLayout Studio {#AppVersion}
AppPublisher=Syed Hamza
AppPublisherURL=https://github.com/Syed-Hamza13/PrintLayout-Studio
AppSupportURL=https://github.com/Syed-Hamza13/PrintLayout-Studio/issues
AppUpdatesURL=https://github.com/Syed-Hamza13/PrintLayout-Studio/releases
DefaultDirName={localappdata}\Programs\PrintLayout Studio
DefaultGroupName=PrintLayout Studio
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
LicenseFile={#RepoRoot}\LICENSE
OutputDir={#RepoRoot}\dist
OutputBaseFilename=PrintLayout-Studio-Setup
SetupIconFile={#RepoRoot}\dist\PrintLayout-Studio-Portable\runtime\app.ico
UninstallDisplayIcon={app}\PrintLayout-Studio.exe
VersionInfoVersion={#AppVersion}.0
VersionInfoCompany=Syed Hamza
VersionInfoProductName=PrintLayout Studio
VersionInfoDescription=PrintLayout Studio Installer (Local PDF N-up & Booklet Imposition)
VersionInfoCopyright=Copyright (c) 2026 Syed Hamza
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
CloseApplicationsFilter=*.exe
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#RepoRoot}\dist\PrintLayout-Studio-Portable\PrintLayout-Studio.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#RepoRoot}\dist\PrintLayout-Studio-Portable\Start PrintLayout Studio.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#RepoRoot}\dist\PrintLayout-Studio-Portable\runtime\*"; DestDir: "{app}\runtime"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\PrintLayout Studio"; Filename: "{app}\PrintLayout-Studio.exe"; IconFilename: "{app}\runtime\app.ico"
Name: "{autodesktop}\PrintLayout Studio"; Filename: "{app}\PrintLayout-Studio.exe"; IconFilename: "{app}\runtime\app.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\PrintLayout-Studio.exe"; Description: "{cm:LaunchProgram,PrintLayout Studio}"; Flags: nowait postinstall skipifsilent
