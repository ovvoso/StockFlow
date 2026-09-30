import React from 'react';
import { formatAmount, formatMoney } from '../../../shared/currency';

// Aperçu d'un ticket de caisse avec le profil en cours de saisie.
export default function ReceiptPreview({ company, store }) {
  const amt = (v) => formatAmount(v, company.currency);
  return (
    <div className="receipt-preview">
      <div className="rp-header">
        {company.logo && company.receiptShowLogo && <img src={company.logo} alt="" className="rp-logo" />}
        <div className="rp-store-name">{company.name || 'StockFlow'}</div>
        {store?.name && <div className="rp-store-info">{store.name}</div>}
        {(store?.address || company.address) && <div className="rp-store-info">{store?.address || company.address}</div>}
        {(store?.phone || company.phone) && <div className="rp-store-info">Tél : {store?.phone || company.phone}</div>}
        {company.taxId && <div className="rp-store-info">NIF : {company.taxId}</div>}
        {company.rccm && <div className="rp-store-info">RCCM : {company.rccm}</div>}
      </div>
      <div className="rp-divider-thick" />
      <div className="rp-meta"><span>Reçu N°</span><span>000042</span></div>
      <div className="rp-meta"><span>Date</span><span>{new Date().toLocaleDateString('fr-FR')}</span></div>
      <div className="rp-meta"><span>Client</span><span>Mme Ndiaye</span></div>
      <div className="rp-divider" />
      <div className="rp-item">
        <div className="rp-item-name">Ciment Portland 50kg</div>
        <div className="rp-item-detail"><span>3 x {amt(4500)}</span><span>{amt(13500)}</span></div>
      </div>
      <div className="rp-item">
        <div className="rp-item-name">Fer à béton 10mm</div>
        <div className="rp-item-detail"><span>5 x {amt(3200)}</span><span>{amt(16000)}</span></div>
      </div>
      <div className="rp-divider" />
      <div className="rp-total"><span>TOTAL</span><span>{formatMoney(29500, company.currency)}</span></div>
      <div className="rp-divider" />
      <div className="rp-footer">
        <div className="rp-thanks">{company.receiptThanks || 'Merci de votre visite !'}</div>
        <div>Conservez ce reçu comme preuve d'achat</div>
      </div>
    </div>
  );
}
