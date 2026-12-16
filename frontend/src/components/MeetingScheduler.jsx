import { useEffect, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { todayIstDate } from '../utils/datetime';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function parseCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return null;
  }
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function formatWallClockTime(timeStr) {
  if (typeof timeStr !== 'string' || !/^\d{2}:\d{2}$/.test(timeStr.trim())) {
    return 'Select time';
  }
  const [hours, minutes] = timeStr.trim().split(':').map(Number);
  if (hours > 23 || minutes > 59) return 'Select time';
  const ref = new Date(2000, 0, 1, hours, minutes, 0);
  return format(ref, 'h:mm a');
}

export default function MeetingScheduler({
  date = '',
  startTime = '',
  endTime = '',
  onDateChange,
  onStartTimeChange,
  onEndTimeChange,
  errors = {},
  disabled = false,
  title = 'Schedule date & time',
  description = 'Choose a date and time slot in Asia/Kolkata (IST).',
}) {
  const todayIstStr = todayIstDate();
  const todayDateObj = parseCalendarDate(todayIstStr) || new Date();
  const selectedDateObj = parseCalendarDate(date);

  const [currentMonth, setCurrentMonth] = useState(() =>
    startOfMonth(selectedDateObj || todayDateObj),
  );

  useEffect(() => {
    const parsed = parseCalendarDate(date);
    if (parsed) {
      setCurrentMonth((prev) =>
        isSameMonth(parsed, prev) ? prev : startOfMonth(parsed),
      );
    }
  }, [date]);

  const monthStart = startOfMonth(currentMonth);
  const days = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 }),
  });

  const handleDaySelect = (day) => {
    const nextDateStr = format(day, 'yyyy-MM-dd');
    if (disabled || nextDateStr < todayIstStr) return;
    if (!isSameMonth(day, currentMonth)) {
      setCurrentMonth(startOfMonth(day));
    }
    onDateChange?.(nextDateStr);
  };

  const handlePrevMonth = () => {
    if (disabled) return;
    setCurrentMonth((prev) => subMonths(prev, 1));
  };

  const handleNextMonth = () => {
    if (disabled) return;
    setCurrentMonth((prev) => addMonths(prev, 1));
  };

  const hasValidRange =
    Boolean(selectedDateObj) &&
    /^\d{2}:\d{2}$/.test(startTime.trim()) &&
    /^\d{2}:\d{2}$/.test(endTime.trim()) &&
    endTime.trim() > startTime.trim();

  let summaryText = 'Select a date and meeting window to begin.';
  if (selectedDateObj) {
    const formattedDate = format(selectedDateObj, 'EEE, MMM d, yyyy');
    if (hasValidRange) {
      summaryText = `Selected: ${formattedDate} · ${startTime.trim()} – ${endTime.trim()} IST (${formatWallClockTime(
        startTime,
      )} – ${formatWallClockTime(endTime)})`;
    } else if (startTime.trim() && endTime.trim() && endTime.trim() <= startTime.trim()) {
      summaryText = `${formattedDate} · End time must be later than start time.`;
    } else {
      summaryText = `Selected date: ${formattedDate} — choose start and end times (IST).`;
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <section className="scheduler-panel" aria-label="Meeting date and time scheduler">
        <div className="scheduler-header">
          <div className="scheduler-icon-badge" aria-hidden="true">
            <Clock size={18} strokeWidth={2} />
          </div>
          <div>
            <h2 className="scheduler-title">{title}</h2>
            <p className="scheduler-subtitle">{description}</p>
          </div>
        </div>

        <div className="scheduler-grid">
          <div className="scheduler-calendar">
            <div className="scheduler-month-bar">
              <button
                type="button"
                className="btn btn-utility scheduler-nav-btn"
                onClick={handlePrevMonth}
                disabled={disabled}
                aria-label="Previous month"
              >
                <ChevronLeft size={18} />
              </button>

              <AnimatePresence mode="wait">
                <motion.h3
                  key={format(currentMonth, 'MMMM yyyy')}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.16 }}
                  className="scheduler-month-label"
                >
                  {format(currentMonth, 'MMMM yyyy')}
                </motion.h3>
              </AnimatePresence>

              <button
                type="button"
                className="btn btn-utility scheduler-nav-btn"
                onClick={handleNextMonth}
                disabled={disabled}
                aria-label="Next month"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="scheduler-weekdays" role="row">
              {WEEKDAY_LABELS.map((label) => (
                <div key={label} className="scheduler-weekday" role="columnheader">
                  {label}
                </div>
              ))}
            </div>

            <div className="scheduler-days" role="grid" aria-label="Calendar dates">
              {days.map((day) => {
                const dayStr = format(day, 'yyyy-MM-dd');
                const isOutsideMonth = !isSameMonth(day, currentMonth);
                const isPast = dayStr < todayIstStr;
                const isToday = dayStr === todayIstStr;
                const isSelected = Boolean(selectedDateObj) && dayStr === date.trim();
                const isDayDisabled = disabled || isPast;

                return (
                  <motion.button
                    key={dayStr}
                    type="button"
                    disabled={isDayDisabled}
                    onClick={() => handleDaySelect(day)}
                    whileHover={isDayDisabled ? undefined : { scale: 1.05 }}
                    whileTap={isDayDisabled ? undefined : { scale: 0.95 }}
                    aria-label={format(day, 'EEEE, MMMM d, yyyy')}
                    aria-pressed={isSelected}
                    className={[
                      'scheduler-day',
                      isOutsideMonth ? 'is-outside' : '',
                      isToday ? 'is-today' : '',
                      isPast ? 'is-past' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {format(day, 'd')}
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="scheduler-inputs">
            <div className="field-group">
              <label htmlFor="date" className="field-label">
                Date (IST)
              </label>
              <div className="scheduler-input-card">
                <input
                  id="date"
                  name="date"
                  type="date"
                  min={todayIstStr}
                  className="field-input scheduler-native-input"
                  value={date}
                  disabled={disabled}
                  onChange={(event) => onDateChange?.(event.target.value)}
                  aria-invalid={errors.date ? 'true' : 'false'}
                  aria-describedby={errors.date ? 'date-error' : undefined}
                />
                <span className="scheduler-pill">
                  {selectedDateObj ? format(selectedDateObj, 'MMM d, yyyy') : 'Pick date'}
                </span>
              </div>
              {errors.date ? (
                <span id="date-error" className="field-error" role="alert">
                  {errors.date}
                </span>
              ) : null}
            </div>

            <div className="scheduler-time-pair">
              <div className="field-group">
                <label htmlFor="start_time" className="field-label">
                  Start time (IST)
                </label>
                <div className="scheduler-input-card">
                  <input
                    id="start_time"
                    name="start_time"
                    type="time"
                    className="field-input scheduler-native-input"
                    value={startTime}
                    disabled={disabled}
                    onChange={(event) => onStartTimeChange?.(event.target.value)}
                    aria-invalid={errors.start_at ? 'true' : 'false'}
                    aria-describedby={errors.start_at ? 'start_at-error' : undefined}
                  />
                  <span className="scheduler-pill">
                    {formatWallClockTime(startTime)}
                  </span>
                </div>
                {errors.start_at ? (
                  <span id="start_at-error" className="field-error" role="alert">
                    {errors.start_at}
                  </span>
                ) : null}
              </div>

              <div className="field-group">
                <label htmlFor="end_time" className="field-label">
                  End time (IST)
                </label>
                <div className="scheduler-input-card">
                  <input
                    id="end_time"
                    name="end_time"
                    type="time"
                    className="field-input scheduler-native-input"
                    value={endTime}
                    disabled={disabled}
                    onChange={(event) => onEndTimeChange?.(event.target.value)}
                    aria-invalid={errors.end_at ? 'true' : 'false'}
                    aria-describedby={errors.end_at ? 'end_at-error' : undefined}
                  />
                  <span className="scheduler-pill">
                    {formatWallClockTime(endTime)}
                  </span>
                </div>
                {errors.end_at ? (
                  <span id="end_at-error" className="field-error" role="alert">
                    {errors.end_at}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="scheduler-summary" role="status">
              {summaryText}
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
