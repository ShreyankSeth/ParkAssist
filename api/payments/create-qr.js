import axios from 'axios';

const globalStore = (globalThis.__parkassistOrders ||= new Map());

function buildUpiUri({ upiId, payeeName, amount, slotId }) {
  const cleanName = encodeURIComponent((payeeName || 'ParkAssist Smart Parking').trim());
  const cleanNote = encodeURIComponent(`ParkAssist Slot ${slotId || ''}`.trim());
  const cleanAmount = Number(amount || 0).toFixed(2);
  return `upi://pay?pa=${upiId}&pn=${cleanName}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { slotId, mallId, mallName, amount, carNo, userName } = req.body || {};
  const numericAmount = Number(amount);

  if (!slotId || !numericAmount || numericAmount <= 0) {
    return res.status(400).json({ error: 'Valid slotId and positive amount are required.' });
  }

  const UPI_ID = process.env.VITE_UPI_ID || 'manavjindal328-1@okhdfcbank';
  const UPI_PAYEE_NAME = process.env.VITE_UPI_PAYEE_NAME || 'ParkAssist Smart Parking';
  const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
  const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';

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
      const upiUri = buildUpiUri({
        upiId: UPI_ID,
        payeeName: UPI_PAYEE_NAME,
        amount: numericAmount,
        slotId
      });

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

  const upiUri = buildUpiUri({
    upiId: UPI_ID,
    payeeName: UPI_PAYEE_NAME,
    amount: numericAmount,
    slotId
  });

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
