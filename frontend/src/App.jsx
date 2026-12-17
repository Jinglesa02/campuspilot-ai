import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AppShell from './components/layout/AppShell';
import Landing from './pages/Landing';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import Chat from './pages/Chat';
import Documents from './pages/Documents';
import Attendance from './pages/Attendance';
import Timetable from './pages/Timetable';
import Exams from './pages/Exams';
import Analytics from './pages/Analytics';
import Faculty from './pages/Faculty';
import Admin from './pages/Admin';
import Settings from './pages/Settings';

function Protected({ children, roles }) {
  const { session, profile, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-500">Loading CampusPilot...</div>;
  if (!session) return <Navigate to="/auth" replace />;
  if (roles && !roles.includes(profile?.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route element={<Protected><AppShell /></Protected>}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/documents" element={<Documents />} />
              <Route path="/attendance" element={<Attendance />} />
              <Route path="/timetable" element={<Timetable />} />
              <Route path="/exams" element={<Exams />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/faculty" element={<Protected roles={['faculty','admin']}><Faculty /></Protected>} />
              <Route path="/admin" element={<Protected roles={['admin']}><Admin /></Protected>} />
              <Route path="/settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
