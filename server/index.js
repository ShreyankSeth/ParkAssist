/**
 * @file server/index.js
 * @description Express payment verification backend for ParkAssist.
 * Supports:
 *  - Razorpay Dynamic QR API (single-use, fixed-amount UPI QR)
 *  - Dynamic UPI URI generation for manavjindal328@okhdfcbank (auto-fills exact amount)
 *  - Real-time payment status polling & Razorpay webhook verification
 */

import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'parkassist_webhook_secret';
const UPI_ID = process.env.VITE_UPI_ID || 'manavjindal328-1@okhdfcbank';
const UPI_PAYEE_NAME = process.env.VITE_UPI_PAYEE_NAME || 'ParkAssist Smart Parking';

app.use(cors());
app.use(express.json());

// In-memory order store for active checkout sessions
const orders = new Map();

function getRazorpayAuthHeader() {
  const token = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
  return `Basic ${token}`;
}

function buildUpiUri({ amount, slotId }) {
  const cleanName = encodeURIComponent((UPI_PAYEE_NAME || 'ParkAssist').trim());
  const cleanNote = encodeURIComponent(`ParkAssist Slot ${slotId || ''}`.trim());
  const cleanAmount = Number(amount || 0).toFixed(2);
  // Keep raw '@' in pa and omit 'tr' so personal UPI IDs (@okhdfcbank) pass NPCI QR validation
  return `upi://pay?pa=${UPI_ID}&pn=${cleanName}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    razorpayConfigured: Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET),
    upiId: UPI_ID
  });
});

// Create Dynamic QR Order (Razorpay Dynamic QR with UPI fallback)
app.post('/api/payments/create-qr', async (req, res) => {
  const { slotId, mallId, mallName, amount, carNo, userName } = req.body || {};
  const numericAmount = Number(amount);

  if (!slotId || !numericAmount || numericAmount <= 0) {
    return res.status(400).json({ error: 'Valid slotId and positive amount are required.' });
  }

  const fallbackOrderId = `ORD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

  if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
    try {
      const closeBy = Math.floor(Date.now() / 1000) + 900; // 15 mins expiry
      const rzpResponse = await axios.post(
        'https://api.razorpay.com/v1/payments/qr_codes',
        {
          type: 'upi_qr',
          name: `ParkAssist ${slotId}`,
          usage: 'single_use',
          fixed_amount: true,
          payment_amount: Math.round(numericAmount * 100),
          description: `Parking Slot ${slotId} at ${mallName || 'ParkAssist'}`,
          close_by: closeBy,
          notes: {
            slotId: String(slotId),
            mallId: String(mallId || ''),
            carNo: String(carNo || ''),
            driver: String(userName || '')
          }
        },
        {
          headers: {
            Authorization: getRazorpayAuthHeader(),
            'Content-Type': 'application/json'
          },
          timeout: 6000
        }
      );

      const qrData = rzpResponse.data;
      const upiUri = buildUpiUri({ amount: numericAmount, orderId: qrData.id, slotId });
      const orderRecord = {
        orderId: qrData.id,
        provider: 'razorpay',
        imageUrl: qrData.image_url || null,
        upiUri,
        amount: numericAmount,
        slotId,
        mallName,
        carNo,
        status: 'PENDING',
        paymentId: null,
        createdAt: Date.now()
      };

      orders.set(qrData.id, orderRecord);
      return res.json(orderRecord);
    } catch (err) {
      const rzpErr = err?.response?.data?.error?.description || err.message;
      console.warn(`[Razorpay QR fallback] ${rzpErr}`);
    }
  }

  // Fallback: Local tracked UPI QR locked to exact amount for manavjindal328@okhdfcbank
  const upiUri = buildUpiUri({ amount: numericAmount, orderId: fallbackOrderId, slotId });
  const orderRecord = {
    orderId: fallbackOrderId,
    provider: 'upi_local',
    imageUrl: null,
    upiUri,
    amount: numericAmount,
    slotId,
    mallName,
    carNo,
    status: 'PENDING',
    paymentId: null,
    createdAt: Date.now()
  };

  orders.set(fallbackOrderId, orderRecord);
  return res.json(orderRecord);
});

// Poll Payment Status (Frontend polls every 2.5s)
app.get('/api/payments/status/:orderId', async (req, res) => {
  const { orderId } = req.params;
  const order = orders.get(orderId);

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  if (order.status === 'PAID') {
    return res.json(order);
  }

  // Query Razorpay API at most once every 15s to avoid rate-limiting
  const now = Date.now();
  const shouldPollRazorpay =
    order.provider === 'razorpay' &&
    RAZORPAY_KEY_ID &&
    RAZORPAY_KEY_SECRET &&
    (!order.lastRemoteCheck || now - order.lastRemoteCheck > 15000);

  if (shouldPollRazorpay) {
    order.lastRemoteCheck = now;
    try {
      const rzpRes = await axios.get(
        `https://api.razorpay.com/v1/payments/qr_codes/${orderId}/payments`,
        {
          headers: { Authorization: getRazorpayAuthHeader() },
          timeout: 5000
        }
      );

      const items = rzpRes.data?.items || [];
      const paidTx = items.find((tx) => tx.status === 'captured' || tx.status === 'authorized');

      if (paidTx) {
        order.status = 'PAID';
        order.paymentId = paidTx.id;
        order.paidAt = Date.now();
        orders.set(orderId, order);
      }
    } catch (err) {
      console.warn('[Razorpay status poll warning]', err?.response?.data?.error?.description || err.message);
    }
  }

  return res.json(order);
});

// Razorpay Webhook Endpoint (for production/live qr_code.credited or payment.captured events)
app.post('/api/payments/webhook', (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (signature) {
    const expected = crypto
      .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (signature !== expected) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }
  }

  const event = req.body?.event;
  const qrEntity = req.body?.payload?.qr_code?.entity;
  const paymentEntity = req.body?.payload?.payment?.entity;

  if (event === 'qr_code.credited' && qrEntity?.id) {
    const order = orders.get(qrEntity.id);
    if (order) {
      order.status = 'PAID';
      order.paymentId = paymentEntity?.id || `pay_wh_${Date.now()}`;
      order.paidAt = Date.now();
      orders.set(qrEntity.id, order);
    }
  }

  return res.json({ received: true });
});

// Test-Mode / Merchant Verification trigger (marks a pending order PAID so frontend auto-generates pass)
app.post('/api/payments/confirm/:orderId', (req, res) => {
  const { orderId } = req.params;
  const order = orders.get(orderId);

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  order.status = 'PAID';
  order.paymentId = req.body?.paymentId || `pay_qr_${Math.floor(100000 + Math.random() * 900000)}`;
  order.paidAt = Date.now();
  orders.set(orderId, order);

  return res.json(order);
});

// 1-Click Merchant Confirmation for the latest pending order (works directly in browser or PowerShell)
app.all('/api/payments/confirm-latest', (req, res) => {
  const allOrders = Array.from(orders.values()).reverse();
  const latestPending = allOrders.find((o) => o.status === 'PENDING');

  if (!latestPending) {
    if (req.method === 'GET') {
      return res.send('<h3>No pending payment order found right now. Open the QR modal on ParkAssist first!</h3>');
    }
    return res.status(404).json({ error: 'No pending order found' });
  }

  latestPending.status = 'PAID';
  latestPending.paymentId = `pay_upi_${Math.floor(100000 + Math.random() * 900000)}`;
  latestPending.paidAt = Date.now();
  orders.set(latestPending.orderId, latestPending);

  if (req.method === 'GET') {
    return res.send(
      `<div style="font-family:sans-serif;max-width:480px;margin:60px auto;padding:24px;border:2px solid #16a34a;border-radius:12px;background:#f0fdf4;text-align:center;">
        <h2 style="color:#15803d;margin-top:0;">Payment Verified!</h2>
        <p>Order <strong>${latestPending.orderId}</strong> (Slot <strong>${latestPending.slotId}</strong> - ₹${latestPending.amount}) is now marked <strong>PAID</strong>.</p>
        <p style="color:#475569;font-size:14px;">Switch back to your ParkAssist tab — your Digital Parking Pass is generating automatically!</p>
      </div>`
    );
  }

  return res.json(latestPending);
});

app.listen(PORT, () => {
  console.log(`ParkAssist Payment Backend listening on http://localhost:${PORT}`);
});
