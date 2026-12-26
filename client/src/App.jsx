import { Component, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import Shell, { Logo } from './components/Shell.jsx';
import { Button, Empty, Page } from './components/ui.jsx';
import { Forgot, Login, PublicEnquiry, Register, ResetPassword } from './pages/Public.jsx';

const page = (load, name = 'default') => lazy(() => load().then((m) => ({ default: m[name] })));
const home = () => import('./pages/Home.jsx');
const learnerPages = () => import('./pages/LearnerPages.jsx');
const instructorPages = () => import('./pages/InstructorPages.jsx');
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
const NoAccess = () => <Page title="Not available to you"><div className="panel"><Empty title="Your account does not include this page" action={<Button to="/" kind="primary">Go to your home page</Button>} /></div></Page>;
const NotFound = () => <Page title="Page not found"><div className="panel"><Empty title="There is nothing at this address" action={<Button to="/" kind="primary">Go to your home page</Button>} /></div></Page>;

/** Shows a recovery screen if a page crashes. Changing page clears it. */
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Page title="This page hit a problem"><div className="panel"><Empty title="Something on this page did not load properly" action={<Button kind="primary" onClick={() => window.location.reload()}>Reload the page</Button>}>Your saved work is safe.</Empty></div></Page>;
  }
}

export default function App() {
  const { user, can } = useAuth();
  const { pathname } = useLocation();
  if (user === undefined) return <div className="grid min-h-dvh place-items-center" role="status" aria-label="Opening DriveFlow"><Logo className="text-sign" /></div>;
  const open = [<Route key="e" path="/enquire" element={<PublicEnquiry />} />, <Route key="r" path="/reset-password" element={<ResetPassword />} />];
  if (!user) return <Routes>{open}<Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} /><Route path="/forgot-password" element={<Forgot />} /><Route path="*" element={<Navigate to="/login" replace state={{ from: pathname }} />} /></Routes>;

  const Home = HOMES[user.role];
  const allow = (ok, el) => <Boundary key={pathname}>{ok ? el : <NoAccess />}</Boundary>;
  const is = (r) => user.role === r;
  return (
    <Routes>
      {open}
      <Route element={<Shell />}>
        <Route index element={allow(true, <Home />)} />
        <Route path="login" element={<Navigate to="/" replace />} /><Route path="register" element={<Navigate to="/" replace />} />
        <Route path="account" element={allow(true, <Account />)} />
        <Route path="enquiries" element={allow(can('enquiries.manage'), <Enquiries />)} /><Route path="enquiries/:id" element={allow(can('enquiries.manage'), <Enquiry />)} />
        <Route path="learners" element={allow(can('learners.manage'), <Learners />)} /><Route path="learners/:id" element={allow(can('learners.manage') || is('INSTRUCTOR'), <Learner />)} />
        <Route path="calendar" element={allow(can('bookings.manage') || is('INSTRUCTOR'), <Calendar />)} />
        <Route path="courses" element={allow(can('enrolments.manage'), <Courses />)} /><Route path="enrolments" element={allow(can('enrolments.manage'), <Enrolments />)} />
        <Route path="instructors" element={allow(can('instructors.view', 'instructors.manage'), <Instructors />)} />
        <Route path="fleet" element={allow(can('vehicles.view', 'vehicles.report'), <Fleet />)} /><Route path="fleet/:id" element={allow(can('vehicles.view'), <Vehicle />)} />
        <Route path="licences" element={allow(can('licences.manage'), <Licences />)} />
        <Route path="finance" element={allow(can('payments.record'), <Finance />)} /><Route path="invoices/:id" element={allow(can('payments.record') || is('LEARNER'), <Invoice />)} />
        <Route path="reports" element={allow(can('reports.view'), <Reports />)} /><Route path="automation" element={allow(can('automation.view'), <Automation />)} /><Route path="settings" element={allow(can('settings.manage'), <SettingsPage />)} />
        <Route path="my-learners" element={allow(is('INSTRUCTOR'), <MyLearners />)} /><Route path="leave" element={allow(is('INSTRUCTOR'), <Leave />)} />
        <Route path="my-lessons" element={allow(is('LEARNER'), <MyLessons />)} /><Route path="my-progress" element={allow(is('LEARNER'), <MyProgress />)} /><Route path="mock-tests" element={allow(is('LEARNER'), <MockTests />)} />
        <Route path="my-licence" element={allow(is('LEARNER'), <MyLicence />)} /><Route path="my-payments" element={allow(is('LEARNER'), <MyPayments />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
