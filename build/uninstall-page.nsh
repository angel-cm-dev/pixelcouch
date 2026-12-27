; electron-builder adds the page "Uninstalling" with no place to give it colors: here it gets its own function.
; It is included from customUnWelcomePage in installer.nsh, once the pages of NSIS exist.
!macroundef MUI_UNPAGE_INSTFILES
!macro MUI_UNPAGE_INSTFILES
  !verbose push
  !verbose ${MUI_VERBOSE}
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.pcWork
  !insertmacro MUI_UNPAGE_INIT
  !insertmacro MUI_PAGEDECLARATION_INSTFILES
  !verbose pop
!macroend
