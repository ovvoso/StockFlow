!macro customInstall
  ; Force les raccourcis à utiliser le .ico multi-résolution livré dans resources
  Delete "$DESKTOP\StockFlow.lnk"
  Delete "$SMPROGRAMS\StockFlow.lnk"
  CreateShortcut "$DESKTOP\StockFlow.lnk" "$INSTDIR\StockFlow.exe" "" "$INSTDIR\resources\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\StockFlow.lnk" "$INSTDIR\StockFlow.exe" "" "$INSTDIR\resources\icon.ico" 0
  ; Vide le cache d'icônes de l'explorateur pour éviter l'ancienne icône Electron
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
