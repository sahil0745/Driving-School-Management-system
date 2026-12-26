import { ArrowRight } from 'lucide-react';
import Photo, { warm } from './Photo.jsx';
import { Glide } from './AuthLayout.jsx';

const BASE = 'group card relative flex min-w-0 overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-glide hover:-translate-y-[3px] hover:border-vermilion/55 hover:shadow-raise focus-visible:-translate-y-[3px] active:translate-y-0 active:scale-[0.99]';
const Arrow = ({ className = '' }) => <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full border border-line-strong text-ink transition-[background-color,border-color,color] duration-200 group-hover:border-brand group-hover:bg-brand group-hover:text-on-brand ${className}`}><ArrowRight className="size-[18px] transition-transform duration-200 ease-glide group-hover:translate-x-0.5" /></span>;
const Chip = ({ icon: Icon, chosen, className = 'size-14 rounded-[14px] sm:size-12' }) => <span className={`grid shrink-0 place-items-center bg-silver text-ink transition-colors duration-200 group-hover:bg-brand-soft group-hover:text-brand-text ${className}`} style={chosen ? { viewTransitionName: 'role-icon' } : undefined}><Icon className="size-[22px]" strokeWidth={1.8} aria-hidden /></span>;

export default function RoleCard({ id, role, chosen, onChoose, state, i }) {
  const link = { to: `/login/${id}`, state, onClick: () => onChoose(id), onPointerEnter: () => warm(role.photo), onFocus: () => warm(role.photo), style: { '--i': i } };
  const name = role.title ?? role.name;
  if (!role.wide) {
    return <Glide {...link} className={`${BASE} rise items-center gap-3.5 px-3.5 py-3 sm:gap-4 sm:px-5 sm:py-4 md:max-lg:flex-col md:max-lg:items-start md:max-lg:gap-3.5`}><Chip icon={role.icon} chosen={chosen} /><span className="min-w-0 flex-1"><h3 className="text-[17px]">{name}</h3><span className="mt-0.5 block text-[14px] leading-snug text-ink-2">{role.pitch}</span></span><Arrow className="md:max-lg:absolute md:max-lg:top-4 md:max-lg:right-4" /></Glide>;
  }
  // Two wide cards with a photo. The photo's edge bends like a road. On phones they become rows like the others.
  return (
    <Glide {...link} className={`${BASE} rise items-center gap-3.5 px-3.5 py-3 sm:h-[clamp(180px,27vh,290px)] sm:items-stretch sm:p-0`}>
      <span className="relative size-14 shrink-0 overflow-hidden rounded-[14px] sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-[52%] sm:rounded-none sm:rounded-tl-[38%_100%]" style={chosen ? { viewTransitionName: 'role-photo' } : undefined}><Photo eager name={role.photo} sizes="(min-width: 640px) 340px, 60px" focus={role.focus} className="transition-transform duration-500 ease-glide group-hover:scale-[1.03]" /></span>
      <span className="relative flex min-w-0 flex-1 flex-col sm:w-[52%] sm:flex-none sm:justify-between sm:py-5 sm:pl-6 lg:py-6 lg:pl-7"><span className="hidden sm:block"><Chip icon={role.icon} chosen={chosen} /></span><span className="flex items-end justify-between gap-3"><span className="min-w-0"><h3 className="text-[17px] sm:text-[23px]">{name}</h3><span className="mt-0.5 block text-[14px] leading-snug text-ink-2 sm:mt-1 sm:max-w-[24ch] sm:text-[15px]">{role.pitch}</span></span></span></span>
      <Arrow className="sm:absolute sm:right-4 sm:bottom-4 sm:size-11 sm:border-transparent sm:bg-white sm:text-carbon sm:shadow-raise" />
    </Glide>
  );
}
