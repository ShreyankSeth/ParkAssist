/**
 * @file BookMyShowSlotGrid.jsx
 * @description Cinema/BookMyShow-style Parking Slot Matrix Component.
 * Performance & UI features:
 *  - React.memo on SlotButton to prevent unnecessary slot re-renders on selection.
 *  - Progressive / lazy floor loading via IntersectionObserver + Load More trigger.
 *  - Slot filtering (All, Available Only, EV Chargers Only) via useMemo.
 */

import React, { useState, useMemo, useEffect, useRef, memo } from 'react';
import { Zap, Filter, ChevronDown } from 'lucide-react';
import './BookMyShowSlotGrid.css';

const SlotButton = memo(function SlotButton({
  slot,
  isSelected,
  isMySlot,
  baseRate30Min,
  onSelectSlot,
  isDimmed
}) {
  const isBooked = slot.status === 'booked';

  let stateClass = 'available';
  if (isSelected) stateClass = 'selected';
  else if (isMySlot) stateClass = 'my-slot';
  else if (isBooked) stateClass = 'booked';

  return (
    <button
      disabled={isBooked}
      className={`bms-slot-box ${stateClass} ${isDimmed ? 'dimmed-slot' : ''}`}
      onClick={() => onSelectSlot(slot)}
      aria-label={`Parking slot ${slot.id}`}
      title={
        isMySlot
          ? `Slot ${slot.id}: Reserved by You!`
          : isBooked
          ? `Slot ${slot.id}: Already Booked`
          : `Slot ${slot.id}: Click to Reserve (₹${baseRate30Min}/30m)`
      }
    >
      <span className="slot-num">{slot.displayNumber}</span>
      {slot.hasEvCharger && <span className="mini-ev-bolt">⚡</span>}
    </button>
  );
});

export default function BookMyShowSlotGrid({
  mall,
  selectedSlot,
  onSelectSlot,
  activeTicket
}) {
  const [slotFilter, setSlotFilter] = useState('all'); // 'all' | 'available' | 'ev'
  const [visibleFloorsCount, setVisibleFloorsCount] = useState(2);
  const sentinelRef = useRef(null);

  // Reset progressive lazy floor count when mall or filter changes
  useEffect(() => {
    setVisibleFloorsCount(2);
  }, [mall?.id, slotFilter]);

  const filteredFloors = useMemo(() => {
    if (!mall?.floors) return [];
    if (slotFilter === 'ev') {
      return mall.floors.filter(
        (floor) => floor.isEvFloor || floor.slots.some((s) => s.hasEvCharger)
      );
    }
    return mall.floors;
  }, [mall, slotFilter]);

  // Progressive lazy loading of floors on scroll using IntersectionObserver
  useEffect(() => {
    if (visibleFloorsCount >= filteredFloors.length) return;
    if (typeof IntersectionObserver === 'undefined' || !sentinelRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleFloorsCount((prev) => Math.min(prev + 1, filteredFloors.length));
        }
      },
      { rootMargin: '120px' }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [visibleFloorsCount, filteredFloors.length]);

  if (!mall || !mall.floors) return null;

  const floorsToRender = filteredFloors.slice(0, visibleFloorsCount);
  const hasMoreFloors = visibleFloorsCount < filteredFloors.length;

  const isSlotDimmed = (slot) => {
    if (slotFilter === 'available') return slot.status === 'booked';
    if (slotFilter === 'ev') return !slot.hasEvCharger;
    return false;
  };

  return (
    <div className="bms-container section-spacer">
      {/* BMS Legend + Filter Controls Bar */}
      <div className="bms-toolbar">
        <div className="bms-legend-bar">
          <div className="bms-legend-item">
            <div className="bms-slot-box sample available">01</div>
            <span>Available (Green Outline)</span>
          </div>

          <div className="bms-legend-item">
            <div className="bms-slot-box sample my-slot">02</div>
            <span>Booked By You (Blue Outline)</span>
          </div>

          <div className="bms-legend-item">
            <div className="bms-slot-box sample booked">03</div>
            <span>Already Booked (Light Grey)</span>
          </div>

          <div className="bms-legend-item">
            <span className="ev-legend-icon">⚡</span>
            <span>EV Fast Charger</span>
          </div>
        </div>

        <div className="bms-filter-pills" role="group" aria-label="Filter parking slots">
          <span className="filter-label">
            <Filter size={14} /> Filter:
          </span>
          <button
            type="button"
            className={`filter-pill ${slotFilter === 'all' ? 'active' : ''}`}
            onClick={() => setSlotFilter('all')}
          >
            All Floors
          </button>
          <button
            type="button"
            className={`filter-pill ${slotFilter === 'available' ? 'active' : ''}`}
            onClick={() => setSlotFilter('available')}
          >
            Available Only
          </button>
          <button
            type="button"
            className={`filter-pill ${slotFilter === 'ev' ? 'active' : ''}`}
            onClick={() => setSlotFilter('ev')}
          >
            <Zap size={13} /> EV Chargers
          </button>
        </div>
      </div>

      {/* PROGRESSIVELY LAZY-LOADED FLOORS */}
      <div className="bms-all-floors-wrapper">
        {floorsToRender.map((floor) => {
          const isEv = floor.isEvFloor;

          return (
            <div key={floor.code} className={`bms-floor-card ${isEv ? 'ev-floor-theme' : ''}`}>
              {/* Floor Header Bar */}
              <div className="bms-floor-header">
                <div className="bms-floor-title-group">
                  <h4 className="bms-floor-name">{floor.name}</h4>
                  {isEv && (
                    <span className="bms-ev-pill">
                      <Zap size={13} /> Dedicated EV Zone • High-Speed Charging
                    </span>
                  )}
                </div>

                <div className="bms-floor-pricing-badge">
                  <span className="price-tag">₹{floor.baseRate30Min} / 30m</span>
                  <span className="price-sub">
                    {isEv ? '(Higher EV Rate + Power Included)' : '(Standard Rate)'}
                  </span>
                </div>
              </div>

              {/* Floor Rows Container (Rows A, B, C...) */}
              <div className="bms-rows-container">
                {floor.rows.map((row) => (
                  <div key={row.letter} className="bms-row-line">
                    <div className="bms-row-letter">{row.letter}</div>

                    {/* Left Bay Slots */}
                    <div className="bms-bay left-bay">
                      {row.leftBay.map((slot) => (
                        <SlotButton
                          key={slot.id}
                          slot={slot}
                          isSelected={selectedSlot?.id === slot.id}
                          isMySlot={Boolean(
                            activeTicket &&
                              slot.status === 'booked' &&
                              activeTicket.slotId === slot.id
                          )}
                          baseRate30Min={floor.baseRate30Min}
                          onSelectSlot={onSelectSlot}
                          isDimmed={isSlotDimmed(slot)}
                        />
                      ))}
                    </div>

                    {/* Central Aisle / Driveway */}
                    <div className="bms-aisle">
                      <span className="aisle-line"></span>
                    </div>

                    {/* Right Bay Slots */}
                    <div className="bms-bay right-bay">
                      {row.rightBay.map((slot) => (
                        <SlotButton
                          key={slot.id}
                          slot={slot}
                          isSelected={selectedSlot?.id === slot.id}
                          isMySlot={Boolean(
                            activeTicket &&
                              slot.status === 'booked' &&
                              activeTicket.slotId === slot.id
                          )}
                          baseRate30Min={floor.baseRate30Min}
                          onSelectSlot={onSelectSlot}
                          isDimmed={isSlotDimmed(slot)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Way to Elevator / Driveway Indicator */}
              <div className="bms-driveway-indicator">
                <span>◀ DRIVEWAY ENTRY & ELEVATOR ACCESS ▶</span>
              </div>
            </div>
          );
        })}

        {hasMoreFloors && (
          <div ref={sentinelRef} className="lazy-floors-loader">
            <button
              type="button"
              className="btn-load-more-floors"
              onClick={() => setVisibleFloorsCount(filteredFloors.length)}
            >
              <ChevronDown size={16} />
              <span>
                Load Remaining Floors ({filteredFloors.length - visibleFloorsCount} more)
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
