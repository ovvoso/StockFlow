/**
 * Relais d'e-mails d'OVOSO TECH pour StockFlow (Cloudflare Worker).
 *
 * StockFlow envoie { product, to, template, code, shopName } ; le relais compose
 * un message à partir d'un modèle FIXE et l'envoie par Brevo. Il n'accepte aucun
 * texte libre : on ne peut s'en servir que pour envoyer un code StockFlow.
 *
 * Secrets du Worker (jamais dans le code) :
 *   BREVO_API_KEY   clé API Brevo (SMTP & API › Clés API)
 *   SENDER_EMAIL    expéditeur vérifié dans Brevo (ex. no-reply@ovoso.tech)
 * Liaison facultative : RATE (Rate Limiting de Cloudflare, voir wrangler.toml).
 */

const TEMPLATES = {
  reset: {
    subject: 'Votre code de réinitialisation StockFlow',
    intro: 'Vous avez demandé à réinitialiser le mot de passe du Super Admin de StockFlow.',
  },
  verify: {
    subject: 'Vérification de votre adresse e-mail StockFlow',
    intro: 'Saisissez ce code dans StockFlow pour confirmer votre adresse e-mail de récupération.',
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function html({ intro, code, shopName }) {
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1a1d28">
  <h2 style="color:#095ee6;margin-bottom:4px">StockFlow</h2>
  ${shopName ? `<p style="margin-top:0;color:#5c6278">${escape(shopName)}</p>` : ''}
  <p>${intro}</p>
  <p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;background:#eef3fd;padding:16px;border-radius:8px">${code}</p>
  <p>Ce code est valable 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p>
  <p style="color:#8b90a3;font-size:12px">OVOSO TECH — StockFlow</p>
</div>`;
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('Méthode non autorisée', { status: 405 });
    let body;
    try { body = await request.json(); } catch { return new Response('JSON invalide', { status: 400 }); }

    const { product, to, template, code, shopName = '' } = body || {};
    const tpl = TEMPLATES[template];
    if (product !== 'stockflow' || !tpl || !EMAIL.test(String(to)) || !/^\d{6}$/.test(String(code))) {
      return new Response('Demande invalide', { status: 400 });
    }

    // Limite d'envoi par adresse et par poste (IP) : empêche d'inonder une boîte.
    if (env.RATE) {
      const ip = request.headers.get('CF-Connecting-IP') || 'inconnue';
      const [a, b] = await Promise.all([env.RATE.limit({ key: `to:${to}` }), env.RATE.limit({ key: `ip:${ip}` })]);
      if (!a.success || !b.success) return new Response('Trop de demandes', { status: 429 });
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'StockFlow', email: env.SENDER_EMAIL },
        to: [{ email: to }],
        subject: tpl.subject,
        htmlContent: html({ intro: tpl.intro, code, shopName: String(shopName).slice(0, 80) }),
      }),
    });
    return new Response(res.ok ? 'ok' : 'Envoi impossible', { status: res.ok ? 200 : 502 });
  },
};
