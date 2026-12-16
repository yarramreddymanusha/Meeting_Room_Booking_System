# REST API & Frontend-Backend Contract: Meeting Room Booking System (V1)

**Feature:** `001-meeting-room-booking` | **Date:** 2026-12-16
**Base URL:** `/api` | **Content-Type:** `application/json` | **Time Zone:** `Asia/Kolkata` (`+05:30`)

---

## 1. Unified Error Envelope (All Non-2xx Responses)

Every error—including FastAPI/Pydantic request validation errors—uses this exact schema (`User Decision #6`, `TRD § API structure`):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fields": {
      "attendees": "Attendees cannot exceed room capacity (8)."
    }
  }
}
```

### Standard Error Codes

| HTTP Status | `error.code` | When Returned |
| --- | --- | --- |
| `422` | `VALIDATION_ERROR` | Invalid query params, malformed JSON/types, blank trimmed fields, non-integer/out-of-range `attendees`, `end_at <= start_at`, cross-midnight interval, or `start_at < floor_to_minute(now)` |
| `404` | `NOT_FOUND` | Room ID missing or `is_active = false`, or Booking ID does not exist |
| `409` | `BOOKING_CONFLICT` | PostgreSQL `no_room_overlap` (`23P01`) rejected an overlapping active interval |
| `409` | `INVALID_BOOKING_STATE` | Attempting to edit an ongoing/completed/cancelled booking, or cancel a completed/already-cancelled booking |
| `503` | `SERVICE_UNAVAILABLE` | Health check DB probe failed (`GET /api/health`) |

---

## 2. Endpoints

### `GET /api/health`
- **Purpose:** Verify API process and PostgreSQL connectivity.
- **200 OK:** `{"status": "ok", "database": "ok"}`
- **503 Service Unavailable:** Standard error envelope with `SERVICE_UNAVAILABLE`.

### `GET /api/rooms?min_capacity=`
- **Query Params:** `min_capacity` (optional positive integer `>= 1`).
- **200 OK:** List of active rooms (`is_active = true`) sorted by `capacity ASC, name ASC`:
  ```json
  [
    {
      "id": 1,
      "name": "Huddle Pod A",
      "capacity": 4,
      "location": "Floor 1 - North Wing",
      "is_active": true
    }
  ]
  ```
- **422:** Invalid `min_capacity` (e.g., `<= 0` or non-integer).

### `GET /api/bookings?date=&room_id=`
- **Query Params:**
  - `date` (optional `YYYY-MM-DD`, evaluated in `Asia/Kolkata` local calendar date)
  - `room_id` (optional positive integer `>= 1`)
- **Behavior:** Returns only rows where `status = 'active'` and `end_at > now`, ordered by `start_at ASC` (`User Decision #7`, `TRD § API structure`). Joins room name/capacity/location for display.
- **200 OK:**
  ```json
  [
    {
      "id": 12,
      "room_id": 3,
      "room_name": "Synergy Room",
      "room_capacity": 8,
      "room_location": "Floor 2 - East Wing",
      "employee_name": "Asha",
      "title": "Sprint planning",
      "attendees": 6,
      "start_at": "2026-12-17T10:00:00+05:30",
      "end_at": "2026-12-17T11:00:00+05:30",
      "status": "active",
      "created_at": "2026-12-16T15:00:00+05:30",
      "updated_at": "2026-12-16T15:00:00+05:30"
    }
  ]
  ```
- **422:** Invalid `date` format or invalid `room_id`.

### `GET /api/bookings/{id}`
- **200 OK:** Single booking object (same shape as above).
- **404:** `NOT_FOUND`.

### `POST /api/bookings`
- **Request Body:**
  ```json
  {
    "room_id": 3,
    "employee_name": "Asha",
    "title": "Sprint planning",
    "attendees": 6,
    "start_at": "2026-12-17T10:00:00+05:30",
    "end_at": "2026-12-17T11:00:00+05:30"
  }
  ```
- **201 Created:** Created booking object.
- **404:** Room missing or `is_active = false`.
- **409:** `BOOKING_CONFLICT` (`23P01`).
- **422:** `VALIDATION_ERROR` (with field-keyed `fields` map).

### `PUT /api/bookings/{id}`
- **Request Body:** Same schema as `POST /api/bookings`.
- **Behavior:** Locks booking row (`SELECT ... FOR UPDATE`), checks `status == 'active'` and `now < start_at` (`409 INVALID_BOOKING_STATE` otherwise), checks active room (`404` otherwise), revalidates all rules, updates row + `updated_at`, maps `23P01` to `409 BOOKING_CONFLICT`.
- **200 OK:** Updated booking object.
- **404:** Booking or target active room not found.
- **409:** `INVALID_BOOKING_STATE` or `BOOKING_CONFLICT`.
- **422:** `VALIDATION_ERROR`.

### `POST /api/bookings/{id}/cancel`
- **Request Body:** None.
- **Behavior:** Locks booking row (`SELECT ... FOR UPDATE`), checks `status == 'active'` and `now < end_at` (`409 INVALID_BOOKING_STATE` otherwise), sets `status = 'cancelled'` and updates `updated_at`.
- **200 OK:** Cancelled booking object (`status: "cancelled"`).
- **404:** Booking not found.
- **409:** `INVALID_BOOKING_STATE`.

### `GET /api/dashboard`
- **200 OK:**
  ```json
  {
    "total_rooms": 6,
    "todays_bookings": 3,
    "occupied_now": 1,
    "available_now": 5,
    "as_of": "2026-12-16T15:15:00+05:30"
  }
  ```
- **500 / 503:** Standard error envelope on unexpected server/DB failure (consumed by Dashboard Retry UI).
