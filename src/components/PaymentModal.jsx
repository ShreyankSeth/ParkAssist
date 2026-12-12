/**
 * @file PaymentModal.jsx
 * @description Payment options modal for ParkAssist.
 * Features:
 *  1. Dynamic Amount-Locked UPI / Razorpay QR Payment (auto-polls backend every 2.5s and
 *     automatically generates the Digital Parking Pass once payment is verified — no manual confirm button).
 *  2. Pay Cash at Exit option.
 */

import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  QrCode,
  Banknote,
  ShieldCheck,
  CheckCircle2,
  Smartphone,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { buildUpiPaymentUri } from '../utils/upiQr';
import { useToast } from '../context/ToastContext';
import './PaymentModal.css';

export default function PaymentModal({
  isOpen,
  onClose,
  bookingDetails,
  onPaymentSuccess,
  currentUser
}) {
  // 2 clean payment tabs: 'upi' (default) or 'cash'
  const [paymentMode, setPaymentMode] = useState('upi');
  const [isProcessingCash, setIsProcessingCash] = useState(false);
  const [paymentDone, setPaymentDone] = useState(false);

  // Dynamic QR Order State
  const [qrOrder, setQrOrder] = useState(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const finalizedRef = useRef(false);

  const { showToast } = useToast();

  // Reset modal state on open
  useEffect(() => {
    if (!isOpen) {
      setQrOrder(null);
      setQrError('');
      setPaymentDone(false);
      setIsProcessingCash(false);
      setImageFailed(false);
      finalizedRef.current = false;
      return;
    }
    setPaymentMode('upi');
    setPaymentDone(false);
    finalizedRef.current = false;
  }, [isOpen]);

  // Create Dynamic QR Order automatically when UPI tab is active
  useEffect(() => {
    if (!isOpen || !bookingDetails || paymentMode !== 'upi' || qrOrder) return;

    let cancelled = false;
    setQrLoading(true);
    setQrError('');

    axios
      .post('/api/payments/create-qr', {
        slotId: bookingDetails.slotId,
        mallId: bookingDetails.mallId,
        mallName: bookingDetails.mallName,
        amount: bookingDetails.totalFare,
        carNo: bookingDetails.carNo,
        userName: currentUser?.name || ''
      })
      .then((res) => {
        if (!cancelled) {
          setQrOrder(res.data);
          setQrLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          // Fallback UPI QR URI locked to exact amount for manavjindal328@okhdfcbank
          const fallbackUri = buildUpiPaymentUri({
            amount: bookingDetails.totalFare,
            slotId: bookingDetails.slotId
          });
          setQrOrder({
            orderId: null,
            provider: 'upi_offline',
            imageUrl: null,
            upiUri: fallbackUri,
            status: 'PENDING'
          });
          setQrError('Payment backend offline. Start backend server to enable automatic verification.');
          setQrLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, bookingDetails, paymentMode, qrOrder, currentUser?.name]);

  // Helper to issue Digital Parking Pass
  const finalizeBooking = (modeLabel, statusLabel, extra = {}) => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    setIsProcessingCash(false);
    setPaymentDone(true);

    const confirmedTicket = {
      ...bookingDetails,
      ...extra,
      ticketId: `PA-${Math.floor(100000 + Math.random() * 900000)}`,
      paymentMode: modeLabel,
      paymentStatus: statusLabel,
      bookedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      expiryTimestamp: Date.now() + bookingDetails.durationMins * 60 * 1000
    };

    showToast(`Payment verified! Pass issued for Slot ${bookingDetails.slotId}.`, 'success');

    setTimeout(() => {
      onPaymentSuccess(confirmedTicket);
      onClose();
    }, 900);
  };

  // Automatically poll backend every 2.5s for QR payment completion
  useEffect(() => {
    if (
      !isOpen ||
      paymentMode !== 'upi' ||
      !qrOrder?.orderId ||
      paymentDone ||
      finalizedRef.current
    ) {
      return;
    }

    const pollInterval = setInterval(async () => {
      try {
        const res = await axios.get(`/api/payments/status/${qrOrder.orderId}`);
        if (res.data?.status === 'PAID') {
          clearInterval(pollInterval);
          finalizeBooking('upi', 'PAID ONLINE (QR)', {
            razorpayPaymentId: res.data.paymentId || qrOrder.orderId
          });
        }
      } catch {
        // Keep polling silently until paid or modal closed
      }
    }, 2500);

    return () => clearInterval(pollInterval);
  }, [isOpen, paymentMode, qrOrder?.orderId, paymentDone]);

  if (!isOpen || !bookingDetails) return null;

  // Cash at Exit confirmation handler
  const handleConfirmCashPayment = () => {
    setIsProcessingCash(true);
    setTimeout(() => {
      finalizeBooking('cash', 'PAY AT EXIT (CASH)');
    }, 800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card payment-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
        {/* Close Button */}
        <button className="modal-close-btn" onClick={onClose} aria-label="Close payment modal">
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="modal-header">
          <div className="badge-green">
            <ShieldCheck size={14} /> Secure Checkout
          </div>
          <h2 className="modal-title">Complete Payment</h2>
          <p className="modal-subtitle">
            Pay ₹{bookingDetails.totalFare} for Slot {bookingDetails.slotId} ({bookingDetails.durationMins} mins)
          </p>
        </div>

        {/* 2 Payment Method Selector Tabs */}
        <div className="payment-mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={paymentMode === 'upi'}
            className={`mode-btn ${paymentMode === 'upi' ? 'active' : ''}`}
            onClick={() => setPaymentMode('upi')}
          >
            <QrCode size={18} />
            <span>UPI / Dynamic QR</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={paymentMode === 'cash'}
            className={`mode-btn ${paymentMode === 'cash' ? 'active' : ''}`}
            onClick={() => setPaymentMode('cash')}
          >
            <Banknote size={18} />
            <span>Pay Cash at Exit</span>
          </button>
        </div>

        {/* PAYMENT CONTENT BODY */}
        <div className="payment-body">
          {/* UPI / DYNAMIC QR PAYMENT OPTION (Auto-generates pass upon payment) */}
          {paymentMode === 'upi' && (
            <div className="upi-payment-container animate-fade-in">
              <div className="qr-amount-lock-pill">
                Amount Locked: <strong>₹{bookingDetails.totalFare}.00</strong>
              </div>

              {qrLoading ? (
                <div className="qr-loading-box">
                  <RefreshCw size={28} className="spin text-green" />
                  <span>Generating Dynamic QR for ₹{bookingDetails.totalFare}...</span>
                </div>
              ) : paymentDone ? (
                <div className="qr-paid-box">
                  <CheckCircle2 size={44} className="text-green" />
                  <h4>Payment Received!</h4>
                  <p>Generating your Digital Parking Pass automatically...</p>
                </div>
              ) : (
                <>
                  <div className="qr-frame">
                    <QRCodeSVG
                      value={
                        qrOrder?.upiUri ||
                        buildUpiPaymentUri({
                          amount: bookingDetails.totalFare,
                          slotId: bookingDetails.slotId
                        })
                      }
                      size={200}
                      level="M"
                      includeMargin={true}
                    />
                  </div>

                  <div className="upi-instruction">
                    <Smartphone size={16} className="text-green inline-icon" />
                    <span>
                      Scan with <strong>GPay, PhonePe, or Paytm</strong> — automatically pre-fills{' '}
                      <strong>₹{bookingDetails.totalFare}</strong>
                    </span>
                  </div>

                  {qrOrder?.upiUri && (
                    <a href={qrOrder.upiUri} className="upi-deeplink-btn">
                      Open UPI App to Pay ₹{bookingDetails.totalFare}
                    </a>
                  )}

                  <div className="qr-polling-status" role="status">
                    <RefreshCw size={14} className="spin" />
                    <span>
                      Waiting for payment confirmation... Pass will generate automatically.
                    </span>
                  </div>

                  {qrOrder?.orderId && (
                    <div className="qr-order-ref">Order Ref: {qrOrder.orderId}</div>
                  )}
                </>
              )}

              {qrError && (
                <div className="payment-error-banner" role="alert" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                  <AlertCircle size={16} />
                  <span>{qrError}</span>
                </div>
              )}
            </div>
          )}

          {/* CASH PAYMENT OPTION */}
          {paymentMode === 'cash' && (
            <div className="cash-payment-container animate-fade-in">
              <div className="cash-icon-box">
                <Banknote size={40} className="text-green" />
              </div>
              <h4 className="cash-title">Pay ₹{bookingDetails.totalFare} in Cash at Exit</h4>
              <p className="cash-desc">
                Your parking slot is reserved immediately for car number{' '}
                <strong>{bookingDetails.carNo}</strong>. Show your digital parking pass at entrance
                and pay in cash when leaving the exit.
              </p>
            </div>
          )}
        </div>

        {/* Confirm Button ONLY on Cash at Exit tab */}
        {paymentMode === 'cash' && (
          <div className="payment-actions">
            <button
              className="btn-primary auth-submit-btn"
              onClick={handleConfirmCashPayment}
              disabled={isProcessingCash || paymentDone}
            >
              {isProcessingCash ? (
                <span>Reserving Slot...</span>
              ) : paymentDone ? (
                <span>
                  <CheckCircle2 size={18} /> Booking Confirmed!
                </span>
              ) : (
                <span>Confirm Cash Booking & Get Pass</span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
