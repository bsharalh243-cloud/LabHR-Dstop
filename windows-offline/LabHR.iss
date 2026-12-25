#define AppVersion "1.0.0"

[Setup]
AppId={{AA96C99B-5EDB-4B3A-931C-3184D7B5F8EC}
AppName=LabHR
AppVersion={#AppVersion}
AppPublisher=LabHR
DefaultDirName={localappdata}\Programs\LabHR
DefaultGroupName=LabHR
UninstallDisplayIcon={app}\windows-offline\lab-hr.ico
SetupIconFile=lab-hr.ico
OutputDir=..\release
OutputBaseFilename=LabHR-Setup
PrivilegesRequired=lowest
ArchitecturesInstallIn64BitMode=x64
DisableProgramGroupPage=yes
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\release\LabHR-Windows-Offline\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\LabHR"; Filename: "{app}\windows-offline\launch-hidden.vbs"; IconFilename: "{app}\windows-offline\lab-hr.ico"
Name: "{autodesktop}\LabHR"; Filename: "{app}\windows-offline\launch-hidden.vbs"; IconFilename: "{app}\windows-offline\lab-hr.ico"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional shortcuts:"

[Run]
Filename: "{app}\install.bat"; Description: "Launch LabHR"; Flags: postinstall nowait skipifsilent
