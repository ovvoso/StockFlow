import React from 'react';
import AuthScreen from '../components/license/AuthScreen';
import MachineIdBox from '../components/license/MachineIdBox';
import LicenseImport from '../components/license/LicenseImport';

// Première activation, ou licence en place devenue invalide (autre poste, fichier altéré).
export default function LicenseActivationPage({ status, onActivated }) {
  return (
    <AuthScreen title="Activez StockFlow" subtitle="Une licence est nécessaire pour utiliser ce poste" wide>
      {status.state === 'invalid' && (
        <div className="lp-error"><span>⚠</span><span>{status.error}</span></div>
      )}

      <MachineIdBox machineId={status.machineId} />
      <p className="lic-help">
        Envoyez cet identifiant à OVOSO TECH : vous recevrez en retour un fichier de licence
        à importer ci-dessous.
      </p>

      <LicenseImport onActivated={onActivated} />
    </AuthScreen>
  );
}
