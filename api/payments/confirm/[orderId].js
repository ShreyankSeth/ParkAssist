const globalStore = (globalThis.__parkassistOrders ||= new Map());

export default function handler(req, res) {
  const { orderId } = req.query;
  if (!orderId) {
    return res.status(400).json({ error: 'orderId is required' });
  }

  const existing = globalStore.get(orderId) || { orderId };
  const updated = {
    ...existing,
    orderId,
    status: 'PAID',
    paymentId: req.body?.paymentId || `pay_qr_${Math.floor(100000 + Math.random() * 900000)}`,
    paidAt: Date.now()
  };

  globalStore.set(orderId, updated);
  return res.status(200).json(updated);
}
