/**
 * Identifiant machine StockFlow : empreinte du poste inscrite dans chaque licence.
 *
 * Basé sur le MachineGuid de Windows (créé à l'installation de Windows, stable ensuite),
 * comme l'empreinte renforcée de FacturePro. Préfixe "SF-" pour ne jamais confondre
 * avec un identifiant FacturePro ("FP-") au support.
 */

const os = require('os');
const fs = require('fs');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

function formatId(source) {
  const hash = crypto.createHash('sha256').update(source).digest('hex').toUpperCase();
  return `SF-${hash.slice(0, 8)}-${hash.slice(8, 16)}-${hash.slice(16, 24)}`;
}

// undefined = pas encore lu · null = indisponible
let hardwareIdCache;

function readHardwareId() {
  if (hardwareIdCache !== undefined) return hardwareIdCache;
  hardwareIdCache = null;
  try {
    if (process.platform === 'win32') {
      // Tableau d'arguments, jamais de chaîne shell.
      const out = execFileSync(
        'reg',
        ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'],
        { encoding: 'utf8', windowsHide: true, timeout: 5000 },
      );
      const match = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]{30,})/);
      if (match) hardwareIdCache = match[1].trim().toLowerCase();
    } else if (process.platform === 'linux') {
      for (const p of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
        if (fs.existsSync(p)) {
          const value = fs.readFileSync(p, 'utf8').trim();
          if (value) { hardwareIdCache = value.toLowerCase(); break; }
        }
      }
    }
  } catch (err) {
    console.warn('[license/machine] Identifiant matériel illisible :', err.message);
  }
  return hardwareIdCache;
}

let machineIdCache = null;

function getMachineId() {
  if (machineIdCache) return machineIdCache;
  const hardwareId = readHardwareId();
  // Sans identifiant matériel, on retombe sur des valeurs du système : plus faible,
  // mais mieux qu'un logiciel impossible à activer.
  const source = hardwareId
    ? [hardwareId, os.platform(), os.arch()].join('|')
    : [os.hostname(), os.userInfo()?.username || '', os.platform(), os.arch(), os.cpus()?.[0]?.model || ''].join('|');
  machineIdCache = formatId(source);
  return machineIdCache;
}

module.exports = { getMachineId };
