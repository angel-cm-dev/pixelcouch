; Look and words of the installer and the uninstaller. The pictures come from make-installer-art.js.
; electron-builder includes this file by its name. The page to choose the folder is added here and not with
; allowToChangeInstallationDirectory, because that one leaves no way to give it the dark colors.

!define PC_BG "15111F"
!define PC_FIELD "2A2340"
!define PC_TEXT "F4F0FF"
!define PC_SOFT "BDB2DC"
!define MUI_BGCOLOR "${PC_BG}"
!define MUI_TEXTCOLOR "${PC_TEXT}"
!define MUI_INSTFILESPAGE_PROGRESSBAR "smooth"

!ifndef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_GUIINIT pcFrame

  !macro customWelcomePage
    !insertmacro skipPageIfUpdated
    !define MUI_WELCOMEPAGE_TITLE "$(pcHelloTitle)"
    !define MUI_WELCOMEPAGE_TEXT "$(pcHelloText)"
    !insertmacro MUI_PAGE_WELCOME
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW pcMode ; for the page that comes next: for me or for everyone
  !macroend

  !macro customPageAfterChangeDir
    !include StrContains.nsh
    !insertmacro skipPageIfUpdated
    !define MUI_DIRECTORYPAGE_BGCOLOR "${PC_FIELD}"
    !define MUI_DIRECTORYPAGE_TEXTCOLOR "${PC_TEXT}"
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW pcFolder
    !insertmacro MUI_PAGE_DIRECTORY

    ; Always in a folder of its own, also when the player chooses "Documents" or "D:\".
    Function pcOwnFolder
      ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
      ${If} $0 == ""
        StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
      ${EndIf}
    FunctionEnd
    !define MUI_PAGE_CUSTOMFUNCTION_PRE pcOwnFolder
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW pcWork
  !macroend

  !macro customFinishPage
    Function StartApp
      ${If} ${isUpdated}
        StrCpy $1 "--updated"
      ${Else}
        StrCpy $1 ""
      ${EndIf}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd
    !define MUI_FINISHPAGE_TITLE "$(pcDoneTitle)"
    !define MUI_FINISHPAGE_TEXT "$(pcDoneText)"
    !define MUI_FINISHPAGE_BUTTON "$(pcDoneButton)"
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_TEXT "$(pcDoneRun)"
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW pcFinish
    !insertmacro MUI_PAGE_FINISH
  !macroend

  ; PixelCouch updates itself in silence: this card is what the player sees until it opens again.
  !macro customInit
    ${If} ${Silent}
    ${AndIf} ${isForceRun}
      InitPluginsDir
      File "/oname=$PLUGINSDIR\es.bmp" "${BUILD_RESOURCES_DIR}\updating-es.bmp"
      File "/oname=$PLUGINSDIR\en.bmp" "${BUILD_RESOURCES_DIR}\updating-en.bmp"
      System::Call 'user32::GetSystemMetrics(i 0) i .r1'
      System::Call 'user32::GetSystemMetrics(i 1) i .r2'
      IntOp $1 $1 - 460
      IntOp $1 $1 / 2
      IntOp $2 $2 - 250
      IntOp $2 $2 / 2
      System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\$(pcCard).bmp", i 0, i 0, i 0, i 0x10) p .r3'
      System::Call 'user32::DisableProcessWindowsGhosting()'
      System::Call 'user32::CreateWindowEx(i 0x08000088, t "STATIC", t "PixelCouch", i 0x9000000E, i r1, i r2, i 460, i 250, p 0, p 0, p 0, p 0) p .r4'
      SendMessage $4 0x172 0 $3
      System::Call 'user32::UpdateWindow(p r4)'
    ${EndIf}
  !macroend
!else
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.pcFrame

  !macro customUnWelcomePage
    !include uninstall-page.nsh
    !define MUI_WELCOMEPAGE_TITLE "$(pcByeTitle)"
    !define MUI_WELCOMEPAGE_TEXT "$(pcByeText)"
    !insertmacro MUI_UNPAGE_WELCOME
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.pcMode
  !macroend

  !macro customUninstallPage
    !define MUI_FINISHPAGE_TITLE "$(pcGoneTitle)"
    !define MUI_FINISHPAGE_TEXT "$(pcGoneText)"
    !define MUI_FINISHPAGE_BUTTON "$(pcDoneButton)"
  !macroend
!endif

; Labels and boxes keep the colors of Windows unless its theme is taken off them.
!macro pcPaint HANDLE TEXT BACK
  System::Call 'uxtheme::SetWindowTheme(p ${HANDLE}, w " ", w " ")'
  SetCtlColors ${HANDLE} "${TEXT}" "${BACK}"
!macroend

!macro pcGone ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'user32::MoveWindow(p r0, i 0, i 0, i 0, i 0, i 0)'
!macroend

!macro pcFunctions UN
  Function ${UN}pcFrame
    SetCtlColors $HWNDPARENT "" "${PC_BG}"
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)' ; dark title bar
    Push $0
    Push $1
    ${For} $1 1 3
      GetDlgItem $0 $HWNDPARENT $1
      System::Call 'uxtheme::SetWindowTheme(p r0, w "DarkMode_Explorer", p 0)'
      SetCtlColors $0 "" "${PC_BG}"
    ${Next}
    ; Lines and name at the bottom: always painted in light colors, so they get no size.
    !insertmacro pcGone 1028
    !insertmacro pcGone 1256
    !insertmacro pcGone 1035
    !insertmacro pcGone 1036
    !insertmacro pcGone 1045
    Pop $1
    Pop $0
  FunctionEnd

  Function ${UN}pcWork
    SetCtlColors $mui.InstFilesPage "" "${PC_BG}"
    !insertmacro pcPaint $mui.InstFilesPage.Text "${PC_TEXT}" "${PC_BG}"
    SetDetailsPrint none ; no names of files
    SendMessage $mui.InstFilesPage.Text ${WM_SETTEXT} 0 "STR:$(pcWorking)"
    System::Call 'uxtheme::SetWindowTheme(p $mui.InstFilesPage.ProgressBar, w " ", w " ")'
    SendMessage $mui.InstFilesPage.ProgressBar 0x409 0 0xFF6B8F  ; bar and background, as BGR
    SendMessage $mui.InstFilesPage.ProgressBar 0x2001 0 0x40232A
  FunctionEnd

  Function ${UN}pcMode
    SetCtlColors $MultiUser.InstallModePage "" "${PC_BG}"
    !insertmacro pcPaint $MultiUser.InstallModePage.Text "${PC_TEXT}" "${PC_BG}"
    !insertmacro pcPaint $MultiUser.InstallModePage.AllUsers "${PC_TEXT}" "${PC_BG}"
    !insertmacro pcPaint $MultiUser.InstallModePage.CurrentUser "${PC_TEXT}" "${PC_BG}"
    !insertmacro pcPaint $RadioButtonLabel1 "${PC_SOFT}" "${PC_BG}"
  FunctionEnd
!macroend

!macro pcSay NAME EN ES
  LangString ${NAME} ${LANG_ENGLISH} "${EN}"
  LangString ${NAME} ${LANG_SPANISHINTERNATIONAL} "${ES}"
!macroend

!macro customHeader
  !define allowToChangeInstallationDirectory ; shortcuts are treated as before, see installUtil.nsh
  !ifndef BUILD_UNINSTALLER
    !insertmacro pcFunctions ""

    Function pcFolder
      SetCtlColors $mui.DirectoryPage "" "${PC_BG}"
      !insertmacro pcPaint $mui.DirectoryPage.Text "${PC_TEXT}" "${PC_BG}"
      ShowWindow $mui.DirectoryPage.DirectoryBox ${SW_HIDE}
      !insertmacro pcPaint $mui.DirectoryPage.SpaceRequired "${PC_SOFT}" "${PC_BG}"
      !insertmacro pcPaint $mui.DirectoryPage.SpaceAvailable "${PC_SOFT}" "${PC_BG}"
      System::Call 'uxtheme::SetWindowTheme(p $mui.DirectoryPage.BrowseButton, w "DarkMode_Explorer", p 0)'
      SetCtlColors $mui.DirectoryPage.BrowseButton "" "${PC_BG}"
    FunctionEnd

    Function pcFinish
      !insertmacro pcPaint $mui.FinishPage.Run "${PC_TEXT}" "${PC_BG}"
    FunctionEnd
  !else
    !insertmacro pcFunctions "un."
  !endif

  !ifndef BUILD_UNINSTALLER
    !insertmacro pcSay pcHelloTitle "Take a seat" "Ponte cómodo"
    !insertmacro pcSay pcHelloText "PixelCouch ${VERSION} is about to land on your PC: your Super Nintendo library with box art, saves and controller support.$\r$\n$\r$\nIf you already have it, this updates it. Your games, saves and settings stay as they are.$\r$\n$\r$\nPress Next to start." "PixelCouch ${VERSION} está por llegar a tu PC: tu biblioteca de Super Nintendo con carátulas, partidas guardadas y mando.$\r$\n$\r$\nSi ya lo tienes, se actualiza. Tus juegos, partidas y ajustes se quedan como están.$\r$\n$\r$\nPulsa Siguiente para empezar."
    !insertmacro pcSay pcWorking "Moving the couch in front of the TV…" "Poniendo el sofá frente a la tele…"
    !insertmacro pcSay pcDoneTitle "The couch is ready" "El sofá está listo"
    !insertmacro pcSay pcDoneText "PixelCouch is installed. Grab your controller, choose your game folder and play." "PixelCouch ya está instalado. Toma tu mando, elige tu carpeta de juegos y a jugar."
    !insertmacro pcSay pcDoneRun "Open PixelCouch" "Abrir PixelCouch"
    !insertmacro pcSay pcCard "en" "es"
  !else
    !insertmacro pcSay pcByeTitle "Leaving the couch?" "¿Te vas del sofá?"
    !insertmacro pcSay pcByeText "PixelCouch will be removed from this PC.$\r$\n$\r$\nYour games and saves are not deleted: if you come back, everything will be where you left it.$\r$\n$\r$\nPress Next to continue." "PixelCouch se va a quitar de esta PC.$\r$\n$\r$\nTus juegos y tus partidas no se borran: si vuelves, todo estará donde lo dejaste.$\r$\n$\r$\nPulsa Siguiente para continuar."
    !insertmacro pcSay pcWorking "Turning off the TV…" "Apagando la tele…"
    !insertmacro pcSay pcGoneTitle "See you soon" "Hasta la próxima"
    !insertmacro pcSay pcGoneText "PixelCouch is no longer on this PC. The couch will be waiting for you." "PixelCouch ya no está en esta PC. El sofá te estará esperando."
  !endif
  !insertmacro pcSay pcDoneButton "Finish" "Terminar"
!macroend
