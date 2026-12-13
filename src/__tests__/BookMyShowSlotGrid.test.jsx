import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import BookMyShowSlotGrid from '../components/BookMyShowSlotGrid';
import { INITIAL_MALLS } from '../data/mallsData';

describe('BookMyShowSlotGrid Component', () => {
  test('progressively lazy-loads floors and allows loading remaining floors', () => {
    const mall = INITIAL_MALLS[0];
    const onSelectSlot = jest.fn();

    render(
      <BookMyShowSlotGrid
        mall={mall}
        selectedSlot={null}
        onSelectSlot={onSelectSlot}
        activeTicket={null}
      />
    );

    // Initially renders first 2 floors (EV and B1)
    expect(screen.getByText(/EV Dedicated Floor/i)).toBeInTheDocument();
    expect(screen.getByText(/Basement 1 \(B1\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Ground Floor \(GF\)/i)).not.toBeInTheDocument();

    // Click Load Remaining Floors
    fireEvent.click(screen.getByText(/Load Remaining Floors/i));
    expect(screen.getByText(/Ground Floor \(GF\)/i)).toBeInTheDocument();
  });

  test('filters EV chargers and triggers onSelectSlot for available slots', () => {
    const mall = INITIAL_MALLS[0];
    const onSelectSlot = jest.fn();

    render(
      <BookMyShowSlotGrid
        mall={mall}
        selectedSlot={null}
        onSelectSlot={onSelectSlot}
        activeTicket={null}
      />
    );

    fireEvent.click(screen.getByText('EV Chargers'));
    const evSlotBtn = screen.getByLabelText('Parking slot EV-B-01');
    fireEvent.click(evSlotBtn);
    expect(onSelectSlot).toHaveBeenCalledTimes(1);
    expect(onSelectSlot.mock.calls[0][0].id).toBe('EV-B-01');
  });
});
