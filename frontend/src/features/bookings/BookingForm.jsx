import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchEmployees } from '../../api/employees';
import { fetchRoomAvailability } from '../../api/rooms';
import ConflictDialog from '../../components/ConflictDialog';
import MeetingScheduler from '../../components/MeetingScheduler';
import { formatIstTimeRange, toIstIsoString } from '../../utils/datetime';

function normalizeAttendeeName(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
}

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
  const [selectedAttendees, setSelectedAttendees] = useState(
    Array.isArray(initialValues?.attendee_names) ? initialValues.attendee_names : [],
  );
  const [customAttendeeInput, setCustomAttendeeInput] = useState('');
  const [attendeeInputError, setAttendeeInputError] = useState('');
  const [clientErrors, setClientErrors] = useState({});
  const [hiddenServerFields, setHiddenServerFields] = useState({});
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [clientConflictPopup, setClientConflictPopup] = useState(null);
  const [isServerPopupDismissed, setIsServerPopupDismissed] = useState(false);
  const [cachedAttendeeConflicts, setCachedAttendeeConflicts] = useState({
    key: '',
    items: [],
  });
  const submitLockRef = useRef(false);

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
    staleTime: 60_000,
    retry: false,
  });
  const directoryEmployees = Array.isArray(employeesQuery.data)
    ? employeesQuery.data
    : [];

  useEffect(() => {
    setHiddenServerFields({});
    setIsBannerDismissed(false);
    setIsServerPopupDismissed(false);
  }, [submitError]);

  useEffect(() => {
    if (!isPending) {
      submitLockRef.current = false;
    }
  }, [isPending, submitError]);

  let serverConflictPopup = null;
  if (submitError && !isServerPopupDismissed) {
    const unavailable = Array.isArray(submitError.unavailableAttendees)
      ? submitError.unavailableAttendees
      : [];
    const alternatives = Array.isArray(submitError.alternativeRooms)
      ? submitError.alternativeRooms
      : [];

    if (submitError.code === 'ATTENDEE_CONFLICT' || unavailable.length > 0) {
      serverConflictPopup = {
        title: 'Attendee schedule conflict',
        message:
          submitError.message ||
          'One or more selected attendees are unavailable for the selected time slot.',
        unavailableAttendees: unavailable,
        recommendedRooms: alternatives,
      };
    } else if (submitError.code === 'BOOKING_CONFLICT') {
      serverConflictPopup = {
        title: 'Room already booked',
        message:
          submitError.message ||
          'Room is already booked for the selected time slot.',
        unavailableAttendees: [],
        recommendedRooms: alternatives,
      };
    } else if (submitError.status === 422 && alternatives.length > 0) {
      serverConflictPopup = {
        title: 'Insufficient room capacity',
        message:
          submitError.fields?.attendees ||
          submitError.message ||
          'Selected room cannot accommodate all attendees.',
        unavailableAttendees: [],
        recommendedRooms: alternatives,
      };
    }
  }

  const activeConflictPopup = clientConflictPopup || serverConflictPopup;

  const selectedRoom = rooms.find(
    (room) => String(room.id) === String(values.room_id),
  );

  const trimmedAttendeesValue = String(values.attendees).trim();
  const attendeesCount = /^[1-9]\d*$/.test(trimmedAttendeesValue)
    ? Number(trimmedAttendeesValue)
    : null;
  const effectiveAttendeesCount = Math.max(
    attendeesCount ?? 0,
    selectedAttendees.length,
  );
  const isCapacityExceeded = Boolean(
    selectedRoom &&
      ((attendeesCount !== null && attendeesCount > selectedRoom.capacity) ||
        selectedAttendees.length > selectedRoom.capacity),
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
      effectiveAttendeesCount || 1,
      isValidFutureWindow ? windowStartIso : null,
      isValidFutureWindow ? windowEndIso : null,
      bookingId || null,
      selectedAttendees,
    ],
    queryFn: () =>
      fetchRoomAvailability({
        roomId: values.room_id,
        minCapacity: effectiveAttendeesCount || 1,
        startAt: windowStartIso,
        endAt: windowEndIso,
        excludeBookingId: bookingId || undefined,
        attendeeNames: selectedAttendees,
      }),
    enabled: Boolean(
      isValidFutureWindow && (selectedRoom || selectedAttendees.length > 0),
    ),
    staleTime: 10_000,
    retry: false,
  });

  const attendeeWindowKey =
    isValidFutureWindow && selectedAttendees.length > 0
      ? `${windowStartIso}|${windowEndIso}|${bookingId || ''}|${selectedAttendees.join('\u0000')}`
      : '';

  const rawAvailability = availabilityQuery.data;
  const availability =
    rawAvailability &&
    typeof rawAvailability === 'object' &&
    !Array.isArray(rawAvailability) &&
    (typeof rawAvailability.selected_room_available === 'boolean' ||
      rawAvailability.selected_room_available === null) &&
    Array.isArray(rawAvailability.alternatives)
      ? rawAvailability
      : null;

  useEffect(() => {
    if (!attendeeWindowKey || !availability) return;
    setCachedAttendeeConflicts({
      key: attendeeWindowKey,
      items: Array.isArray(availability.unavailable_attendees)
        ? availability.unavailable_attendees
        : [],
    });
  }, [attendeeWindowKey, availability]);

  const liveUnavailableAttendees =
    availability && Array.isArray(availability.unavailable_attendees)
      ? availability.unavailable_attendees
      : attendeeWindowKey && cachedAttendeeConflicts.key === attendeeWindowKey
        ? cachedAttendeeConflicts.items
        : [];
  const unavailableKeySet = new Set(
    liveUnavailableAttendees.map((item) =>
      normalizeAttendeeName(item.attendee_name).toLowerCase(),
    ),
  );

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
      setClientConflictPopup(null);
      setIsServerPopupDismissed(true);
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

  const updateSelectedAttendees = (nextList) => {
    const prevCount = selectedAttendees.length;
    setSelectedAttendees(nextList);
    setClientConflictPopup(null);
    setIsServerPopupDismissed(true);
    setIsBannerDismissed(true);

    setValues((prev) => {
      const prevNumeric = /^[1-9]\d*$/.test(String(prev.attendees).trim())
        ? Number(String(prev.attendees).trim())
        : 0;
      let nextAttendeesField = prev.attendees;
      if (nextList.length > 0) {
        if (
          String(prev.attendees).trim() === '' ||
          prevNumeric === prevCount ||
          prevNumeric < nextList.length
        ) {
          nextAttendeesField = String(nextList.length);
        }
      } else if (prevCount > 0 && prevNumeric === prevCount) {
        nextAttendeesField = '';
      }
      return {
        ...prev,
        attendees: nextAttendeesField,
      };
    });

    setClientErrors((prev) => {
      const next = { ...prev };
      delete next.attendees;
      return next;
    });
  };

  const toggleAttendee = (rawName) => {
    const normalized = normalizeAttendeeName(rawName);
    if (!normalized) return;
    const targetKey = normalized.toLowerCase();
    const exists = selectedAttendees.some(
      (item) => normalizeAttendeeName(item).toLowerCase() === targetKey,
    );
    if (exists) {
      updateSelectedAttendees(
        selectedAttendees.filter(
          (item) => normalizeAttendeeName(item).toLowerCase() !== targetKey,
        ),
      );
    } else {
      updateSelectedAttendees([...selectedAttendees, normalized]);
    }
  };

  const handleAddCustomAttendee = () => {
    const normalized = normalizeAttendeeName(customAttendeeInput);
    if (!normalized) {
      setAttendeeInputError('Enter an attendee name to add.');
      return;
    }
    if (normalized.length > 100) {
      setAttendeeInputError('Attendee name must be 100 characters or fewer.');
      return;
    }
    setAttendeeInputError('');
    const targetKey = normalized.toLowerCase();
    const alreadySelected = selectedAttendees.some(
      (item) => normalizeAttendeeName(item).toLowerCase() === targetKey,
    );
    if (!alreadySelected) {
      updateSelectedAttendees([...selectedAttendees, normalized]);
    }
    setCustomAttendeeInput('');
  };

  const handleSelectSuggestedRoom = (altRoom) => {
    handleChange('room_id', String(altRoom.id));
    setIsBannerDismissed(true);
    setClientConflictPopup(null);
    setIsServerPopupDismissed(true);
  };

  const getRankedAlternativeRooms = (targetRoomId, requiredCount) => {
    if (isValidFutureWindow && availability) {
      return availability.alternatives.filter(
        (r) => String(r.id) !== String(targetRoomId),
      );
    }
    return rooms
      .filter(
        (room) =>
          String(room.id) !== String(targetRoomId) &&
          room.capacity >= (requiredCount || 1),
      )
      .sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
  };

  const validateAndBuildPayload = (overrideRoomId = null) => {
    const errors = {};
    const activeRoomId = overrideRoomId ?? values.room_id;
    const targetRoom = rooms.find(
      (room) => String(room.id) === String(activeRoomId),
    );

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

    if (!activeRoomId || !targetRoom) {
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

    let parsedAttendees = null;
    let capacityFailure = false;
    const trimmedAttendees = String(values.attendees).trim();
    if (!trimmedAttendees) {
      if (selectedAttendees.length > 0) {
        parsedAttendees = selectedAttendees.length;
      } else {
        errors.attendees = 'Number of attendees is required.';
      }
    } else if (!/^-?\d+$/.test(trimmedAttendees)) {
      errors.attendees = 'Attendees must be a whole number.';
    } else {
      const numericCount = Number(trimmedAttendees);
      if (numericCount < 1) {
        errors.attendees = 'Attendees must be at least 1.';
      } else if (
        selectedAttendees.length > 0 &&
        numericCount < selectedAttendees.length
      ) {
        errors.attendees = `Attendees count (${numericCount}) cannot be less than selected attendees (${selectedAttendees.length}).`;
      } else {
        parsedAttendees = numericCount;
      }
    }

    if (
      parsedAttendees !== null &&
      targetRoom &&
      parsedAttendees > targetRoom.capacity
    ) {
      errors.attendees = `Attendees cannot exceed room capacity (${targetRoom.capacity}).`;
      capacityFailure = true;
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      if (capacityFailure && targetRoom && parsedAttendees !== null) {
        return {
          payload: null,
          conflictModal: {
            title: 'Insufficient room capacity',
            message: `${targetRoom.name} seats ${targetRoom.capacity}, which cannot accommodate ${parsedAttendees} attendees.`,
            unavailableAttendees: liveUnavailableAttendees,
            recommendedRooms: getRankedAlternativeRooms(
              targetRoom.id,
              parsedAttendees,
            ),
          },
        };
      }
      return { payload: null, conflictModal: null };
    }

    setClientErrors({});
    const payload = {
      room_id: Number(activeRoomId),
      employee_name: trimmedEmployeeName,
      title: trimmedTitle,
      attendees: parsedAttendees,
      start_at: startIso,
      end_at: endIso,
    };
    if (selectedAttendees.length > 0) {
      payload.attendee_names = selectedAttendees;
    }
    return { payload, conflictModal: null };
  };

  const submitWithPrechecks = (overrideRoomId = null) => {
    const { payload, conflictModal } = validateAndBuildPayload(overrideRoomId);
    if (!payload) {
      if (conflictModal) {
        setClientConflictPopup(conflictModal);
      }
      return;
    }

    const activeRoomId = overrideRoomId ?? values.room_id;
    const targetRoom = rooms.find(
      (room) => String(room.id) === String(activeRoomId),
    );
    const sameRoomAsLive = String(activeRoomId) === String(values.room_id);

    if (liveUnavailableAttendees.length > 0) {
      const names = liveUnavailableAttendees
        .map((item) => item.attendee_name)
        .join(', ');
      setClientConflictPopup({
        title: 'Attendee schedule conflict',
        message: `Selected attendee(s) unavailable for this time slot: ${names}.`,
        unavailableAttendees: liveUnavailableAttendees,
        recommendedRooms:
          sameRoomAsLive && availability?.unavailability_reason === 'time_conflict'
            ? availability.alternatives
            : [],
      });
      return;
    }

    if (
      sameRoomAsLive &&
      availability?.selected_room_available === false &&
      availability?.unavailability_reason === 'time_conflict'
    ) {
      setClientConflictPopup({
        title: 'Room already booked',
        message: `${targetRoom?.name || 'Selected room'} is already booked for ${trimmedStartValue} – ${trimmedEndValue} IST.`,
        unavailableAttendees: [],
        recommendedRooms: availability.alternatives,
      });
      return;
    }

    setIsBannerDismissed(false);
    setClientConflictPopup(null);
    setIsServerPopupDismissed(false);
    submitLockRef.current = true;
    onSubmit(payload);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isPending || isSubmitDisabled || submitLockRef.current) return;
    submitWithPrechecks();
  };

  const handleSelectAndRetry = (altRoom) => {
    const nextRoomId = String(altRoom.id);
    handleChange('room_id', nextRoomId);
    setClientConflictPopup(null);
    setIsServerPopupDismissed(true);
    if (liveUnavailableAttendees.length > 0) {
      return;
    }
    submitWithPrechecks(nextRoomId);
  };

  const resolvedSubmitLabel =
    submitLabel || (mode === 'edit' ? 'Save changes' : 'Create booking');

  let bannerMessage = '';
  if (submitError && !isBannerDismissed && !activeConflictPopup) {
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
  if (isCapacityExceeded && selectedRoom && effectiveAttendeesCount > 0) {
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
          getRankedAlternativeRooms(selectedRoom.id, effectiveAttendeesCount);

    const hasLargerRooms = rooms.some(
      (room) =>
        room.id !== selectedRoom.id && room.capacity >= effectiveAttendeesCount,
    );

    let description = `Other rooms that fit ${effectiveAttendeesCount} attendees:`;
    if (candidateRooms.length > 0) {
      description =
        isValidFutureWindow && availability
          ? `Available rooms that fit ${effectiveAttendeesCount} attendees for ${trimmedStartValue} – ${trimmedEndValue} IST:`
          : `Other rooms that fit ${effectiveAttendeesCount} attendees:`;
    } else if (isValidFutureWindow && availability && hasLargerRooms) {
      description = `Larger rooms exist, but none are available for ${trimmedStartValue} – ${trimmedEndValue} IST. Try another date or time.`;
    } else {
      description = `No active rooms accommodate ${effectiveAttendeesCount} attendees.`;
    }

    suggestionPanel = {
      title: `${effectiveAttendeesCount} attendees exceed ${selectedRoom.name}'s capacity (${selectedRoom.capacity} seats).`,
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

      const capacitySuffix = effectiveAttendeesCount
        ? ` (${effectiveAttendeesCount}+ seats)`
        : '';
      const fittingSuffix = effectiveAttendeesCount
        ? ` fitting ${effectiveAttendeesCount} attendees`
        : '';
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

  const knownNameKeys = new Set(
    directoryEmployees.map((emp) => normalizeAttendeeName(emp.name).toLowerCase()),
  );
  const customSelectedNames = selectedAttendees.filter(
    (name) => !knownNameKeys.has(normalizeAttendeeName(name).toLowerCase()),
  );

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
                aria-describedby={
                  fieldErrors.title ? 'title-error' : undefined
                }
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

          <div className="attendee-picker-section" role="group" aria-label="Select attendees">
            <div className="attendee-picker-header">
              <span className="field-label">Select attendees (optional)</span>
              <span className="field-hint">
                {selectedAttendees.length > 0
                  ? `${selectedAttendees.length} selected`
                  : 'Check team members to verify their schedule availability'}
              </span>
            </div>

            {directoryEmployees.length > 0 ? (
              <div className="attendee-chip-grid">
                {directoryEmployees.map((emp) => {
                  const empKey = normalizeAttendeeName(emp.name).toLowerCase();
                  const isSelected = selectedAttendees.some(
                    (name) => normalizeAttendeeName(name).toLowerCase() === empKey,
                  );
                  const isBusy = isSelected && unavailableKeySet.has(empKey);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      className={`attendee-chip ${isSelected ? 'is-selected' : ''} ${
                        isBusy ? 'is-conflict' : ''
                      }`}
                      aria-pressed={isSelected}
                      onClick={() => toggleAttendee(emp.name)}
                    >
                      <span>{emp.name}</span>
                      {emp.department ? (
                        <span className="attendee-chip-dept">{emp.department}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {customSelectedNames.length > 0 ? (
              <div className="attendee-chip-grid">
                {customSelectedNames.map((name) => {
                  const key = normalizeAttendeeName(name).toLowerCase();
                  const isBusy = unavailableKeySet.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`attendee-chip is-selected ${
                        isBusy ? 'is-conflict' : ''
                      }`}
                      aria-pressed="true"
                      onClick={() => toggleAttendee(name)}
                    >
                      <span>{name}</span>
                      <span className="attendee-chip-dept">Remove ×</span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="attendee-add-row">
              <input
                id="add-attendee-input"
                type="text"
                maxLength={100}
                className="field-input attendee-add-input"
                placeholder="Add attendee name"
                aria-label="Add attendee name"
                value={customAttendeeInput}
                onChange={(event) => {
                  setCustomAttendeeInput(event.target.value);
                  if (attendeeInputError) setAttendeeInputError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleAddCustomAttendee();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-utility"
                onClick={handleAddCustomAttendee}
              >
                Add attendee
              </button>
            </div>
            {attendeeInputError ? (
              <span className="field-error" role="alert">
                {attendeeInputError}
              </span>
            ) : null}
          </div>

          <MeetingScheduler
            date={values.date}
            startTime={values.start_time}
            endTime={values.end_time}
            onDateChange={(nextDate) => handleChange('date', nextDate)}
            onStartTimeChange={(nextStart) => handleChange('start_time', nextStart)}
            onEndTimeChange={(nextEnd) => handleChange('end_time', nextEnd)}
            errors={{
              date: fieldErrors.date,
              start_at: fieldErrors.start_at,
              end_at: fieldErrors.end_at,
            }}
            disabled={isPending}
          />
        </fieldset>

        {liveUnavailableAttendees.length > 0 ? (
          <div
            className="status-banner status-banner-warning attendee-conflict-banner"
            role="status"
          >
            <div>
              <strong>Unavailable attendees:</strong>{' '}
              {liveUnavailableAttendees
                .map(
                  (item) =>
                    `${item.attendee_name} (${item.room_name}, ${formatIstTimeRange(
                      item.start_at,
                      item.end_at,
                    )})`,
                )
                .join(' · ')}
            </div>
          </div>
        ) : null}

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
                      {isValidFutureWindow ? ' · Available' : ''}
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

      <ConflictDialog
        isOpen={Boolean(activeConflictPopup)}
        title={activeConflictPopup?.title || 'Booking conflict'}
        message={activeConflictPopup?.message || ''}
        unavailableAttendees={activeConflictPopup?.unavailableAttendees || []}
        recommendedRooms={activeConflictPopup?.recommendedRooms || []}
        hasTimeWindow={isValidFutureWindow}
        attendeesCount={effectiveAttendeesCount || attendeesCount}
        onSelectAndRetry={handleSelectAndRetry}
        onClose={() => {
          setClientConflictPopup(null);
          setIsServerPopupDismissed(true);
        }}
        isPending={isPending}
      />
    </div>
  );
}
