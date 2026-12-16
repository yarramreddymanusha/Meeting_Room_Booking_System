import { Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import BookingsPage from './features/bookings/BookingsPage';
import CreateBookingPage from './features/bookings/CreateBookingPage';
import EditBookingPage from './features/bookings/EditBookingPage';
import DashboardPage from './features/dashboard/DashboardPage';
import NotFoundPage from './features/not-found/NotFoundPage';
import RoomsPage from './features/rooms/RoomsPage';

export default function App() {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="page-container">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          <Route path="/bookings/new" element={<CreateBookingPage />} />
          <Route path="/bookings/:id/edit" element={<EditBookingPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
