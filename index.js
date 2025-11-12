const express = require('express');
const axios = require('axios');
const app = express();
app.use(express.json());

// --- CONFIG ---
const SHOPIFY_STORE_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const SHOPIFY_ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN;
const DEFAULT_CARRIER = process.env.DEFAULT_CARRIER || 'PosteDeliveryBusiness';
const DEFAULT_TRACKING_URL = process.env.DEFAULT_TRACKING_URL || '';

const shopify = axios.create({
  baseURL: `https://${SHOPIFY_STORE_DOMAIN}/admin/api/2024-10`,
  headers: {
    'X-Shopify-Access-Token': SHOPIFY_ADMIN_TOKEN,
    'Content-Type': 'application/json'
  }
});

app.post('/webhook/spedisci', async (req, res) => {
  try {
    const payload = req.body;
    const reference = payload.reference || payload.order_ref || payload.order_reference;
    const trackingNum = payload.tracking_number || payload.trackingNumber;
    const carrier = payload.carrier || DEFAULT_CARRIER;
    const tUrl = payload.tracking_url || payload.trackingUrl || DEFAULT_TRACKING_URL;

    if (!reference || !trackingNum) {
      return res.status(400).json({ ok: false, error: 'reference o tracking_number mancante' });
    }

    let order = null;
    try {
      const { data } = await shopify.get(`/orders/${reference}.json`);
      order = data.order;
    } catch {
      const clean = String(reference).replace('#', '');
      const { data } = await shopify.get(`/orders.json?name=${clean}`);
      if (data.orders && data.orders.length > 0) order = data.orders[0];
    }

    if (!order) return res.status(404).json({ ok: false, error: 'Ordine non trovato in Shopify' });

    const fulfillment = {
      notify_customer: true,
      tracking_info: {
        number: trackingNum,
        url: tUrl,
        company: carrier
      }
    };

    await shopify.post(`/orders/${order.id}/fulfillments.json`, { fulfillment });
    res.json({ ok: true, order_id: order.id, tracking_number: trackingNum });
  } catch (e) {
    console.error('Errore:', e?.response?.data || e.message);
    res.status(500).json({ ok: false, error: e?.response?.data || e.message });
  }
});

app.get('/', (_, res) => res.send('✅ Spedisci → Shopify Bridge attivo!'));

module.exports = app;
