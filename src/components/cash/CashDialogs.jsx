import React, { useState } from 'react';
import Modal from '../Modal';
import { money, currencySymbol } from '../../utils/money';

// Fenêtres de la session de caisse (CONTEXT.md, « Argent en caisse »).

function AmountInput({ value, onChange, autoFocus }) {
  return (
    <div className="cash-amount">
      <input
        type="number" min="0" inputMode="numeric" className="cash-amount__input"
        value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus}
      />
      <span className="cash-amount__unit">{currencySymbol()}</span>
    </div>
  );
}

/** Ouverture : fond de caisse, celui de la dernière session proposé par défaut. */
export function OpeningDialog({ userId, lastFloat, onOpened, onClose }) {
  const [amount, setAmount] = useState(String(lastFloat ?? 0));
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const r = await window.api.cash.open({ userId, openingFloat: Number(amount) });
    if (r.success) onOpened(r.session); else setError(r.error);
  }
  return (
    <Modal title="Ouverture de caisse" isOpen onClose={onClose} width={480}>
      <form onSubmit={submit} className="cash-dialog">
        <p>Fond de caisse déposé dans le tiroir :</p>
        <AmountInput value={amount} onChange={setAmount} autoFocus />
        {error && <p className="form-hint form-hint--error">{error}</p>}
        <button type="submit" className="btn btn--primary btn--full">Ouvrir et encaisser</button>
      </form>
    </Modal>
  );
}

/** Clôture à l'aveugle : le caissier saisit ce qu'il a compté, puis le ticket Z. */
export function ClosingDialog({ userId, onClosed, onClose }) {
  const [amount, setAmount] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (amount === '') { setError('Saisissez le montant compté.'); return; }
    const r = await window.api.cash.close({ userId, countedCash: Number(amount) });
    if (!r.success) { setError(r.error); return; }
    setResult(r);
    if (r.z) window.api.cash.printZ(r.z, r.ctx);
  }

  return (
    <Modal title="Clôture de caisse" isOpen onClose={result ? onClosed : onClose} width={480}>
      {result ? (
        <div className="cash-dialog cash-dialog--done">
          <div className="cash-dialog__check">✓</div>
          <p><strong>{result.offline ? 'Clôture enregistrée sur cette caisse.' : `Clôture n°${result.z.id} enregistrée.`}</strong></p>
          <p className="form-hint">
            {result.offline
              ? 'Poste principal injoignable : elle lui sera envoyée au retour de la connexion. Remettez la caisse à votre responsable.'
              : 'Remettez le ticket Z et la caisse à votre responsable.'}
          </p>
          <div className="cash-dialog__actions">
            {result.z && (
              <button type="button" className="btn btn--ghost" onClick={() => window.api.cash.printZ(result.z, result.ctx)}>Réimprimer le ticket Z</button>
            )}
            <button type="button" className="btn btn--primary" onClick={onClosed}>Terminer</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="cash-dialog">
          <p>Comptez les <strong>espèces</strong> du tiroir (billets et pièces, fond compris) :</p>
          <AmountInput value={amount} onChange={setAmount} autoFocus />
          {error && <p className="form-hint form-hint--error">{error}</p>}
          <button type="submit" className="btn btn--primary btn--full">Clôturer</button>
        </form>
      )}
    </Modal>
  );
}

const REASONS = {
  out: ['Dépôt à la banque', 'Dépense payée', 'Remise au responsable'],
  in: ['Apport de monnaie', 'Remboursement', 'Correction'],
};

/** Entrée / sortie d'espèces hors vente : Admins, motif obligatoire. */
export function MovementDialog({ userId, cashierId, onDone, onClose }) {
  const [type, setType] = useState('out');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState(REASONS.out[0]);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    const r = await window.api.cash.movement({ userId, cashierId, type, amount: Number(amount), reason });
    if (r.success) onDone(type, Number(amount)); else setError(r.error);
  }

  return (
    <Modal title="Entrée / sortie d'espèces" isOpen onClose={onClose} width={480}>
      <form onSubmit={submit} className="cash-dialog">
        <div className="discount-toggle cash-dialog__type">
          {[['out', 'Sortie'], ['in', 'Entrée']].map(([t, l]) => (
            <button key={t} type="button" className={`discount-toggle__btn ${type === t ? 'discount-toggle__btn--active' : ''}`}
              onClick={() => { setType(t); setReason(REASONS[t][0]); }}>{l}</button>
          ))}
        </div>
        <AmountInput value={amount} onChange={setAmount} autoFocus />
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Motif</label>
          <input list="cash-reasons" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} />
          <datalist id="cash-reasons">{REASONS[type].map((r) => <option key={r} value={r} />)}</datalist>
        </div>
        {error && <p className="form-hint form-hint--error">{error}</p>}
        <button type="submit" className="btn btn--primary btn--full">
          {type === 'out' ? 'Retirer' : 'Ajouter'} {amount ? money(Number(amount)) : ''}
        </button>
      </form>
    </Modal>
  );
}
