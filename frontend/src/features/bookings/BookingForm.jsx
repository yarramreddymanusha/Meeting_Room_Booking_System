import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchRoomAvailability } from '../../api/rooms';
import { toIstIsoString } from '../../utils/datetime';

export default function BookingForm({
  mode = 'create',
  bookingId = null,
  rooms = [],
  initialValues,
  onSubmit,
  isPending = false,
  submitError = null,
  isSubmitDisabled = false,
  submitLabel,
  noticeMessage = '',
}) {
  const [values, setValues] = useState({
    employee_name: initialValues?.employee_name ?? '',
    title: initialValues?.title ?? '',
    room_id: initialValues?.room_id ?? '',
    date: initialValues?.date ?? '',
    start_time: initialValues?.start_time ?? '',
    end_time: initialValues?.end_time ?? '',
    attendees: initialValues?.attendees ?? '',
  });
  const [clientErrors, setClientErrors] = useState({});
  const [hiddenServerFields, setHiddenServerFields] = useState({});
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const submitLockRef = useRef(false);

  useEffect(() => {
    setHiddenServerFields({});
    setIsBannerDismissed(false);
  }, [submitError]);

  useEffect(() => {
    if (!isPending) {
      submitLockRef.current = false;
    }
  }, [isPending, submitError]);

  const selectedRoom = rooms.find(
    (room) => String(room.id) === String(values.room_id),
  );

  const trimmedAttendeesValue = String(values.attendees).trim();
  const attendeesCount = /^[1-9]\d*$/.test(trimmedAttendeesValue)
    ? Number(trimmedAttendeesValue)
    : null;
  const isCapacityExceeded = Boolean(
    selectedRoom && attendeesCount !== null && attendeesCount > selectedRoom.capacity,
  );

  const trimmedDateValue = values.date.trim();
  const trimmedStartValue = values.start_time.trim();
  const trimmedEndValue = values.end_time.trim();
  let windowStartIso = '';
  let windowEndIso = '';
  let isValidFutureWindow = false;
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(trimmedDateValue) &&
    /^\d{2}:\d{2}$/.test(trimmedStartValue) &&
    /^\d{2}:\d{2}$/.test(trimmedEndValue)
  ) {
    windowStartIso = toIstIsoString(trimmedDateValue, trimmedStartValue);
    windowEndIso = toIstIsoString(trimmedDateValue, trimmedEndValue);
    const startMs = Date.parse(windowStartIso);
    const endMs = Date.parse(windowEndIso);
    const floorNowMs = Math.floor(Date.now() / 60000) * 60000;
    isValidFutureWindow =
      !Number.isNaN(startMs) &&
      !Number.isNaN(endMs) &&
      endMs > startMs &&
      startMs >= floorNowMs;
  }

  const availabilityQuery = useQuery({
    queryKey: [
      'availability',
      values.room_id || null,
      attendeesCount || 1,
      isValidFutureWindow ? windowStartIso : null,
      isValidFutureWindow ? windowEndIso : null,
      bookingId || null,
    ],
    queryFn: () =>
      fetchRoomAvailability({
        roomId: values.room_id,
        minCapacity: attendeesCount || 1,
        startAt: windowStartIso,
        endAt: windowEndIso,
        excludeBookingId: bookingId || undefined,
      }),
    enabled: Boolean(selectedRoom && isValidFutureWindow),
    staleTime: 10_000,
    retry: false,
  });

  const rawAvailability = availabilityQuery.data;
  const availability =
    rawAvailability &&
    typeof rawAvailability === 'object' &&
    !Array.isArray(rawAvailability) &&
    typeof rawAvailability.selected_room_available === 'boolean' &&
    Array.isArray(rawAvailability.alternatives)
      ? rawAvailability
      : null;

  const serverFields =
    submitError?.fields && typeof submitError.fields === 'object'
      ? submitError.fields
      : {};

  const visibleServerFields = {};
  for (const [key, msg] of Object.entries(serverFields)) {
    if (!hiddenServerFields[key]) {
      visibleServerFields[key] = msg;
    }
  }

  const fieldErrors = {
    ...visibleServerFields,
    ...clientErrors,
  };

  const handleChange = (fieldName, nextValue) => {
    setValues((prev) => ({
      ...prev,
      [fieldName]: nextValue,
    }));

    if (
      fieldName === 'room_id' ||
      fieldName === 'date' ||
      fieldName === 'start_time' ||
      fieldName === 'end_time' ||
      fieldName === 'attendees'
    ) {
      setIsBannerDismissed(true);
    }

    setClientErrors((prev) => {
      const next = { ...prev };
      delete next[fieldName];
      if (fieldName === 'start_time') delete next.start_at;
      if (fieldName === 'end_time') delete next.end_at;
      if (fieldName === 'date') {
        delete next.start_at;
        delete next.end_at;
      }
      if (fieldName === 'room_id') delete next.attendees;
      return next;
    });

    setHiddenServerFields((prev) => {
      const next = { ...prev, [fieldName]: true };
      if (fieldName === 'start_time') next.start_at = true;
      if (fieldName === 'end_time') next.end_at = true;
      if (fieldName === 'date') {
        next.start_at = true;
        next.end_at = true;
      }
      if (fieldName === 'room_id') next.attendees = true;
      return next;
    });
  };

  const handleSelectSuggestedRoom = (altRoom) => {
    handleChange('room_id', String(altRoom.id));
    setIsBannerDismissed(true);
  };

  const validateAndBuildPayload = () => {
    const errors = {};

    const trimmedEmployeeName = values.employee_name.trim();
    if (!trimmedEmployeeName) {
      errors.employee_name = 'Employee name is required.';
    } else if (trimmedEmployeeName.length > 100) {
      errors.employee_name = 'Employee name must be 100 characters or fewer.';
    }

    const trimmedTitle = values.title.trim();
    if (!trimmedTitle) {
      errors.title = 'Meeting title is required.';
    } else if (trimmedTitle.length > 200) {
      errors.title = 'Meeting title must be 200 characters or fewer.';
    }

    if (!values.room_id || !selectedRoom) {
      errors.room_id = 'Please select an active room.';
    }

    const trimmedDate = values.date.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      errors.date = 'Please choose a valid date.';
    }

    const trimmedStartTime = values.start_time.trim();
    if (!/^\d{2}:\d{2}$/.test(trimmedStartTime)) {
      errors.start_at = 'Please enter a valid start time.';
    }

    const trimmedEndTime = values.end_time.trim();
    if (!/^\d{2}:\d{2}$/.test(trimmedEndTime)) {
      errors.end_at = 'Please enter a valid end time.';
    }

    let startIso = '';
    let endIso = '';
    if (!errors.date && !errors.start_at && !errors.end_at) {
      startIso = toIstIsoString(trimmedDate, trimmedStartTime);
      endIso = toIstIsoString(trimmedDate, trimmedEndTime);

      const startMs = Date.parse(startIso);
      const endMs = Date.parse(endIso);
      const floorNowMs = Math.floor(Date.now() / 60000) * 60000;

      if (Number.isNaN(startMs) || startMs < floorNowMs) {
        errors.start_at = 'Start time cannot be in the past (IST).';
      }
      if (Number.isNaN(endMs) || endMs <= startMs) {
        errors.end_at = 'End time must be after start time.';
      }
    }

    const trimmedAttendees = String(values.attendees).trim();
    if (!trimmedAttendees) {
      errors.attendees = 'Number of attendees is required.';
    } else if (!/^-?\d+$/.test(trimmedAttendees)) {
      errors.attendees = 'Attendees must be a whole number.';
    } else {
      const attendeesCount = Number(trimmedAttendees);
      if (attendeesCount < 1) {
        errors.attendees = 'Attendees must be at least 1.';
      } else if (selectedRoom && attendeesCount > selectedRoom.capacity) {
        errors.attendees = `Attendees cannot exceed room capacity (${selectedRoom.capacity}).`;
      }
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return null;
    }

    setClientErrors({});
    return {
      room_id: Number(values.room_id),
      employee_name: trimmedEmployeeName,
      title: trimmedTitle,
      attendees: Number(trimmedAttendees),
      start_at: startIso,
      end_at: endIso,
    };
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isPending || isSubmitDisabled || submitLockRef.current) return;

    const payload = validateAndBuildPayload();
    if (!payload) return;

    setIsBannerDismissed(false);
    submitLockRef.current = true;
    onSubmit(payload);
  };

  const resolvedSubmitLabel =
    submitLabel || (mode === 'edit' ? 'Save changes' : 'Create booking');

  let bannerMessage = '';
  if (submitError && !isBannerDismissed) {
    if (submitError.isNetworkError) {
      bannerMessage =
        'Connection lost while submitting. The booking status is unknown — please check Bookings before submitting again.';
    } else if (submitError.message) {
      bannerMessage = submitError.message;
    } else {
      bannerMessage = 'Unable to save booking. Please check your entries and try again.';
    }
  }

  let suggestionPanel = null;
  if (isCapacityExceeded && selectedRoom && attendeesCount !== null) {
    const serverCapacityAlternatives =
      !isBannerDismissed &&
      submitError?.status === 422 &&
      Array.isArray(submitError.alternativeRooms) &&
      submitError.alternativeRooms.length > 0
        ? submitError.alternativeRooms
        : null;

    const candidateRooms =
      isValidFutureWindow && availability
        ? availability.alternatives
        : serverCapacityAlternatives ??
          rooms.filter(
            (room) => room.id !== selectedRoom.id && room.capacity >= attendeesCount,
          );

    const hasLargerRooms = rooms.some(
      (room) => room.id !== selectedRoom.id && room.capacity >= attendeesCount,
    );

    let description = `Other rooms that fit ${attendeesCount} attendees:`;
    if (candidateRooms.length > 0) {
      description =
        isValidFutureWindow && availability
          ? `Available rooms that fit ${attendeesCount} attendees for ${trimmedStartValue} – ${trimmedEndValue} IST:`
          : `Other rooms that fit ${attendeesCount} attendees:`;
    } else if (isValidFutureWindow && availability && hasLargerRooms) {
      description = `Larger rooms exist, but none are available for ${trimmedStartValue} – ${trimmedEndValue} IST. Try another date or time.`;
    } else {
      description = `No active rooms accommodate ${attendeesCount} attendees.`;
    }

    suggestionPanel = {
      title: `${attendeesCount} attendees exceed ${selectedRoom.name}'s capacity (${selectedRoom.capacity} seats).`,
      description,
      rooms: candidateRooms,
    };
  } else if (selectedRoom) {
    const hasProactiveConflict =
      availability?.selected_room_available === false &&
      availability?.unavailability_reason === 'time_conflict';
    const hasReactiveConflict =
      !isBannerDismissed &&
      submitError?.status === 409 &&
      submitError?.code === 'BOOKING_CONFLICT';

    if (hasProactiveConflict || hasReactiveConflict) {
      const conflictAlternatives =
        availability && availability.selected_room_available === false
          ? availability.alternatives
          : Array.isArray(submitError?.alternativeRooms)
            ? submitError.alternativeRooms
            : [];

      const capacitySuffix = attendeesCount ? ` (${attendeesCount}+ seats)` : '';
      const fittingSuffix = attendeesCount ? ` fitting ${attendeesCount} attendees` : '';
      const title = isValidFutureWindow
        ? `${selectedRoom.name} is unavailable for ${trimmedStartValue} – ${trimmedEndValue} IST.`
        : `${selectedRoom.name} is already booked for the selected time slot.`;
      const description =
        conflictAlternatives.length > 0
          ? `Suggested alternative rooms${capacitySuffix}:`
          : `No other active rooms${fittingSuffix} are available for this time slot. Try adjusting the date or time.`;

      suggestionPanel = {
        title,
        description,
        rooms: conflictAlternatives,
      };
    }
  } else if (noticeMessage && !selectedRoom && rooms.length > 0) {
    suggestionPanel = {
      title: 'Choose an available room instead:',
      description: 'Select an active room below to continue your booking.',
      rooms,
    };
  }

  return (
    <div className="card booking-form-card">
      <form className="booking-form" noValidate onSubmit={handleSubmit}>
        {noticeMessage ? (
          <div className="status-banner status-banner-warning" role="status">
            <span>{noticeMessage}</span>
          </div>
        ) : null}

        {rooms.length === 0 ? (
          <div className="status-banner status-banner-warning" role="alert">
            <span>No active rooms are available. A booking cannot be created right now.</span>
          </div>
        ) : null}

        <fieldset className="form-fieldset" disabled={isPending}>
          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="employee_name" className="field-label">
                Employee name
              </label>
              <input
                id="employee_name"
                name="employee_name"
                type="text"
                maxLength={100}
                className="field-input"
                placeholder="e.g. Asha"
                value={values.employee_name}
                onChange={(event) => handleChange('employee_name', event.target.value)}
                aria-invalid={fieldErrors.employee_name ? 'true' : 'false'}
                aria-describedby={
                  fieldErrors.employee_name ? 'employee_name-error' : undefined
                }
              />
              {fieldErrors.employee_name ? (
                <span id="employee_name-error" className="field-error" role="alert">
                  {fieldErrors.employee_name}
                </span>
              ) : null}
            </div>

            <div className="field-group">
              <label htmlFor="title" className="field-label">
                Meeting title
              </label>
              <input
                id="title"
                name="title"
                type="text"
                maxLength={200}
                className="field-input"
                placeholder="e.g. Sprint planning"
                value={values.title}
                onChange={(event) => handleChange('title', event.target.value)}
                aria-invalid={fieldErrors.title ? 'true' : 'false'}
                aria-describedby={fieldErrors.title ? 'title-error' : undefined}
              />
              {fieldErrors.title ? (
                <span id="title-error" className="field-error" role="alert">
                  {fieldErrors.title}
                </span>
              ) : null}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="room_id" className="field-label">
                Room
              </label>
              <select
                id="room_id"
                name="room_id"
                className="field-input"
                value={values.room_id}
                onChange={(event) => handleChange('room_id', event.target.value)}
                disabled={isPending || rooms.length === 0}
                aria-invalid={fieldErrors.room_id ? 'true' : 'false'}
                aria-describedby={
                  [
                    selectedRoom ? 'room_id-capacity-hint' : null,
                    fieldErrors.room_id ? 'room_id-error' : null,
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
              >
                <option value="">Select a room</option>
                {rooms.map((room) => (
                  <option key={room.id} value={String(room.id)}>
                    {room.name} ({room.capacity} seats)
                  </option>
                ))}
              </select>
              {selectedRoom ? (
                <span id="room_id-capacity-hint" className="field-hint">
                  Room capacity: {selectedRoom.capacity} seats · {selectedRoom.location}
                </span>
              ) : null}
              {fieldErrors.room_id ? (
                <span id="room_id-error" className="field-error" role="alert">
                  {fieldErrors.room_id}
                </span>
              ) : null}
            </div>

            <div className="field-group">
              <label htmlFor="attendees" className="field-label">
                Attendees
              </label>
              <input
                id="attendees"
                name="attendees"
                type="text"
                inputMode="numeric"
                className="field-input"
                placeholder={
                  selectedRoom ? `1 to ${selectedRoom.capacity}` : 'Whole number'
                }
                value={values.attendees}
                onChange={(event) => handleChange('attendees', event.target.value)}
                aria-invalid={fieldErrors.attendees ? 'true' : 'false'}
                aria-describedby={
                  fieldErrors.attendees ? 'attendees-error' : undefined
                }
              />
              {fieldErrors.attendees ? (
                <span id="attendees-error" className="field-error" role="alert">
                  {fieldErrors.attendees}
                </span>
              ) : null}
            </div>
          </div>

          <div className="form-grid-3">
            <div className="field-group">
              <label htmlFor="date" className="field-label">
                Date (IST)
              </label>
              <input
                id="date"
                name="date"
                type="date"
                className="field-input"
                value={values.date}
                onChange={(event) => handleChange('date', event.target.value)}
                aria-invalid={fieldErrors.date ? 'true' : 'false'}
                aria-describedby={fieldErrors.date ? 'date-error' : undefined}
              />
              {fieldErrors.date ? (
                <span id="date-error" className="field-error" role="alert">
                  {fieldErrors.date}
                </span>
              ) : null}
            </div>

            <div className="field-group">
              <label htmlFor="start_time" className="field-label">
                Start time (IST)
              </label>
              <input
                id="start_time"
                name="start_time"
                type="time"
                className="field-input"
                value={values.start_time}
                onChange={(event) => handleChange('start_time', event.target.value)}
                aria-invalid={fieldErrors.start_at ? 'true' : 'false'}
                aria-describedby={fieldErrors.start_at ? 'start_at-error' : undefined}
              />
              {fieldErrors.start_at ? (
                <span id="start_at-error" className="field-error" role="alert">
                  {fieldErrors.start_at}
                </span>
              ) : null}
            </div>

            <div className="field-group">
              <label htmlFor="end_time" className="field-label">
                End time (IST)
              </label>
              <input
                id="end_time"
                name="end_time"
                type="time"
                className="field-input"
                value={values.end_time}
                onChange={(event) => handleChange('end_time', event.target.value)}
                aria-invalid={fieldErrors.end_at ? 'true' : 'false'}
                aria-describedby={fieldErrors.end_at ? 'end_at-error' : undefined}
              />
              {fieldErrors.end_at ? (
                <span id="end_at-error" className="field-error" role="alert">
                  {fieldErrors.end_at}
                </span>
              ) : null}
            </div>
          </div>
        </fieldset>

        {suggestionPanel ? (
          <div
            className="room-suggestions-panel"
            role="region"
            aria-label="Alternative room suggestions"
          >
            <p className="room-suggestions-title">{suggestionPanel.title}</p>
            <p className="room-suggestions-description">{suggestionPanel.description}</p>
            {suggestionPanel.rooms.length > 0 ? (
              <div className="room-suggestions-list">
                {suggestionPanel.rooms.map((altRoom) => (
                  <button
                    key={altRoom.id}
                    type="button"
                    className="suggestion-room-btn"
                    onClick={() => handleSelectSuggestedRoom(altRoom)}
                    disabled={isPending}
                  >
                    <span className="suggestion-room-name">{altRoom.name}</span>
                    <span className="suggestion-room-meta">
                      {altRoom.capacity} seats · {altRoom.location}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {bannerMessage ? (
          <div className="status-banner status-banner-error" role="alert">
            <span>{bannerMessage}</span>
          </div>
        ) : null}

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isPending || isSubmitDisabled || rooms.length === 0}
          >
            {isPending ? 'Saving...' : resolvedSubmitLabel}
          </button>
          <Link to="/bookings" className="btn btn-utility">
            Back to bookings
          </Link>
        </div>
      </form>
    </div>
  );
}
