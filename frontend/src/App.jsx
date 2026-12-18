import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';

const AppShell = lazy(() => import('./components/layout/AppShell'));
const Landing = lazy(() => import('./pages/Landing'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Chat = lazy(() => import('./pages/Chat'));
const Documents = lazy(() => import('./pages/Documents'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Timetable = lazy(() => import('./pages/Timetable'));
const Exams = lazy(() => import('./pages/Exams'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Faculty = lazy(() => import('./pages/Faculty'));
const Admin = lazy(() => import('./pages/Admin'));
const Settings = lazy(() => import('./pages/Settings'));
const About = lazy(() => import('./pages/About'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Contact = lazy(() => import('./pages/Contact'));
const CampusInfo = lazy(() => import('./pages/CampusInfo'));

function PageLoading() {
  return <div className="grid min-h-screen place-items-center text-sm text-slate-600" role="status">Loading CampusPilot...</div>;
}

function OptionalTimetableShell() {
  const { session, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (session) return <AppShell />;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <Link to="/" className="font-bold tracking-tight">CampusPilot <span className="text-blue-600">AI</span></Link>
        <Link to="/auth" className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">Sign in</Link>
      </header>
      <Outlet />
    </div>
  );
}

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
          <ErrorBoundary>
            <Suspense fallback={<PageLoading />}>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/campus" element={<CampusInfo />} />
                <Route element={<OptionalTimetableShell />}>
                  <Route path="/timetable" element={<Timetable />} />
                </Route>
                <Route element={<Protected><AppShell /></Protected>}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/chat" element={<Chat />} />
                  <Route path="/documents" element={<Documents />} />
                  <Route path="/attendance" element={<Attendance />} />
                  <Route path="/exams" element={<Exams />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/faculty" element={<Protected roles={['faculty','admin']}><Faculty /></Protected>} />
                  <Route path="/admin" element={<Protected roles={['admin']}><Admin /></Protected>} />
                  <Route path="/settings" element={<Settings />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
