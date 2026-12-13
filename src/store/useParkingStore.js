/**
 * @file useParkingStore.js
 * @description Zustand Store Implementation.
 * Demonstrates modern atomic state management (Intro to Zustand vs Context API) for academic evaluation.
 * Zustand avoids unnecessary component re-renders through selector-based subscriptions:
 * `const history = useParkingStore(state => state.bookingHistory)`
 */

import { create } from 'zustand';

// Safely loads existing history and ensures past bookings are marked 'Completed'
const loadCleanInitialHistory = () => {
  try {
    const raw = localStorage.getItem('parkassist_history');
    if (!raw) return [];
    
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];

    // Migrate all previous bookings to 'Completed' and bind legacy items to PB07BQ5589
    const cleaned = items.map((item) => ({
      ...item,
      status: 'Completed',
      carNo: (item.carNo || 'PB07BQ5589').trim().replace(/\s+/g, '').toUpperCase()
    }));

    localStorage.setItem('parkassist_history', JSON.stringify(cleaned));
    return cleaned;
  } catch {
    return [];
  }
};

export const useParkingStore = create((set, get) => ({
  // Recent searches state
  recentSearches: ['Elante Mall, Chandigarh', 'CP67 Mall, Mohali'],

  // User booking history log (starts empty for new installations/accounts)
  bookingHistory: loadCleanInitialHistory(),

  // Actions
  addSearchQuery: (query) =>
    set((state) => {
      const filtered = state.recentSearches.filter((s) => s !== query);
      return { recentSearches: [query, ...filtered].slice(0, 5) };
    }),

  addBookingToHistory: (ticket) =>
    set((state) => {
      const carNo = (ticket.carNo || '').trim().replace(/\s+/g, '').toUpperCase();
      const newHistoryItem = {
        id: ticket.ticketId,
        carNo: carNo,
        mallName: ticket.mallName,
        slotId: ticket.slotId,
        date: ticket.bookingDate || new Date().toISOString().split('T')[0],
        amount: ticket.totalFare,
        paymentId: ticket.razorpayPaymentId || null,
        endTimestamp: ticket.endTimestamp || ticket.expiryTimestamp,
        status: 'Active'
      };

      // Any other previous booking for this car is marked Completed
      const previousHistory = state.bookingHistory.map((item) => {
        if (item.carNo === carNo && item.status !== 'Cancelled') {
          return { ...item, status: 'Completed' };
        }
        return item;
      });

      const updatedHistory = [newHistoryItem, ...previousHistory];
      localStorage.setItem('parkassist_history', JSON.stringify(updatedHistory));
      return { bookingHistory: updatedHistory };
    }),

  // CRUD (Update): Update an existing booking entry (e.g., after extending duration)
  updateBookingInHistory: (ticketId, updates) =>
    set((state) => {
      const updatedHistory = state.bookingHistory.map((item) =>
        item.id === ticketId ? { ...item, ...updates } : item
      );
      localStorage.setItem('parkassist_history', JSON.stringify(updatedHistory));
      return { bookingHistory: updatedHistory };
    }),

  // CRUD (Delete/Cancel): Mark a booking as Cancelled
  cancelBookingInHistory: (ticketId) =>
    set((state) => {
      const updatedHistory = state.bookingHistory.map((item) =>
        item.id === ticketId ? { ...item, status: 'Cancelled' } : item
      );
      localStorage.setItem('parkassist_history', JSON.stringify(updatedHistory));
      return { bookingHistory: updatedHistory };
    }),

  clearHistory: () => {
    localStorage.removeItem('parkassist_history');
    set({ bookingHistory: [] });
  }
}));
