/**
 * @file razorpay.js
 * @description Razorpay Checkout API integration helper.
 * Dynamically loads https://checkout.razorpay.com/v1/checkout.js on demand (lazy script loading)
 * and opens the Razorpay payment modal in Test/Live mode using VITE_RAZORPAY_KEY_ID.
 */

import { ENV } from './env';

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const PLACEHOLDER_KEY = 'rzp_test_1DP5mmOlF5G5ag';

export function isPlaceholderRazorpayKey() {
  const key = ENV.VITE_RAZORPAY_KEY_ID;
  return !key || key === PLACEHOLDER_KEY || key.includes('YourTestKeyHere');
}

/**
 * Dynamically injects Razorpay checkout.js if not already loaded, with timeout & cleanup on failure.
 */
export function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existing) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;

    const timer = setTimeout(() => {
      script.remove();
      resolve(false);
    }, 5000);

    script.onload = () => {
      clearTimeout(timer);
      resolve(true);
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

/**
 * Launches the Razorpay Checkout modal for a parking slot booking.
 */
export async function openRazorpayCheckout({
  amountInRupees,
  mallName,
  slotId,
  user,
  onSuccess,
  onFailure
}) {
  const loaded = await loadRazorpayScript();
  if (!loaded || typeof window.Razorpay !== 'function') {
    onFailure?.('Unable to load Razorpay Checkout SDK. Check internet or use Test Simulation / UPI QR / Cash.');
    return;
  }

  const keyId = ENV.VITE_RAZORPAY_KEY_ID;
  const options = {
    key: keyId,
    amount: Math.round(amountInRupees * 100), // Razorpay expects amount in paise
    currency: 'INR',
    name: 'ParkAssist Smart Parking',
    description: `Slot ${slotId} at ${mallName}`,
    handler: function (response) {
      onSuccess?.({
        razorpayPaymentId: response.razorpay_payment_id || `pay_${Date.now()}`,
        razorpayOrderId: response.razorpay_order_id || null,
        razorpaySignature: response.razorpay_signature || null
      });
    },
    prefill: {
      name: user?.name || 'ParkAssist Driver',
      contact: user?.mobile?.replace(/\s+/g, '') || '9876543210',
      email: 'driver@parkassist.in'
    },
    notes: {
      slotId,
      mallName,
      vehicleNo: user?.carNo || ''
    },
    theme: {
      color: '#16a34a'
    },
    modal: {
      ondismiss: function () {
        onFailure?.('Payment window closed or rejected (ensure a valid rzp_test_ key is in .env).');
      }
    }
  };

  try {
    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (resp) {
      onFailure?.(resp?.error?.description || 'Razorpay payment failed. Please try again.');
    });
    rzp.open();
  } catch (err) {
    onFailure?.(err?.message || 'Could not initialize Razorpay checkout.');
  }
}
