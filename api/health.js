export default function handler(_req, res) {
  const upiId = process.env.VITE_UPI_ID || 'manavjindal328-1@okhdfcbank';
  const razorpayConfigured = Boolean(
    process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );

  res.status(200).json({
    ok: true,
    runtime: 'vercel-serverless',
    razorpayConfigured,
    upiId
  });
}
