import React, { useState } from 'react';

// Identifiant machine à communiquer à OVOSO TECH, avec copie en un clic.
export default function MachineIdBox({ machineId }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(machineId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="lic-machine">
      <span className="lic-machine__label">Identifiant de ce poste</span>
      <div className="lic-machine__row">
        <code className="lic-machine__id">{machineId}</code>
        <button type="button" className="lic-machine__copy" onClick={copy}>
          {copied ? '✓ Copié' : 'Copier'}
        </button>
      </div>
    </div>
  );
}
