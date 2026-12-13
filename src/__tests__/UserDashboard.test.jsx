import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import UserDashboard from '../components/UserDashboard';
import { useAuth } from '../context/AuthContext';
import { useParking } from '../context/ParkingContext';
import { useParkingStore } from '../store/useParkingStore';
import { ToastProvider } from '../context/ToastContext';

jest.mock('../context/AuthContext', () => ({
  useAuth: jest.fn()
}));

jest.mock('../context/ParkingContext', () => ({
  useParking: jest.fn()
}));

describe('UserDashboard Component', () => {
  const mockUser = {
    name: 'Manav Jindal',
    carNo: 'PB07BQ5589',
    mobile: '+91 8847671807'
  };

  const mockActiveTicket = {
    ticketId: 'PA-100001',
    mallId: 'elante-chandigarh',
    mallName: 'Elante Mall, Chandigarh',
    slotId: 'B1-A-01',
    floorName: 'B1',
    carNo: 'PB07BQ5589',
    formattedStartTime: '02:00 PM',
    formattedEndTime: '03:00 PM',
    durationMins: 60,
    totalFare: 80,
    endTimestamp: Date.now() + 3600000
  };

  beforeEach(() => {
    localStorage.clear();
    useParkingStore.setState({
      bookingHistory: [
        { id: 'PA-100001', carNo: 'PB07BQ5589', mallName: 'Elante Mall, Chandigarh', slotId: 'B1-A-01', date: '2026-12-01', amount: 80, status: 'Active' },
        { id: 'PA-100002', carNo: 'PB07BQ5589', mallName: 'CP67 Mall, Mohali', slotId: 'EV-A-02', date: '2026-11-28', amount: 150, status: 'Completed' },
        { id: 'PA-100003', carNo: 'PB07BQ5589', mallName: 'Elante Mall, Chandigarh', slotId: 'B2-B-03', date: '2026-11-25', amount: 50, status: 'Completed' },
        { id: 'PA-100004', carNo: 'PB07BQ5589', mallName: 'Elante Mall, Chandigarh', slotId: 'GF-A-04', date: '2026-11-20', amount: 30, status: 'Completed' },
        { id: 'PA-100005', carNo: 'PB07BQ5589', mallName: 'CP67 Mall, Mohali', slotId: 'B1-C-05', date: '2026-11-15', amount: 110, status: 'Completed' },
        { id: 'PA-100006', carNo: 'PB07BQ5589', mallName: 'Elante Mall, Chandigarh', slotId: 'B1-D-06', date: '2026-11-10', amount: 60, status: 'Cancelled' }
      ]
    });
  });

  test('shows login prompt when user is not authenticated', () => {
    useAuth.mockReturnValue({ currentUser: null });
    useParking.mockReturnValue({ activeTicket: null });

    render(
      <ToastProvider>
        <UserDashboard isOpen={true} onClose={jest.fn()} />
      </ToastProvider>
    );

    expect(screen.getByText(/Please log in or register/i)).toBeInTheDocument();
  });

  test('renders analytics stats, pagination, filtering, and sorting', () => {
    jest.useFakeTimers();
    useAuth.mockReturnValue({ currentUser: mockUser });
    useParking.mockReturnValue({
      activeTicket: mockActiveTicket,
      extendActiveTicket: jest.fn(),
      cancelActiveBooking: jest.fn()
    });

    render(
      <ToastProvider>
        <UserDashboard isOpen={true} onClose={jest.fn()} />
      </ToastProvider>
    );

    // 1 Active pass, 6 total bookings, ₹420 spent (excluding ₹60 cancelled)
    expect(screen.getByText('1 Active')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('₹420')).toBeInTheDocument();

    // Pagination: page 1 of 2
    expect(screen.getByText(/Page/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Next page'));
    expect(screen.getByText('PA-100006')).toBeInTheDocument();

    // Filter by Cancelled
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Cancelled' } });
    expect(screen.getByText('PA-100006')).toBeInTheDocument();
    expect(screen.queryByText('PA-100001')).not.toBeInTheDocument();

    // Reset filter and test debounced search
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'All' } });
    fireEvent.change(screen.getByLabelText('Search booking history'), { target: { value: 'EV-A-02' } });

    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.getByText('PA-100002')).toBeInTheDocument();
    expect(screen.queryByText('PA-100001')).not.toBeInTheDocument();
    jest.useRealTimers();
  });

  test('supports CRUD Extend +30m and Cancel Booking actions', () => {
    const extendMock = jest.fn(() => ({ ...mockActiveTicket, totalFare: 120, durationMins: 90 }));
    const cancelMock = jest.fn(() => 'PA-100001');

    useAuth.mockReturnValue({ currentUser: mockUser });
    useParking.mockReturnValue({
      activeTicket: mockActiveTicket,
      extendActiveTicket: extendMock,
      cancelActiveBooking: cancelMock
    });

    render(
      <ToastProvider>
        <UserDashboard isOpen={true} onClose={jest.fn()} />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText(/Extend \+30m/i));
    expect(extendMock).toHaveBeenCalledWith(30, 40);

    fireEvent.click(screen.getByText(/Cancel Booking/i));
    expect(cancelMock).toHaveBeenCalled();
    expect(useParkingStore.getState().bookingHistory[0].status).toBe('Cancelled');
  });
});
