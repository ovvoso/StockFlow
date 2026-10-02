import React, { useState, useEffect } from 'react';
import Modal from '../Modal';
import CguText from './CguText';
import { useLicense } from '../../context/LicenseContext';
import { useStation } from '../../context/StationContext';
import MachineIdBox from './MachineIdBox';
import LicenseImport from './LicenseImport';
import { formatDate, daysText } from './licenseText';
import { FEATURES, TIER_LABELS } from '../../../shared/features';

// Paramètres > Licence (Super Admin) : détail de la licence et renouvellement.
export default function LicenseSection({ showToast }) {
  const { status, refresh } = useLicense();
  const { appVersion } = useStation();
  const [renewing, setRenewing] = useState(false);
  const [cguOpen, setCguOpen]   = useState(false);
  const [cgu, setCgu]           = useState({ version: null, acceptedAt: null });

  useEffect(() => {
    Promise.all([
      window.api.settings.get('cgu_version'),
      window.api.settings.get('cgu_accepted_at'),
    ]).then(([version, acceptedAt]) => setCgu({ version, acceptedAt }));
  }, []);
  const { license, expiry } = status;

  let endText = 'Illimitée';
  if (expiry.expiresAt) {
    endText = `${formatDate(expiry.expiresAt)} (dans ${daysText(expiry.daysLeft)})`;
  }

  async function handleActivated(next) {
    await refresh();
    setRenewing(false);
    showToast(`Licence ${next.license.typeLabel} activée`, 'success');
  }

  return (
    <div className="card settings-section" id="settings-license">
      <h3 className="card__title">Licence</h3>

      <dl className="lic-details">
        <dt>Type</dt><dd><span className="lic-type">{license.typeLabel}</span></dd>
        {appVersion && (<><dt>Version de StockFlow</dt><dd className="mono">{appVersion}</dd></>)}
        <dt>Titulaire</dt><dd>{license.licensedTo}{license.company ? ` — ${license.company}` : ''}</dd>
        <dt>Fin de validité</dt>
        <dd className={expiry.status === 'expiring_soon' ? 'lic-details--warn' : ''}>{endText}</dd>
        <dt>Activée le</dt><dd>{formatDate(license.activatedAt)}</dd>
        {license.id && (<><dt>N° de licence</dt><dd><code>{license.id}</code></dd></>)}
        <dt>Conditions d'utilisation</dt>
        <dd>
          Version {cgu.version}{cgu.acceptedAt ? `, acceptée le ${formatDate(cgu.acceptedAt)}` : ''}
          {' — '}
          <button type="button" className="lic-link" onClick={() => setCguOpen(true)}>Relire</button>
        </dd>
      </dl>

      <Modal title="Conditions d'utilisation de StockFlow" isOpen={cguOpen} onClose={() => setCguOpen(false)} width={760}>
        <CguText />
      </Modal>

      {/* Seul endroit où paraissent les fonctionnalités non incluses : ailleurs, elles sont masquées. */}
      <h4 className="lic-features__title">Ce que comprend votre licence</h4>
      <ul className="lic-features">
        {Object.entries(FEATURES).map(([key, f]) => {
          const on = license.features?.[key] === true;
          return (
            <li key={key} className={on ? 'lic-features__item' : 'lic-features__item lic-features__item--off'}>
              <span className="lic-features__mark" aria-hidden="true">{on ? '✓' : '—'}</span>
              <span>{f.label}</span>
              {!on && <span className="lic-features__tier">{TIER_LABELS[f.minTier]}</span>}
            </li>
          );
        })}
      </ul>

      <MachineIdBox machineId={status.machineId} />

      {renewing ? (
        <div className="lic-renew">
          <p className="lic-help">
            Importez la nouvelle licence envoyée par OVOSO TECH. Elle remplace immédiatement
            la licence actuelle.
          </p>
          <LicenseImport onActivated={handleActivated} submitLabel="Importer la nouvelle licence" />
          <button type="button" className="btn btn--ghost" onClick={() => setRenewing(false)}>Annuler</button>
        </div>
      ) : (
        <button type="button" className="btn btn--primary" onClick={() => setRenewing(true)}>
          Renouveler ou changer de licence
        </button>
      )}
    </div>
  );
}
