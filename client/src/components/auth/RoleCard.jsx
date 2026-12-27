import { ArrowUpRight } from 'lucide-react';
import Photo, { warm } from './Photo.jsx';
import { Glide } from './AuthLayout.jsx';

const BASE = 'group card relative flex min-w-0 overflow-hidden rounded-[22px]! transition-[transform,border-color,box-shadow] duration-200 ease-glide hover:-translate-y-[3px] hover:border-vermilion/55 hover:shadow-raise focus-visible:-translate-y-[3px] active:translate-y-0 active:scale-[0.99]';
const Arrow = ({ className = '', style }) => <span aria-hidden style={style} className={`grid size-10 shrink-0 place-items-center rounded-full border transition-[background-color,border-color,color] duration-200 group-hover:border-brand group-hover:bg-brand group-hover:text-on-brand ${className}`}><ArrowUpRight className="size-[19px] transition-transform duration-200 ease-glide group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>;
const Chip = ({ icon: Icon, chosen, className = '' }) => <span className={`grid size-12 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand-text transition-colors duration-200 group-hover:bg-brand group-hover:text-on-brand ${className}`} style={chosen ? { viewTransitionName: 'role-icon' } : undefined}><Icon className="size-6" strokeWidth={1.8} aria-hidden /></span>;

export default function RoleCard({ id, role, chosen, onChoose, state, i }) {
  const link = { to: `/login/${id}`, state, onClick: () => onChoose(id), onPointerEnter: () => warm(role.photo), onFocus: () => warm(role.photo), style: { '--i': i } };
  const name = role.title ?? role.name;
  if (!role.wide) {
    return <Glide {...link} className={`${BASE} rise items-center gap-4 p-3.5 md:items-start md:p-5 md:max-lg:flex-col md:max-lg:gap-3`}><Chip icon={role.icon} chosen={chosen} /><span className="min-w-0 flex-1"><h3 className="text-[17px] sm:text-[22px]">{name}</h3><span className="mt-1 block max-w-[30ch] text-[14px] leading-normal text-ink-2 sm:text-[15px]">{role.pitch}</span></span><Arrow className="border-line text-ink md:max-lg:absolute md:max-lg:top-5 md:max-lg:right-5" /></Glide>;
  }
  // Two wide cards: the photo fades into the card. On phones they become rows like the others.
  return (
    <Glide {...link} className={`${BASE} rise items-center gap-4 p-3.5 [--h:clamp(176px,21.6vh,204px)] sm:h-[var(--h)] sm:items-stretch sm:p-0`}>
      <span className="relative size-12 shrink-0 overflow-hidden rounded-[14px] sm:absolute sm:inset-y-0 sm:right-0 sm:size-auto sm:h-full sm:max-w-[60%] sm:aspect-[873/519] sm:rounded-none sm:[mask-image:linear-gradient(to_right,transparent,#000_26%)]" style={chosen ? { viewTransitionName: 'role-photo' } : undefined}><Photo eager name={role.photo} sizes="(min-width: 640px) 400px, 80px" focus={role.focus} className="transition-transform duration-500 ease-glide max-sm:origin-[36%_28%] max-sm:scale-[1.8] sm:group-hover:scale-[1.03]" /></span>
      <span className="relative flex min-w-0 flex-1 flex-col sm:w-[46%] sm:flex-none sm:justify-center sm:pl-6 lg:pl-[26px]"><Chip icon={role.icon} chosen={chosen} className="max-sm:hidden" /><h3 className="text-[17px] sm:mt-3 sm:text-[24px]">{name}</h3><span className="mt-1 block text-[14px] leading-normal text-ink-2 sm:max-w-[28ch] sm:text-[15px]">{role.pitch}</span></span>
      {/* Sized and placed from the card's height, so it always sits on the same spot of the photo. */}
      <Arrow className="border-line text-ink sm:absolute sm:right-[calc(var(--h)*0.146)] sm:bottom-[calc(var(--h)*0.112)] sm:size-[calc(var(--h)*0.216)]! sm:border-transparent sm:bg-white sm:text-carbon sm:shadow-raise" />
    </Glide>
  );
}
