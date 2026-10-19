!include "FileFunc.nsh"

!macro customInstall
  ; Force les raccourcis à utiliser le .ico multi-résolution livré dans resources
  Delete "$DESKTOP\StockFlow.lnk"
  Delete "$SMPROGRAMS\StockFlow.lnk"
  CreateShortcut "$DESKTOP\StockFlow.lnk" "$INSTDIR\StockFlow.exe" "" "$INSTDIR\resources\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\StockFlow.lnk" "$INSTDIR\StockFlow.exe" "" "$INSTDIR\resources\icon.ico" 0
  ; Vide le cache d'icônes de l'explorateur pour éviter l'ancienne icône Electron
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
  ; Installation manuelle (pas une mise à jour automatique « --updated ») : repère lu
  ; par StockFlow pour proposer « Reprendre » ou « Repartir de zéro » (docs/adr/0005).
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--updated" $R1
  IfErrors 0 +4
    FileOpen $R2 "$INSTDIR\installed.stamp" w
    FileWrite $R2 "StockFlow"
    FileClose $R2
!macroend
