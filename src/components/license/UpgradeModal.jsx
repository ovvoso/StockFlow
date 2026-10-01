import React from 'react';
import Modal from '../Modal';
import { useLicense } from '../../context/LicenseContext';
import { FEATURES, TIER_LABELS } from '../../../shared/features';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../../data/cgu';

// Fonctionnalité non incluse dans la licence : on explique et on oriente vers OVOSO TECH.
export default function UpgradeModal({ featureKey, onClose, onOpenLicense }) {
  const { status } = useLicense();
  const feature = FEATURES[featureKey];
  if (!feature) return null;
  const required = TIER_LABELS[feature.minTier];

  return (
    <Modal title={feature.label} isOpen onClose={onClose} width={480}>
      <div className="upgrade">
        <span className="tier-badge tier-badge--lg">{required}</span>
        <p className="upgrade__text">
          Cette fonctionnalité est disponible avec la licence <strong>{required}</strong>.
          Votre licence actuelle : <strong>{status.license.typeLabel}</strong>.
        </p>
        <p className="upgrade__text">
          Pour en profiter, contactez OVOSO TECH : <strong>{SUPPORT_PHONE}</strong> · {SUPPORT_EMAIL}.
          Vous recevrez une nouvelle licence à importer ; vos données restent intactes.
        </p>
        <div className="upgrade__actions">
          {onOpenLicense && (
            <button type="button" className="btn btn--primary" onClick={() => { onClose(); onOpenLicense(); }}>
              Voir ma licence
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={onClose}>Fermer</button>
        </div>
      </div>
    </Modal>
  );
}

// Petit badge du niveau requis, affiché à côté d'une fonctionnalité non incluse.
export function TierBadge({ featureKey }) {
  const feature = FEATURES[featureKey];
  return feature ? <span className="tier-badge">{TIER_LABELS[feature.minTier]}</span> : null;
}
