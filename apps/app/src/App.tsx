import { lazy, Suspense, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router';
import { Shell, Toaster } from './components/Shell';
import { Button, Empty, Skeleton } from './components/ui';
import { load, useApp } from './data/store';
import { canScan } from './scan/api';
import { Today } from './screens/Today';

const Onboarding = lazy(() => import('./screens/Onboarding'));
const Week = lazy(() => import('./screens/Week'));
const Courses = lazy(() => import('./screens/Courses'));
const CourseEdit = lazy(() => import('./screens/CourseEdit'));
const ClassEdit = lazy(() => import('./screens/ClassEdit'));
const Settings = lazy(() => import('./screens/Settings'));
const ProfileEdit = lazy(() => import('./screens/ProfileEdit'));
const Routines = lazy(() => import('./screens/Routines'));
const RoutineNew = lazy(() => import('./screens/RoutineNew'));
const Exams = lazy(() => import('./screens/Exams'));
const ExamEdit = lazy(() => import('./screens/ExamEdit'));
const Reminders = lazy(() => import('./screens/Reminders'));
const Share = lazy(() => import('./screens/Share'));
const Import = lazy(() => import('./screens/Import'));
const Data = lazy(() => import('./screens/Data'));
const Scan = lazy(() => import('./screens/Scan'));
const Review = lazy(() => import('./screens/Review'));
const Privacy = lazy(() => import('./screens/Privacy'));
const Update = lazy(() => import('./screens/Update'));

/** New screens start at the top. Going back keeps the browser's own position. */
function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0);
  }, [pathname, type]);
  return null;
}

/** Screens below need a routine. Without one, first-time setup comes first. */
function NeedsProfile() {
  const hasProfile = useApp((state) => state.data.profiles.length > 0);
  return hasProfile ? <Outlet /> : <Navigate to="/welcome" replace />;
}

export function App() {
  const { t } = useTranslation();
  const ready = useApp((state) => state.ready);
  const failed = useApp((state) => state.failed);

  if (!ready) return <Skeleton />;
  if (failed) {
    return (
      <main className="mx-auto max-w-xl p-4 pt-12">
        <Empty icon="alert" title={t('storage.title')} text={t('storage.text')}>
          <Button onClick={() => void load()}>{t('common.retry')}</Button>
        </Empty>
      </main>
    );
  }
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<Skeleton />}>
        <Routes>
          <Route path="/welcome" element={<Onboarding />} />
          {/* Share links also work for someone who has never opened the app. */}
          <Route path="/i" element={<Import />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route element={<NeedsProfile />}>
            <Route element={<Shell />}>
              <Route index element={<Today />} />
              <Route path="/week" element={<Week />} />
              <Route path="/exams" element={<Exams />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/settings" element={<Settings />} />
            </Route>
            <Route path="/courses/:id" element={<CourseEdit />} />
            <Route path="/class/new" element={<ClassEdit />} />
            <Route path="/class/:id" element={<ClassEdit />} />
            <Route path="/exam/new" element={<ExamEdit />} />
            <Route path="/exam/:id" element={<ExamEdit />} />
            <Route path="/routines" element={<Routines />} />
            <Route path="/routines/new" element={<RoutineNew />} />
            <Route path="/profile/:id" element={<ProfileEdit />} />
            <Route path="/reminders" element={<Reminders />} />
            <Route path="/share" element={<Share />} />
            <Route path="/data" element={<Data />} />
            <Route path="/update" element={<Update />} />
            {canScan && <Route path="/scan" element={<Scan />} />}
            {canScan && <Route path="/scan/:id" element={<Review />} />}
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
    </BrowserRouter>
  );
}
