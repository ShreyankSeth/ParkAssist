/**
 * @file upiQr.js
 * @description Helper to build NPCI-compliant UPI payment deep links
 * so scanning the QR code automatically pre-fills the exact amount.
 */

import { ENV } from './env';

export function buildUpiPaymentUri({
  upiId = ENV.VITE_UPI_ID,
  payeeName = ENV.VITE_UPI_PAYEE_NAME,
  amount,
  slotId
}) {
  const cleanName = encodeURIComponent((payeeName || 'ParkAssist').trim());
  const cleanNote = encodeURIComponent(`ParkAssist Slot ${slotId || ''}`.trim());
  const cleanAmount = Number(amount || 0).toFixed(2);

  // Keep raw '@' in pa and omit 'tr' so personal UPI IDs (@okhdfcbank) scan cleanly in GPay/PhonePe/Paytm
  return `upi://pay?pa=${upiId}&pn=${cleanName}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}
