import { useEffect, useId, useRef } from 'react';
import { formatIstTimeRange } from '../utils/datetime';

export default function ConflictDialog({
  isOpen,
  title,
  message,
  unavailableAttendees = [],
  recommendedRooms = [],
  hasTimeWindow = false,
  attendeesCount = null,
  onSelectAndRetry,
  onClose,
  isPending = false,
}) {
  const titleId = useId();
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    previousFocusRef.current = document.activeElement;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isPending) {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, isPending, onClose]);

  if (!isOpen) return null;

  const hasAttendeeConflict = unavailableAttendees.length > 0;
  const showRecommendations = !hasAttendeeConflict;

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isPending) {
          onClose?.();
        }
      }}
    >
      <div
        className="dialog-card conflict-dialog-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="conflict-dialog-header">
          <h2 id={titleId} className="dialog-title">
            {title}
          </h2>
          <p className="conflict-dialog-message">{message}</p>
        </div>

        {hasAttendeeConflict ? (
          <div className="conflict-section" aria-label="Unavailable attendees">
            <p className="conflict-section-label">Unavailable attendees</p>
            <ul className="conflict-attendee-list">
              {unavailableAttendees.map((item) => (
                <li key={`${item.attendee_name}-${item.conflicting_booking_id}`} className="conflict-attendee-item">
                  <strong>{item.attendee_name}</strong>
                  <span className="conflict-attendee-meta">
                    Busy in {item.room_name} ({formatIstTimeRange(item.start_at, item.end_at)} · {item.conflicting_title})
                  </span>
                </li>
              ))}
            </ul>
            <p className="conflict-note">
              Changing rooms will not resolve attendee conflicts. Adjust the time slot or update the selected attendees.
            </p>
          </div>
        ) : null}

        {showRecommendations ? (
          <div className="conflict-section" aria-label="Recommended alternative rooms">
            <p className="conflict-section-label">
              {recommendedRooms.length > 0
                ? 'Recommended rooms (smallest suitable capacity first)'
                : 'No suitable alternative rooms'}
            </p>
            {recommendedRooms.length > 0 ? (
              <div className="conflict-room-list">
                {recommendedRooms.map((room) => (
                  <div key={room.id} className="conflict-room-option">
                    <div className="conflict-room-info">
                      <span className="conflict-room-name">{room.name}</span>
                      <span className="conflict-room-meta">
                        {room.capacity} seats · {room.location}
                      </span>
                      <span className="availability-pill">
                        {hasTimeWindow ? 'Available for full slot' : 'Fits capacity'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      onClick={() => onSelectAndRetry?.(room)}
                      disabled={isPending}
                    >
                      Select &amp; Retry
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="conflict-note">
                {attendeesCount
                  ? `No other active rooms accommodate ${attendeesCount} attendees for this time slot. Try another date or time.`
                  : 'No other active rooms are available for this time slot. Try another date or time.'}
              </p>
            )}
          </div>
        ) : null}

        <div className="dialog-actions">
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-utility"
            onClick={onClose}
            disabled={isPending}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
