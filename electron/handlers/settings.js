const SENSITIVE = {
  tva_enabled: 'TVA activée',
  tva_rate: 'Taux de TVA',
  sell_beyond_stock: 'Vente au-delà du stock',
  cash_diff_threshold: "Seuil d'écart de caisse",
  pos_ask_client: 'Client à chaque vente',
  register_ask_client: 'Client sur les caisses reliées',
  lock_delay_minutes: 'Verrouillage automatique (min)',
};

module.exports = function register(ipcMain, db, log) {
  ipcMain.handle('settings:get', (_e, k) => db.getSetting(k));
  ipcMain.handle('settings:set', (_e, k, v) => {
    const before = db.getSetting(k);
    const r = db.setSetting(k, v);
    // Réglages qui changent l'argent encaissé ou la sécurité : avant → après au Journal.
    if (SENSITIVE[k] && String(before ?? '') !== String(v ?? '')) {
      log('update', 'settings', `${SENSITIVE[k]} : ${before ?? '—'} → ${v ?? '—'}`, null, null,
        { meta: { changes: [{ label: SENSITIVE[k], before, after: v }] } });
    }
    return r;
  });

  ipcMain.handle('app:seed', () => {
    const r = db.seedDemoData();
    if (r.success) log('create', 'system', 'Données de démonstration chargées');
    return r;
  });

};
