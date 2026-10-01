/**
 * Vérification cryptographique des licences signées par OVOSO License Manager.
 *
 * Même clé que FacturePro (voir docs/adr/0001) : seule la clé PUBLIQUE est ici,
 * la clé privée reste exclusivement dans License Manager.
 * Algorithme : RSA-2048 / SHA-256 (PKCS#1).
 */

const crypto = require('crypto');

const OVOSO_PUBLIC_KEY = `-----BEGIN RSA PUBLIC KEY-----
MIIBCgKCAQEAr+Tr9s/uqNAkI9Ou+YnRYal+gDPqOG/ju869YxHt81WoBtjrMi1+
Tt4JN3KVWUIz8akmKsesfR9o03SF+ZSGTTkSR4vV7UBUNAdOivcyrrQqKh1w9Xda
mBsU7YVXuGsPM4jx2MNRaL+BdCldufry8LlhwExEukn8M+66GQNC2YlZlLaBG2RL
xJcc3W+/YvxKGkk4iPjKQIXwClEhhrh3B6pl38GWhnTJ2GztDtRxlszTzD7QVCdi
iV6Ne+LZJnYV/ugTA1AFSixLSFJOtDq/m8PQ8GiaYbcpR1WymGBjuJXSmugyfq1N
O82PZ3wwzl6qyig9cEhFusTmpeDnSQeC1QIDAQAB
-----END RSA PUBLIC KEY-----`;

/**
 * Payload signé : JSON des champs triés alphabétiquement, sans "signature".
 * Doit rester identique à la logique de License Manager.
 */
function buildPayload(license) {
  const { signature, ...rest } = license;
  const sorted = {};
  for (const key of Object.keys(rest).sort()) sorted[key] = rest[key];
  return JSON.stringify(sorted);
}

/**
 * @param {object} license - licence complète (avec "signature")
 * @param {string|crypto.KeyObject} [publicKey] - remplaçable pour les tests
 * @returns {boolean}
 */
function verifySignature(license, publicKey = OVOSO_PUBLIC_KEY) {
  if (!license || typeof license !== 'object' || typeof license.signature !== 'string') return false;
  try {
    const key = typeof publicKey === 'string'
      ? crypto.createPublicKey({ key: publicKey, format: 'pem', type: 'pkcs1' })
      : publicKey;
    const verify = crypto.createVerify('SHA256');
    verify.update(buildPayload(license));
    verify.end();
    return verify.verify(key, license.signature, 'base64');
  } catch {
    return false;
  }
}

module.exports = { verifySignature, buildPayload };
