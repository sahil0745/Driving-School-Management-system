import { Navigate, useLocation, useParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth.jsx';
import { useFeedback } from '../feedback.jsx';
import { v } from '../Form.jsx';
import { Button } from '../ui.jsx';
import AuthForm from './AuthForm.jsx';
import AuthJourney from './AuthJourney.jsx';
import AuthLayout, { SessionNote } from './AuthLayout.jsx';
import AuthVisual, { AuthBanner } from './AuthVisual.jsx';
import { ROLES, roleByCode } from './roleConfig.js';

const HOMES = { INSTRUCTOR: () => import('../../pages/InstructorPages.jsx'), LEARNER: () => import('../../pages/LearnerPages.jsx'), PARENT: () => import('../../pages/LearnerPages.jsx') };
const homeOf = (code) => (HOMES[code] ?? (() => import('../../pages/Home.jsx')))();

export default function RoleLogin() {
  const { role: id } = useParams();
  const role = ROLES[id];
  const { login } = useAuth();
  const { toast } = useFeedback();
  const { state } = useLocation();
  if (!role) return <Navigate to="/login" replace />;
  const Icon = role.icon;
  const enter = async (values, welcome) => {
    // The account's real role comes from the server. The page someone chose never changes what they may open.
    const user = await login(values, (u) => welcome(() => homeOf(u.role)));
    const real = ROLES[roleByCode(user.role)];
    if (real && real !== role) toast(`This is ${/^[aeiou]/i.test(real.name) ? 'an' : 'a'} ${real.name.toLowerCase()} account, so we opened the ${real.name.toLowerCase()} workspace.`);
  };
  return (
    <AuthLayout key={id} title={`${role.name} sign-in`} visual={<AuthVisual id={id} role={role} />} banner={<AuthBanner role={role} />} backState={{ ...state, last: id }}>
      <div className="rise" style={{ '--i': 1 }}>
        <span className="mb-5 grid size-[52px] place-items-center rounded-[15px] bg-brand-soft text-brand-text max-lg:hidden" style={{ viewTransitionName: 'role-icon' }}><Icon className="size-6" aria-hidden /></span>
        <h1 className="text-[28px] sm:text-[34px]">{role.name} sign-in</h1>
        <p className="mt-2 mb-7 text-[15.5px] text-ink-2">Enter the email and password for your account.</p>
        <SessionNote />
        <AuthForm submit={role.submit} onSubmit={enter} fields={[
          { name: 'email', label: 'Email address', type: 'email', autoComplete: 'username', placeholder: 'name@example.com', rule: v.email },
          { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password', rule: v.text(200), aside: <Link to="/forgot-password" state={{ role: id }} className="link relative text-[14px] after:absolute after:-inset-x-2 after:-inset-y-3">Forgot password?</Link> },
        ]} before={import.meta.env.DEV ? (form) => (
          <button type="button" className="link relative mt-3 text-[13.5px] after:absolute after:-inset-x-2 after:-inset-y-2.5" onClick={() => { form.setValue('email', `${id}@driveflow.example`, { shouldValidate: true }); form.setFocus('password'); }}>Local testing: use the demo {role.name.toLowerCase()} email</button>
        ) : undefined} />
      </div>
      {role.join ? (
        <div className="rise mt-6 border-t border-line pt-6" style={{ '--i': 3 }}><p className="mb-3 text-[14.5px] text-ink-2">New to FirstGear?</p><div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"><Button to="/register">Create learner account</Button><Button to="/enquire">Explore available courses</Button></div></div>
      ) : <p className="rise mt-6 border-t border-line pt-5 text-[14.5px] text-ink-2" style={{ '--i': 3 }}>{role.help}</p>}
      <div className="mt-8 rounded-card bg-silver p-5 lg:hidden"><p className="mb-4 text-[14.5px] text-ink-2">{role.text}</p><AuthJourney steps={role.steps} shape="wave" label="How it works" /></div>
    </AuthLayout>
  );
}
