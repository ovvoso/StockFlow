import React, { useState } from 'react';
import AuthScreen from '../components/license/AuthScreen';
import MachineIdBox from '../components/license/MachineIdBox';
import LicenseImport from '../components/license/LicenseImport';
import { expiredTitle, formatDate } from '../components/license/licenseText';

// Licence limitée arrivée à sa date de fin : blocage total, mais les données restent
// toujours récupérables.
export default function LicenseExpiredPage({ status, onActivated }) {
  const [backup, setBackup] = useState({ saving: false, message: '', ok: false });

  async function saveData() {
    setBackup({ saving: true, message: '', ok: false });
    const r = await window.api.backup.save();
    if (r.success) setBackup({ saving: false, ok: true, message: `Données sauvegardées : ${r.path || 'fichier enregistré'}` });
    else setBackup({ saving: false, ok: false, message: r.error === 'Annulé' ? '' : (r.error || 'Sauvegarde impossible.') });
  }

  return (
    <AuthScreen
      wide
      title={expiredTitle(status)}
      subtitle={`Depuis le ${formatDate(status.expiry.expiresAt)}. Vos données sont intactes.`}
    >
      <MachineIdBox machineId={status.machineId} />
      <p className="lic-help">
        Contactez OVOSO TECH avec cet identifiant pour renouveler votre licence, puis importez-la.
      </p>

      <LicenseImport onActivated={onActivated} submitLabel="Importer une nouvelle licence" />

      <div className="lic-divider" />
      <button type="button" className="lic-secondary" onClick={saveData} disabled={backup.saving}>
        {backup.saving ? 'Sauvegarde…' : 'Sauvegarder mes données'}
      </button>
      {backup.message && (
        <p className={`lic-help ${backup.ok ? 'lic-help--ok' : 'lic-help--error'}`}>{backup.message}</p>
      )}
    </AuthScreen>
  );
}
