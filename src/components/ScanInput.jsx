import React, { useEffect, useRef } from 'react';
import useBarcodeScanner from '../hooks/useBarcodeScanner';
import { normalizeBarcode } from '../../shared/barcode';

const TYPING = 'input, textarea, select';

/**
 * Champ « Scanner un code-barres » d'un formulaire (vente, achat) : le scan est
 * capté même si le curseur est ailleurs, et le curseur y revient après un clic
 * sur un bouton du même formulaire.
 */
export default function ScanInput({ onScan, placeholder = 'Scanner un code-barres…', className = 'barcode-scan-input' }) {
  const ref = useRef(null);
  useBarcodeScanner(onScan);

  useEffect(() => {
    ref.current?.focus();
    function refocus(e) {
      const scope = ref.current?.closest('.modal') || document.body;
      if (!scope.contains(e.target) || e.target.closest(TYPING)) return;
      setTimeout(() => {
        // Le clic a pu ouvrir une autre fenêtre ou placer le curseur dans un champ.
        const active = document.activeElement;
        if (!ref.current || active?.closest?.(TYPING)) return;
        if ([...document.querySelectorAll('.modal')].pop() !== ref.current.closest('.modal')) return;
        ref.current.focus();
      }, 0);
    }
    document.addEventListener('mouseup', refocus);
    return () => document.removeEventListener('mouseup', refocus);
  }, []);

  function handleKeyDown(e) {
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    const code = normalizeBarcode(e.target.value);
    if (!code) return;
    e.preventDefault();
    e.target.value = '';
    onScan(code);
  }

  return <input ref={ref} type="text" placeholder={placeholder} className={className} onKeyDown={handleKeyDown} />;
}
