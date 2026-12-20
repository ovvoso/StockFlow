// Imprimante de tickets de ce poste (electron/printing.js), tous rôles confondus.
const { realPrinters, pickPrinter } = require('../printing');

module.exports = function register(ipcMain, { station, receipt }) {
  receipt.configure({ getPrinter: () => station.getLocal('ticket_printer') });

  const info = async (e) => {
    const list = await e.sender.getPrintersAsync();
    const saved = station.getLocal('ticket_printer') || '';
    return {
      printers: realPrinters(list).map((p) => ({ name: p.name, label: p.displayName || p.name })),
      selected: saved || pickPrinter(list).printer?.name || '',
      auto: station.getLocal('ticket_auto') !== false,
    };
  };

  ipcMain.handle('printer:info', info);
  ipcMain.handle('printer:save', (e, { printer, auto }) => {
    if (printer !== undefined) station.setLocal('ticket_printer', printer || null);
    if (auto !== undefined) station.setLocal('ticket_auto', Boolean(auto));
    return info(e);
  });
  ipcMain.handle('printer:test', () => receipt.printTest());
};
