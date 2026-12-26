import { Component, lazy, Suspense, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Compass, LockKeyhole, TriangleAlert } from 'lucide-react';
import { lastHome, useAuth } from './lib/auth.jsx';
import { canOpen } from './lib/access.js';
import { useRouteSettled } from './lib/motion.js';
import Shell from './components/Shell.jsx';
import { LoadingMark } from './components/brand.jsx';
import { Button, Page } from './components/ui.jsx';

/** A page whose code loads on its own. Once the code is here, the page opens without a loading step. */
const page = (load, name = 'default') => {
  let ready;
  const fetch = () => load().then((m) => { ready = m[name]; return { default: ready }; });
  const Late = lazy(fetch);
  return Object.assign(function Page() { const [El] = useState(() => ready ?? Late); return <El />; }, { load: fetch });
};
// Everything else someone sees before signing in is one file. It follows the role page, so moving between those pages is instant.
const front = () => import('./pages/Public.jsx');
const roles = () => import('./components/auth/RoleSelection.jsx').then((m) => { front().catch(() => {}); return m; });
const home = () => import('./pages/Home.jsx');
const learnerPages = () => import('./pages/LearnerPages.jsx');
const instructorPages = () => import('./pages/InstructorPages.jsx');

const RoleSelection = page(roles); const RoleLogin = page(front, 'RoleLogin'); const Register = page(front, 'Register'); const Forgot = page(front, 'Forgot'); const ResetPassword = page(front, 'ResetPassword'); const PublicEnquiry = page(front, 'PublicEnquiry');
const OwnerHome = page(home, 'OwnerHome'); const StaffHome = page(home, 'StaffHome'); const ParentHome = page(learnerPages, 'ParentHome');
const InstructorHome = page(instructorPages, 'InstructorHome'); const MyLearners = page(instructorPages, 'MyLearners'); const Leave = page(instructorPages, 'Leave');
const LearnerHome = page(learnerPages, 'LearnerHome'); const MyLessons = page(learnerPages, 'MyLessons'); const MyProgress = page(learnerPages, 'MyProgress'); const MyLicence = page(learnerPages, 'MyLicence'); const MyPayments = page(learnerPages, 'MyPayments');
const MockTests = page(() => import('./pages/MockTests.jsx')); const Enquiries = page(() => import('./pages/Enquiries.jsx')); const Enquiry = page(() => import('./pages/Enquiries.jsx'), 'EnquiryDetail');
const Learners = page(() => import('./pages/Learners.jsx')); const Learner = page(() => import('./pages/Learners.jsx'), 'LearnerDetail'); const Calendar = page(() => import('./pages/Calendar.jsx'));
const Courses = page(() => import('./pages/Courses.jsx')); const Enrolments = page(() => import('./pages/Courses.jsx'), 'Enrolments'); const Instructors = page(() => import('./pages/Instructors.jsx'));
const Fleet = page(() => import('./pages/Fleet.jsx')); const Vehicle = page(() => import('./pages/Fleet.jsx'), 'VehicleDetail'); const Licences = page(() => import('./pages/Licences.jsx'));
const Finance = page(() => import('./pages/Finance.jsx')); const Invoice = page(() => import('./pages/Finance.jsx'), 'Invoice'); const Reports = page(() => import('./pages/Reports.jsx'));
const Automation = page(() => import('./pages/Automation.jsx')); const SettingsPage = page(() => import('./pages/Settings.jsx')); const Account = page(() => import('./pages/Settings.jsx'), 'Account');

const HOMES = { OWNER: OwnerHome, STAFF: StaffHome, INSTRUCTOR: InstructorHome, LEARNER: LearnerHome, PARENT: ParentHome };
const PAGES = {
  account: Account, enquiries: Enquiries, 'enquiries/:id': Enquiry, learners: Learners, 'learners/:id': Learner, calendar: Calendar, courses: Courses, enrolments: Enrolments, instructors: Instructors,
  fleet: Fleet, 'fleet/:id': Vehicle, licences: Licences, finance: Finance, 'invoices/:id': Invoice, reports: Reports, automation: Automation, settings: SettingsPage,
  'my-learners': MyLearners, leave: Leave, 'my-lessons': MyLessons, 'my-progress': MyProgress, 'mock-tests': MockTests, 'my-licence': MyLicence, 'my-payments': MyPayments,
};

const pageAt = (path) => { const [, first, second] = path.split('/'); return (second && PAGES[`${first}/:id`]) || PAGES[first]; };
const fetchPage = (path, role) => (pageAt(path) ?? HOMES[role])?.load().catch(() => {}); // a failed download is tried again when the page opens
/** Runs between "this is who you are" and showing the app, so the app opens on the page itself. */
export const prepare = (user) => fetchPage(window.location.pathname, user.role);

// Code starts loading while the session is still being checked, not after it.
const opening = window.location.pathname;
if (/^\/login\/?$/.test(opening)) roles(); else if (/^\/(login|register|forgot-password|reset-password|enquire)/.test(opening)) front(); else fetchPage(opening, lastHome()) ?? import('./components/bookings.jsx');

/** A page that has nothing to show: the road stops here, with the way back. */
const Lost = ({ title, icon: Icon, heading, children, action }) => (
  <Page title={null} name={title}>
    <div className="mx-auto flex max-w-xl flex-col items-center pt-[5vh] text-center">
      <div aria-hidden className="relative w-full max-w-[460px]">
        <svg viewBox="0 0 460 150" fill="none" className="w-full"><path d="M-10 132C70 132 96 112 124 88S178 52 230 52" stroke="var(--silver)" strokeWidth="30" /><path d="M-10 132C70 132 96 112 124 88S178 52 230 52" stroke="var(--mark)" strokeWidth="2.5" strokeDasharray="13 12" /><path d="M230 52c52 0 78 12 106 36s54 44 134 44" stroke="var(--line)" strokeWidth="2" strokeDasharray="5 9" /></svg>
        <span className="pop absolute top-[34.7%] left-1/2 -mt-9 -ml-9 grid size-[72px] place-items-center rounded-full border border-line bg-raised text-brand-text shadow-raise"><Icon className="size-7" strokeWidth={1.8} /></span>
      </div>
      <h1 className="mt-4 text-[25px] text-balance sm:text-[30px]">{heading}</h1>
      <p className="mt-2 max-w-[46ch] text-[15.5px] text-ink-2">{children}</p>
      <div className="mt-6">{action ?? <Button to="/" kind="primary">Go to your home page</Button>}</div>
    </div>
  </Page>
);
const NoAccess = () => <Lost title="Not available to you" icon={LockKeyhole} heading="Your account does not include this page">If you think it should, ask the school office to check your access.</Lost>;
const NotFound = () => <Lost title="Page not found" icon={Compass} heading="There is nothing at this address">The link may be old, or the record may have been removed.</Lost>;

/** Shows a recovery screen if a page crashes. Changing page clears it. */
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Lost title="This page hit a problem" icon={TriangleAlert} heading="Something on this page did not load properly" action={<Button kind="primary" onClick={() => window.location.reload()}>Reload the page</Button>}>Your saved work is safe.</Lost>;
  }
}
const Opening = () => <div className="grid min-h-dvh place-items-center bg-canvas" role="status" aria-label="Opening DriveFlow"><LoadingMark /></div>;

/** After signing in: back to the page someone was on, if this account may open it. */
function Landing() {
  const { user, can } = useAuth();
  const from = useLocation().state?.from;
  return <Navigate to={from && /^\/(?!\/)/.test(from) && canOpen(from, { user, can }) ? from : '/'} replace />;
}

export default function App() {
  const { user, can, ended } = useAuth();
  const { pathname, search } = useLocation();
  useRouteSettled();
  const open = [<Route key="e" path="/enquire" element={<PublicEnquiry />} />, <Route key="r" path="/reset-password" element={<ResetPassword />} />];
  const front = [<Route key="l" path="/login" element={<RoleSelection />} />, <Route key="i" path="/login/:role" element={<RoleLogin />} />, <Route key="n" path="/register" element={<Register />} />, <Route key="f" path="/forgot-password" element={<Forgot />} />];
  if (!user) {
    // Sign-in pages show at once, even while an earlier session is still being checked.
    return <Suspense fallback={<Opening />}><Routes>{open}{front}<Route path="*" element={user === undefined ? <Opening /> : <Navigate to="/login" replace state={ended === 'left' || pathname === '/' ? undefined : { from: pathname + search }} />} /></Routes></Suspense>;
  }
  const Home = HOMES[user.role];
  const guard = (path, El) => <Boundary key={pathname}>{canOpen(path, { user, can }) ? <El /> : <NoAccess />}</Boundary>;
  return (
    <Suspense fallback={<Opening />}>
      <Routes>
        {open}
        {['/login', '/login/:role', '/register', '/forgot-password'].map((p) => <Route key={p} path={p} element={<Landing />} />)}
        <Route element={<Shell onPoint={(to) => fetchPage(to, user.role)} />}>
          <Route index element={guard('', Home)} />
          {Object.entries(PAGES).map(([path, El]) => <Route key={path} path={path} element={guard(path, El)} />)}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
