import { useWidth } from '../../lib/motion.js';
import { Logo } from '../brand.jsx';
import AuthJourney from './AuthJourney.jsx';
import Photo from './Photo.jsx';

const SIZES = '(min-width: 1024px) 55vw, 100vw';
const shared = { viewTransitionName: 'role-photo' };
const HERO = 'rise font-display font-extrabold tracking-[-0.035em] leading-[1.04] text-[clamp(38px,3.700vw,58px)]';
const LEAD = 'rise mt-4 text-[17px] leading-relaxed';

/** The photo fades into the dark panel; the learning road runs across the foot of it. */
function LearnerVisual({ role }) {
  return (
    <div className="on-graphite relative flex h-full flex-col justify-end bg-carbon">
      <div className="settle absolute inset-y-0 right-0 w-[86%] [mask-image:linear-gradient(to_right,transparent,#000_26%),linear-gradient(to_top,transparent_12%,#000_62%)] [mask-composite:intersect]" style={shared}><Photo eager name={role.photo} sizes="(min-width: 1024px) 60vw, 100vw" alt={role.alt} focus={role.focus} /></div>
      {/* Shade only behind the words and the logo, so the face stays bright. */}
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(62%_36%_at_14%_60%,rgb(20_21_24/0.88)_30%,transparent),radial-gradient(38%_16%_at_12%_6%,rgb(20_21_24/0.8)_30%,transparent)]" />
      <div className="relative px-10 xl:px-14"><p className={`${HERO} max-w-[13ch] text-white`}>{role.heading}</p><p className={`${LEAD} max-w-[36ch] text-on-dark`} style={{ '--i': 1 }}>{role.text}</p></div>
      <AuthJourney steps={role.steps} shape="road" label="From enrolment to licence" className="mt-4 mb-7 overflow-hidden xl:mb-10" />
    </div>
  );
}
/** The photo ends in a curve and the route line follows it. */
function InstructorVisual({ role }) {
  const [box, w] = useWidth();
  const curve = Math.round(Math.min(132, w * 0.17));
  return (
    <div ref={box} className="on-graphite flex h-full flex-col bg-graphite">
      <div className="relative min-h-0 flex-1">
        <div className="settle absolute inset-0 overflow-hidden" style={{ ...shared, borderBottomLeftRadius: `100% ${curve}px` }}><Photo eager name="instructor" sizes={SIZES} alt={role.alt} focus={role.focus} /><div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(20_21_24/0.55),transparent_26%)]" /></div>
      </div>
      <div className="relative" style={{ marginTop: -curve }}><AuthJourney steps={role.steps} shape="arc" curve={curve} label="An instructor's day" /></div>
      <div className="px-10 pt-5 pb-10 xl:px-14 xl:pb-14"><p className={`${HERO} max-w-[15ch] text-white`}>{role.heading}</p><p className={`${LEAD} max-w-[40ch] text-on-dark-2`} style={{ '--i': 1 }}>{role.text}</p></div>
    </div>
  );
}
/** Quiet and dark: the fleet outside the window, one fine instrument line. */
function OwnerVisual({ role }) {
  return (
    <div className="on-graphite relative flex h-full flex-col justify-between bg-carbon p-10 xl:p-14">
      <div className="settle absolute inset-0" style={shared}><Photo eager name="owner" sizes={SIZES} alt={role.alt} focus={role.focus} /></div>
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(100deg,rgb(20_21_24/0.93)_8%,rgb(20_21_24/0.62)_44%,rgb(20_21_24/0.08)_78%),linear-gradient(to_top,rgb(20_21_24/0.9),transparent_38%)]" />
      <div className="relative mt-[13vh]"><p className={`${HERO} max-w-[9ch] text-white`}>{role.heading}</p><span aria-hidden className="grow-x mt-6 block h-[3px] w-16 rounded-full bg-accent" style={{ '--d': 200 }} /><p className={`${LEAD} max-w-[26ch] text-on-dark`} style={{ '--i': 1 }}>{role.text}</p></div>
      <AuthJourney steps={role.steps} shape="dial" label="What the owner workspace covers" className="relative" />
    </div>
  );
}
/** Light and orderly, like a clear desk. The steps stand on the photo. */
function StaffVisual({ role }) {
  return (
    <div className="flex h-full flex-col bg-silver pt-[104px] pl-10 dark:bg-surface xl:pl-14">
      <p className={`${HERO} max-w-[14ch] pr-8`}>{role.heading}</p><p className={`${LEAD} max-w-[44ch] pr-8 text-ink-2`} style={{ '--i': 1 }}>{role.text}</p>
      <div className="on-graphite relative mt-7 min-h-0 flex-1">
        <div className="settle absolute inset-0 overflow-hidden rounded-tl-[28px]" style={shared}><Photo eager name="staff" sizes={SIZES} alt={role.alt} focus={role.focus} /><div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgb(20_21_24/0.9),rgb(20_21_24/0.6)_22%,transparent_46%)]" /></div>
        <AuthJourney steps={role.steps} shape="line" label="How work moves through the office" className="absolute! inset-x-8 bottom-6" />
      </div>
    </div>
  );
}
/** Warm and calm: the photo in an arch, the path beside it. */
function ParentVisual({ role }) {
  return (
    <div className="relative h-full overflow-hidden bg-brand-soft">
      <div className="settle absolute top-0 right-0 bottom-0 w-[55%] overflow-hidden rounded-tl-[46%_28%] xl:w-[57%]" style={shared}><Photo eager name="parent" sizes={SIZES} alt={role.alt} focus="78% 30%" /></div>
      <div className="relative flex h-full w-[300px] flex-col justify-between pt-[132px] pb-12 pl-10 xl:pl-14">
        <div><p className={`${HERO} max-w-[8ch]`}>{role.heading}</p><p className={`${LEAD} max-w-[21ch] text-ink-2`} style={{ '--i': 1 }}>{role.text}</p></div>
        <AuthJourney steps={role.steps} shape="wave" label="How parents stay involved" />
      </div>
    </div>
  );
}
const VISUALS = { learner: LearnerVisual, instructor: InstructorVisual, owner: OwnerVisual, staff: StaffVisual, parent: ParentVisual };
const LIGHT = new Set(['staff', 'parent']);

export default function AuthVisual({ id, role }) {
  const Visual = VISUALS[id];
  return <div className="relative h-full"><Visual role={role} /><Logo className={`absolute top-9 left-10 xl:left-14 ${LIGHT.has(id) ? '' : 'on-graphite text-white!'}`} /></div>;
}
/** The same photo as a short banner on phones and small tablets. */
export function AuthBanner({ role }) {
  return (
    <div className="on-graphite relative h-[clamp(176px,27dvh,260px)] overflow-hidden bg-carbon" >
      <div className="settle absolute inset-0" style={shared}><Photo eager name={role.photo} sizes="100vw" alt={role.alt} focus={role.focus} /></div>
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgb(20_21_24/0.92),rgb(20_21_24/0.3)_62%,transparent)]" />
      <p className="rise absolute inset-x-5 bottom-4 max-w-[17ch] font-display text-[27px] leading-[1.1] font-extrabold tracking-[-0.03em] text-white sm:inset-x-8 sm:text-[34px]">{role.heading}</p>
    </div>
  );
}
