import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import axios from 'axios';
import PaymentModal from '../components/PaymentModal';
import { ToastProvider } from '../context/ToastContext';

jest.mock('axios');

describe('PaymentModal Component (Dynamic QR + Auto Pass Generation)', () => {
  const bookingDetails = {
    slotId: 'EV-A-01',
    floorName: 'EV',
    mallName: 'Elante Mall, Chandigarh',
    mallId: 'elante-chandigarh',
    durationMins: 60,
    carNo: 'PB07BQ5589',
    totalFare: 180
  };

  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  test('renders 2 tabs (no separate Razorpay tab) and auto-generates pass when backend reports PAID', async () => {
    jest.useFakeTimers();
    const onPaymentSuccess = jest.fn();
    const onClose = jest.fn();

    axios.post.mockResolvedValueOnce({
      data: {
        orderId: 'qr_test_123',
        provider: 'upi_local',
        imageUrl: null,
        upiUri: 'upi://pay?pa=manavjindal328@okhdfcbank&pn=ParkAssist&am=180.00&cu=INR&tr=qr_test_123',
        status: 'PENDING'
      }
    });

    axios.get.mockResolvedValueOnce({
      data: {
        orderId: 'qr_test_123',
        status: 'PAID',
        paymentId: 'pay_rzp_999'
      }
    });

    render(
      <ToastProvider>
        <PaymentModal
          isOpen={true}
          onClose={onClose}
          bookingDetails={bookingDetails}
          onPaymentSuccess={onPaymentSuccess}
          currentUser={{ name: 'Manav', mobile: '+91 8847671807' }}
        />
      </ToastProvider>
    );

    // Only 2 tabs: UPI / Dynamic QR and Pay Cash at Exit
    expect(screen.getByRole('tab', { name: /UPI \/ Dynamic QR/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Pay Cash at Exit/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Razorpay$/i })).not.toBeInTheDocument();

    // No manual confirm button on QR tab
    expect(screen.queryByText(/Confirm & Get Parking Pass/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Order Ref: qr_test_123/i)).toBeInTheDocument();
    });

    // Advance polling timer (2.5s) -> backend returns PAID -> pass auto-generated
    await act(async () => {
      jest.advanceTimersByTime(2600);
    });

    await waitFor(() => {
      expect(screen.getByText(/Payment Received!/i)).toBeInTheDocument();
    });

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(onPaymentSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        razorpayPaymentId: 'pay_rzp_999',
        paymentStatus: 'PAID ONLINE (QR)'
      })
    );
  });

  test('switches to Pay Cash at Exit tab and confirms cash booking', async () => {
    jest.useFakeTimers();
    axios.post.mockResolvedValueOnce({
      data: {
        orderId: 'ORD-1',
        provider: 'upi_local',
        upiUri: 'upi://pay?pa=manavjindal328@okhdfcbank&am=180.00&cu=INR',
        status: 'PENDING'
      }
    });

    const onPaymentSuccess = jest.fn();

    render(
      <ToastProvider>
        <PaymentModal
          isOpen={true}
          onClose={jest.fn()}
          bookingDetails={bookingDetails}
          onPaymentSuccess={onPaymentSuccess}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('tab', { name: /Pay Cash at Exit/i }));
    expect(screen.getByText(/Pay ₹180 in Cash at Exit/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Confirm Cash Booking & Get Pass/i));
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(onPaymentSuccess).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentStatus: 'PAY AT EXIT (CASH)'
      })
    );
  });
});
