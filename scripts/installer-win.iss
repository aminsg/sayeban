; Sayeban Windows Setup Installer (Inno Setup 6)
#ifndef MyAppVersion
  #define MyAppVersion "2.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\release\Sayeban-v2.0.0-win32-x64"
#endif

[Setup]
AppId={{8D6E4A21-3C1F-4B9E-A572-7C8E2F41B200}
AppName=Sayeban
AppVersion={#MyAppVersion}
AppPublisher=Sayeban
DefaultDirName={autopf}\Sayeban
DefaultGroupName=Sayeban
AllowNoIcons=yes
OutputBaseFilename=Sayeban-v{#MyAppVersion}-win32-x64-Setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\Sayeban.exe

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional icons:"; Flags: unchecked
Name: "tunshortcut"; Description: "Create Admin TUN shortcut"; GroupDescription: "Additional icons:"

[Dirs]
Name: "{app}\bin"
Name: "{app}\data"
Name: "{app}\logs"
Name: "{app}\resources\rules"
Name: "{app}\resources\seed"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Sayeban"; Filename: "{app}\Sayeban.exe"
Name: "{group}\Sayeban (Admin TUN)"; Filename: "{app}\Run-Admin-TUN.bat"
Name: "{group}\Changelog"; Filename: "{app}\CHANGELOG.md"
Name: "{group}\Uninstall Sayeban"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Sayeban"; Filename: "{app}\Sayeban.exe"; Tasks: desktopicon
Name: "{autodesktop}\Sayeban (Admin TUN)"; Filename: "{app}\Run-Admin-TUN.bat"; Tasks: tunshortcut

[Run]
Filename: "{app}\Sayeban.exe"; Description: "Launch Sayeban"; Flags: nowait postinstall skipifsilent
