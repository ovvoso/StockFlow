import { useEffect, useRef } from 'react';
import { normalizeBarcode } from '../../shared/barcode';

// Un scanner « tape » le code très vite (quelques ms entre deux touches) puis Entrée.
// Un humain ne tape pas aussi vite : c'est ce qui distingue un scan d'une saisie.
const MAX_GAP_MS = 50;
const MIN_LENGTH = 4;

const isEditable = (el) => el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** Chiffre d'après la touche physique (indépendant du clavier AZERTY/QWERTY). */
function keyChar(e) {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code || '');
  return m ? m[1] : e.key;
}

/**
 * Capte les scans où que soit le curseur (bouton cliqué, page…), sauf pendant une
 * saisie dans un champ : le scan y arrive alors comme du texte, ce qui est attendu.
 */
export default function useBarcodeScanner(onScan, { enabled = true } = {}) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return undefined;
    let buffer = '';
    let last = 0;

    function handleKeyDown(e) {
      if (isEditable(e.target) || e.ctrlKey || e.altKey || e.metaKey) { buffer = ''; return; }
      const now = performance.now();
      if (now - last > MAX_GAP_MS) buffer = '';
      last = now;

      if (e.key === 'Enter' || e.key === 'Tab') {
        if (buffer.length >= MIN_LENGTH) {
          // Fin d'un scan : Entrée ne doit pas « cliquer » le bouton qui a le focus.
          e.preventDefault();
          e.stopPropagation();
          onScanRef.current(normalizeBarcode(buffer));
        }
        buffer = '';
        return;
      }
      if (e.key.length === 1) buffer += keyChar(e);
    }

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [enabled]);
}
