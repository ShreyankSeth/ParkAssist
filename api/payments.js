import axios from 'axios';

const globalStore = (globalThis.__parkassistOrders ||= new Map());

function buildUpiUri({ upiId, payeeName, amount, slotId }) {
  const cleanName = encodeURIComponent((payeeName || 'ParkAssist Smart Parking').trim());
  const cleanNote = encodeURIComponent(`ParkAssist Slot ${slotId || ''}`.trim());
  const cleanAmount = Number(amount || 0).toFixed(2);
  return `upi://pay?pa=${upiId}&pn=${cleanName}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}

export default async function handler(req, res) {
  const rawPath = req.query?.path
    ? String(req.query.path)
    : (req.url || '').split('?')[0].replace(/^\/api\/payments\/?/, '');
  const segments = rawPath.split('/').filter(Boolean);
  const action = segments[0] || '';
  const paramId = segments[1] || req.query?.orderId || '';

  const UPI_ID = process.env.VITE_UPI_ID || 'manavjindal328-1@okhdfcbank';
  const UPI_PAYEE_NAME = process.env.VITE_UPI_PAYEE_NAME || 'ParkAssist Smart Parking';
  const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
  const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

  // 1. POST /api/payments/create-qr
  if (action === 'create-qr' && req.method === 'POST') {
    const { slotId, mallId, mallName, amount, carNo, userName } = req.body || {};
    const numericAmount = Number(amount);

    if (!slotId || !numericAmount || numericAmount <= 0) {
      return res.status(400).json({ error: 'Valid slotId and positive amount are required.' });
    }

    const fallbackOrderId = `ORD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    if (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
      try {
        const token = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
        const closeBy = Math.floor(Date.now() / 1000) + 900;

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
              Authorization: `Basic ${token}`,
              'Content-Type': 'application/json'
            },
            timeout: 6000
          }
        );

        const qrData = rzpResponse.data;
        const upiUri = buildUpiUri({ upiId: UPI_ID, payeeName: UPI_PAYEE_NAME, amount: numericAmount, slotId });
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

        globalStore.set(qrData.id, orderRecord);
        return res.status(200).json(orderRecord);
      } catch (err) {
        console.warn('[Vercel Razorpay QR fallback]', err?.response?.data?.error?.description || err.message);
      }
    }

    const upiUri = buildUpiUri({ upiId: UPI_ID, payeeName: UPI_PAYEE_NAME, amount: numericAmount, slotId });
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

    globalStore.set(fallbackOrderId, orderRecord);
    return res.status(200).json(orderRecord);
  }

  // 2. GET /api/payments/status/:orderId
  if (action === 'status' && paramId) {
    let order = globalStore.get(paramId) || {
      orderId: paramId,
      provider: String(paramId).startsWith('qr_') ? 'razorpay' : 'upi_local',
      status: 'PENDING',
      paymentId: null
    };

    if (order.status === 'PAID') {
      return res.status(200).json(order);
    }

    const now = Date.now();
    const shouldPoll =
      order.provider === 'razorpay' &&
      RAZORPAY_KEY_ID &&
      RAZORPAY_KEY_SECRET &&
      (!order.lastRemoteCheck || now - order.lastRemoteCheck > 15000);

    if (shouldPoll) {
      order.lastRemoteCheck = now;
      try {
        const token = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
        const rzpRes = await axios.get(
          `https://api.razorpay.com/v1/payments/qr_codes/${paramId}/payments`,
          {
            headers: { Authorization: `Basic ${token}` },
            timeout: 5000
          }
        );

        const items = rzpRes.data?.items || [];
        const paidTx = items.find((tx) => tx.status === 'captured' || tx.status === 'authorized');
        if (paidTx) {
          order = {
            ...order,
            status: 'PAID',
            paymentId: paidTx.id,
            paidAt: Date.now()
          };
          globalStore.set(paramId, order);
        }
      } catch (err) {
        console.warn('[Vercel Razorpay status warning]', err?.response?.data?.error?.description || err.message);
      }
    }

    return res.status(200).json(order);
  }

  // 3. POST/GET /api/payments/confirm/:orderId
  if (action === 'confirm' && paramId) {
    const existing = globalStore.get(paramId) || { orderId: paramId };
    const updated = {
      ...existing,
      orderId: paramId,
      status: 'PAID',
      paymentId: req.body?.paymentId || `pay_qr_${Math.floor(100000 + Math.random() * 900000)}`,
      paidAt: Date.now()
    };
    globalStore.set(paramId, updated);
    return res.status(200).json(updated);
  }

  // 4. POST/GET /api/payments/confirm-latest
  if (action === 'confirm-latest') {
    const allOrders = Array.from(globalStore.values()).reverse();
    const latestPending = allOrders.find((o) => o.status === 'PENDING');

    if (!latestPending) {
      if (req.method === 'GET') {
        return res.status(200).send('<h3>No pending payment order found right now. Open the QR modal on ParkAssist first!</h3>');
      }
      return res.status(404).json({ error: 'No pending order found' });
    }

    latestPending.status = 'PAID';
    latestPending.paymentId = `pay_upi_${Math.floor(100000 + Math.random() * 900000)}`;
    latestPending.paidAt = Date.now();
    globalStore.set(latestPending.orderId, latestPending);

    if (req.method === 'GET') {
      return res.status(200).send(
        `<div style="font-family:sans-serif;max-width:480px;margin:60px auto;padding:24px;border:2px solid #16a34a;border-radius:12px;background:#f0fdf4;text-align:center;">
          <h2 style="color:#15803d;margin-top:0;">Payment Verified!</h2>
          <p>Order <strong>${latestPending.orderId}</strong> is now marked <strong>PAID</strong>.</p>
          <p style="color:#475569;font-size:14px;">Switch back to your ParkAssist tab — your Digital Parking Pass is generating automatically!</p>
        </div>`
      );
    }

    return res.status(200).json(latestPending);
  }

  return res.status(404).json({ error: 'Unknown payment endpoint' });
}
