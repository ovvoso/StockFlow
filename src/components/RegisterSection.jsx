import React, { useState, useEffect } from 'react';
import { formatTicket } from '../../shared/ticket';

// Paramètres > Caisse (Super Admin) : identité de la caisse de ce poste.
export default function RegisterSection({ showToast }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { window.api.register.get().then(setForm); }, []);
  if (!form) return null;

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    const r = await window.api.register.save(form);
    setSaving(false);
    if (!r.success) { showToast(r.error, 'error'); return; }
    setForm(r.register);
    showToast(`Caisse enregistrée : ${r.register.code} — ${r.register.name}`, 'success');
  }

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Caisse</h2>
        <p className="settings-desc">
          Identité de la caisse de ce poste. Chaque ticket porte le code de la caisse suivi
          de son numéro, par exemple <strong className="mono">{formatTicket(form.code || 'C1', 42)}</strong>.
        </p>
      </div>
      <div className="card settings-section">
        <form onSubmit={handleSave} className="register-form">
          <div className="form-group">
            <label>Code</label>
            <input
              value={form.code}
              maxLength={4}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
              placeholder="C1"
            />
          </div>
          <div className="form-group register-form__name">
            <label>Nom</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Caisse principale" />
          </div>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>
        <p className="form-hint">
          Changer le code démarre une nouvelle numérotation ; les tickets déjà émis gardent le leur.
        </p>
      </div>
    </>
  );
}
