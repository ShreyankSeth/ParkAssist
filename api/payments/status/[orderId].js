import axios from 'axios';

const globalStore = (globalThis.__parkassistOrders ||= new Map());

export default async function handler(req, res) {
  const { orderId } = req.query;
  if (!orderId) {
    return res.status(400).json({ error: 'orderId is required' });
  }

  let order = globalStore.get(orderId) || {
    orderId,
    provider: String(orderId).startsWith('qr_') ? 'razorpay' : 'upi_local',
    status: 'PENDING',
    paymentId: null
  };

  if (order.status === 'PAID') {
    return res.status(200).json(order);
  }

  const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
  const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

  if (order.provider === 'razorpay' && RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET) {
    try {
      const token = Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64');
      const rzpRes = await axios.get(
        `https://api.razorpay.com/v1/payments/qr_codes/${orderId}/payments`,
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
        globalStore.set(orderId, order);
      }
    } catch (err) {
      console.warn('[Vercel Razorpay status warning]', err?.response?.data?.error?.description || err.message);
    }
  }

  return res.status(200).json(order);
}
