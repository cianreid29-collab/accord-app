Unicode true
Name "Accord"
OutFile "../../output/APPLICATIONS/Windows/Accord-Installation-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\AccordPiano"
RequestExecutionLevel user
SetCompressor zlib
!include "MUI2.nsh"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"
Section
SetOutPath "$INSTDIR"
File /r "win/*"
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortCut "$SMPROGRAMS\Accord.lnk" "$INSTDIR\Accord.exe"
CreateShortCut "$DESKTOP\Accord.lnk" "$INSTDIR\Accord.exe"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AccordPiano" "DisplayName" "Accord"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AccordPiano" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
!include "remove.nsh"
Delete "$SMPROGRAMS\Accord.lnk"
Delete "$DESKTOP\Accord.lnk"
Delete "$INSTDIR\Uninstall.exe"
RMDir "$INSTDIR"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AccordPiano"
SectionEnd
