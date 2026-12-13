/**
 * @file UserDashboard.jsx
 * @description Live User Parking Dashboard & Booking History.
 * Features:
 *  - Real-time analytics (Active Passes, Total Bookings, Total Spent in ₹)
 *  - CRUD actions on active booking: Update (Extend +30m) & Delete (Cancel Booking)
 *  - Debounced Search, Status Filtering, Sorting, and Pagination
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  User,
  Car,
  Clock,
  ShieldCheck,
  Ticket,
  History,
  Search,
  PlusCircle,
  Trash2,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useParking } from '../context/ParkingContext';
import { useToast } from '../context/ToastContext';
import { useParkingStore } from '../store/useParkingStore';
import { useDebounce } from '../hooks/useDebounce';
import './UserDashboard.css';

const ITEMS_PER_PAGE = 5;

export default function UserDashboard({ isOpen, onClose }) {
  const { currentUser } = useAuth();
  const { activeTicket, extendActiveTicket, cancelActiveBooking } = useParking();
  const { showToast } = useToast();
  const bookingHistory = useParkingStore((state) => state.bookingHistory);
  const updateBookingInHistory = useParkingStore((state) => state.updateBookingInHistory);
  const cancelBookingInHistory = useParkingStore((state) => state.cancelBookingInHistory);

  // Local UI state: Search (debounced), Filter, Sort, Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'Active' | 'Completed' | 'Cancelled'
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'amount_desc' | 'amount_asc'
  const [currentPage, setCurrentPage] = useState(1);

  // Reset to page 1 when search/filter/sort changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, statusFilter, sortBy]);

  const currentCarNo = currentUser?.carNo
    ? currentUser.carNo.trim().replace(/\s+/g, '').toUpperCase()
    : '';

  const userActiveTicket = useMemo(() => {
    if (!currentUser || !activeTicket) return null;
    const ticketCar = (activeTicket.carNo || '').trim().replace(/\s+/g, '').toUpperCase();
    const matchesCar = !ticketCar || ticketCar === currentCarNo;
    const notExpired = (activeTicket.endTimestamp || activeTicket.expiryTimestamp || 0) > Date.now();
    return matchesCar && notExpired ? activeTicket : null;
  }, [currentUser, activeTicket, currentCarNo]);

  // Filter booking history strictly for this user's vehicle
  const userHistory = useMemo(() => {
    if (!currentCarNo) return [];
    return bookingHistory.filter((item) => {
      const itemCarNo = (item.carNo || '').trim().replace(/\s+/g, '').toUpperCase();
      return itemCarNo === currentCarNo;
    });
  }, [bookingHistory, currentCarNo]);

  const getPassStatus = (item) => {
    if (item.status === 'Cancelled') return 'Cancelled';
    if (userActiveTicket && userActiveTicket.ticketId === item.id) {
      return 'Active';
    }
    return 'Completed';
  };

  // Apply Search + Status Filter + Sorting (memoized)
  const processedHistory = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();

    const filtered = userHistory
      .map((item) => ({ ...item, computedStatus: getPassStatus(item) }))
      .filter((item) => {
        if (statusFilter !== 'All' && item.computedStatus !== statusFilter) return false;
        if (!term) return true;
        return (
          (item.id || '').toLowerCase().includes(term) ||
          (item.mallName || '').toLowerCase().includes(term) ||
          (item.slotId || '').toLowerCase().includes(term)
        );
      });

    const sorted = [...filtered];
    if (sortBy === 'oldest') {
      sorted.reverse();
    } else if (sortBy === 'amount_desc') {
      sorted.sort((a, b) => (b.amount || 0) - (a.amount || 0));
    } else if (sortBy === 'amount_asc') {
      sorted.sort((a, b) => (a.amount || 0) - (b.amount || 0));
    }

    return sorted;
  }, [userHistory, debouncedSearch, statusFilter, sortBy, userActiveTicket]);

  const totalPages = Math.max(1, Math.ceil(processedHistory.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedHistory = processedHistory.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  const totalSpent = useMemo(
    () =>
      userHistory
        .filter((b) => b.status !== 'Cancelled')
        .reduce((acc, b) => acc + (b.amount || b.totalFare || 0), 0),
    [userHistory]
  );

  // CRUD Update Handler: Extend +30m
  const handleExtendBooking = () => {
    const updated = extendActiveTicket?.(30, 40);
    if (updated) {
      updateBookingInHistory(updated.ticketId, {
        amount: updated.totalFare,
        endTimestamp: updated.endTimestamp
      });
      showToast(`Extended Slot ${updated.slotId} by 30 mins (+₹40).`, 'success');
    }
  };

  // CRUD Delete Handler: Cancel Active Booking
  const handleCancelBooking = () => {
    const cancelledId = cancelActiveBooking?.();
    if (cancelledId) {
      cancelBookingInHistory(cancelledId);
      showToast(`Booking ${cancelledId} cancelled and slot released.`, 'warning');
    }
  };

  if (!isOpen) return null;

  if (!currentUser) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card dashboard-modal animate-fade-in"
          onClick={(e) => e.stopPropagation()}
          style={{ maxWidth: 440 }}
        >
          <button className="modal-close-btn" onClick={onClose} aria-label="Close dashboard">
            <X size={20} />
          </button>
          <div style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                backgroundColor: '#f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1rem',
                color: '#64748b'
              }}
            >
              <User size={28} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem' }}>
              Parking Dashboard
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              Please log in or register with your vehicle number to access your parking passes, live timers, and booking history.
            </p>
            <button className="btn-primary" onClick={onClose} style={{ width: '100%' }}>
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dashboard-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
        {/* Close Button */}
        <button className="modal-close-btn" onClick={onClose} aria-label="Close dashboard">
          <X size={20} />
        </button>

        {/* Dashboard Header */}
        <div className="dashboard-header">
          <div className="dashboard-avatar">
            <User size={24} />
          </div>
          <div>
            <h2 className="modal-title">{currentUser.name} - Parking Dashboard</h2>
            <p className="modal-subtitle">
              <Car size={13} className="inline-icon" /> Registered Vehicle: <strong>{currentUser.carNo}</strong> • {currentUser.mobile}
            </p>
          </div>
        </div>

        {/* Analytics Counter Cards */}
        <div className="dashboard-stats-grid">
          <div className="dash-stat-card">
            <Ticket size={20} className="dash-stat-icon green" />
            <div className="dash-stat-info">
              <span className="dash-stat-val">{userActiveTicket ? '1 Active' : '0 Active'}</span>
              <span className="dash-stat-lbl">Current Passes</span>
            </div>
          </div>

          <div className="dash-stat-card">
            <History size={20} className="dash-stat-icon blue" />
            <div className="dash-stat-info">
              <span className="dash-stat-val">{userHistory.length}</span>
              <span className="dash-stat-lbl">Total Bookings</span>
            </div>
          </div>

          <div className="dash-stat-card">
            <span className="dash-stat-icon amber" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
              ₹
            </span>
            <div className="dash-stat-info">
              <span className="dash-stat-val">₹{totalSpent}</span>
              <span className="dash-stat-lbl">Total Spent</span>
            </div>
          </div>
        </div>

        {/* Active Booking Spotlight + CRUD Actions */}
        {userActiveTicket ? (
          <div className="active-pass-spotlight">
            <div className="spotlight-badge">
              <Clock size={14} /> Active Reservation
            </div>
            <div className="spotlight-body">
              <div>
                <h4 className="spotlight-mall">{userActiveTicket.mallName}</h4>
                <div className="spotlight-slot">
                  Slot: <strong>{userActiveTicket.slotId}</strong> ({userActiveTicket.floorName})
                </div>
                <div className="spotlight-time">
                  Window: {userActiveTicket.formattedStartTime || userActiveTicket.startTime} -{' '}
                  {userActiveTicket.formattedEndTime || userActiveTicket.endTime} ({userActiveTicket.durationMins} mins)
                </div>
              </div>
              <div className="spotlight-fare">₹{userActiveTicket.totalFare}</div>
            </div>

            {/* CRUD Update & Delete Actions */}
            <div className="spotlight-crud-actions">
              <button type="button" className="btn-crud-extend" onClick={handleExtendBooking}>
                <PlusCircle size={15} />
                <span>Extend +30m (+₹40)</span>
              </button>
              <button type="button" className="btn-crud-cancel" onClick={handleCancelBooking}>
                <Trash2 size={15} />
                <span>Cancel Booking</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="no-active-pass-banner">
            <ShieldCheck size={18} className="text-green" />
            <span>No active parking session right now. Click any green slot on the map to reserve!</span>
          </div>
        )}

        {/* Booking History Toolbar: Search (Debounced), Filter, Sort */}
        <div className="history-section">
          <div className="history-header-row">
            <h4 className="history-heading">Recent Booking History</h4>
            <div className="history-controls">
              <div className="history-search-box">
                <Search size={14} className="history-search-icon" />
                <input
                  type="text"
                  placeholder="Search pass, mall, slot..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search booking history"
                />
              </div>

              <select
                className="history-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                className="history-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort bookings"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="amount_desc">Amount: High to Low</option>
                <option value="amount_asc">Amount: Low to High</option>
              </select>
            </div>
          </div>

          <div className="history-table-wrapper">
            {paginatedHistory.length === 0 ? (
              <p className="empty-history-text">
                {userHistory.length === 0
                  ? 'No previous bookings found.'
                  : 'No bookings match your search or filter.'}
              </p>
            ) : (
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Pass ID</th>
                    <th>Mall</th>
                    <th>Slot</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedHistory.map((item, idx) => (
                    <tr key={`${item.id || 'hist'}-${idx}`}>
                      <td className="font-mono">{item.id}</td>
                      <td>{item.mallName}</td>
                      <td className="font-bold">{item.slotId}</td>
                      <td>{item.date}</td>
                      <td className="text-green font-bold">₹{item.amount}</td>
                      <td>
                        <span
                          className={`status-pill ${
                            item.computedStatus === 'Active'
                              ? 'active'
                              : item.computedStatus === 'Cancelled'
                              ? 'cancelled'
                              : 'completed'
                          }`}
                        >
                          {item.computedStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Controls */}
          {processedHistory.length > ITEMS_PER_PAGE && (
            <div className="history-pagination">
              <button
                type="button"
                className="page-btn"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} /> Prev
              </button>
              <span className="page-indicator">
                Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                className="page-btn"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                Next <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
