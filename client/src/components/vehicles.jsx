import { useId } from 'react';

// Drawings of a vehicle category. They never claim to be a photo or a particular model.
function Defs({ id }) {
  return (
    <defs>
      <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".55" stopColor="#eef1f5" /><stop offset="1" stopColor="#c6cdd7" /></linearGradient>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#4a515c" /><stop offset=".5" stopColor="#23272e" /><stop offset="1" stopColor="#171a1f" /></linearGradient>
      <radialGradient id={`${id}s`}><stop offset="0" stopColor="#0b0c0e" stopOpacity=".34" /><stop offset="1" stopColor="#0b0c0e" stopOpacity="0" /></radialGradient>
    </defs>
  );
}
function Wheel({ x, y, r, spokes = 5 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="var(--tyre)" /><circle r={r * 0.68} fill="#d5dae1" /><circle r={r * 0.6} fill="#2b2f36" />
      {Array.from({ length: spokes }, (_, i) => <path key={i} d={`M${-r * 0.1} 0L${-r * 0.075} ${-r * 0.62}L${r * 0.075} ${-r * 0.62}L${r * 0.1} 0Z`} fill="#d5dae1" transform={`rotate(${(360 / spokes) * i})`} />)}
      <circle r={r * 0.15} fill="#aab2bd" />
    </g>
  );
}

export function CarArt({ className = 'w-56' }) {
  const id = useId();
  return (
    <svg viewBox="0 0 320 128" className={className} aria-hidden>
      <Defs id={id} />
      <ellipse cx="162" cy="116" rx="146" ry="9" fill={`url(#${id}s)`} />
      <path d="M30 98C23 98 20 95 19.500 90L18 82C17 70 21 60 29 54L51 27C57 20 65 17 77 16L148 14C170 14 185 20 200 32L223 50C250 52 277 56 291 64C300 69 304 77 304 87L303 93C302 96 299 98 296 98Z" fill={`url(#${id}b)`} stroke="#aeb7c3" strokeWidth="1.200" />
      <path d="M20 86L303 86L303 93C302 96 299 98 296 98L30 98C23 98 20 95 19.500 90Z" fill="#30353d" />
      <path d="M121 24L148 23C165 23 177 28 187 37L200 49L121 50Z" fill={`url(#${id}g)`} /><path d="M114 24L114 50L50 51L63 32C66 27 70 25 78 24.600Z" fill={`url(#${id}g)`} />
      <path d="M134 24L122 49L130 49L143 23.500Z" fill="#fff" opacity=".14" />
      <path d="M117.500 22L117.500 86M203 50C207 62 206 76 200 86" fill="none" stroke="#aeb7c3" strokeWidth="1.100" />
      <path d="M30 66C90 58 190 58 292 68" fill="none" stroke="#c9d0d9" strokeWidth="1.200" />
      <path d="M127 60h13M60 60h13" stroke="#9aa4b1" strokeWidth="2.600" strokeLinecap="round" />
      <path d="M190 48l9-6c4-2 8-1 8 3v4z" fill="#e4e8ed" stroke="#aeb7c3" strokeWidth="1" />
      <path d="M285 65L299 71L301 78L281 74Z" fill="#fff" stroke="#8d97a5" strokeWidth="1" /><path d="M21 62L31 58L31 71L19 74Z" fill="#c5341a" />
      <path d="M52 98A26 26 0 0 1 104 98ZM220 98A26 26 0 0 1 272 98Z" fill="#17191d" />
      <Wheel x={78} y={96} r={21} /><Wheel x={246} y={96} r={21} />
      <g transform="translate(150 63)"><rect width="21" height="19" rx="3" fill="#fff" stroke="#d3d9e0" /><path d="M7 4.500h3v7.200h4.600v2.800H7z" fill="#c5341a" /></g>
    </svg>
  );
}

export function ScooterArt({ className = 'w-56' }) {
  const id = useId();
  return (
    <svg viewBox="0 0 320 128" className={className} aria-hidden>
      <Defs id={id} />
      <ellipse cx="160" cy="116" rx="96" ry="8" fill={`url(#${id}s)`} />
      <path d="M206 34L222 96" stroke="var(--part-1)" strokeWidth="6" strokeLinecap="round" />
      <Wheel x={106} y={98} r={18} spokes={6} /><Wheel x={222} y={98} r={18} spokes={6} />
      <path d="M144 92H190C196 92 198 88 199 82L203 86C202 98 196 104 186 104H138Z" fill="var(--part-1)" />
      <path d="M82 62C90 52 106 48 124 50L156 53C158 68 156 84 152 98L130 99C126 84 114 76 101 78C93 79 86 83 81 90C75 82 76 70 82 62Z" fill={`url(#${id}b)`} stroke="#aeb7c3" strokeWidth="1.200" />
      <path d="M94 70C110 64 130 66 148 74" fill="none" stroke="#c5341a" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M84 55C96 42 118 40 138 42C152 43 161 47 160 54L126 50C108 49 96 52 86 59Z" fill="var(--part-2)" />
      <path d="M190 98C184 80 187 56 198 36C202 31 212 31 214 38C218 54 213 82 204 96C200 101 193 102 190 98Z" fill={`url(#${id}b)`} stroke="#aeb7c3" strokeWidth="1.200" />
      <path d="M200 92C204 80 214 74 226 76C236 78 243 86 244 94L232 90C226 85 216 86 209 95Z" fill={`url(#${id}b)`} stroke="#aeb7c3" strokeWidth="1.200" />
      <path d="M203 28C212 24 223 28 224 38C224 43 219 46 212 45L199 40Z" fill={`url(#${id}b)`} stroke="#aeb7c3" strokeWidth="1.200" /><path d="M216 31C221 32 224 36 223 41L216 42Z" fill="#fff" stroke="#8d97a5" />
      <path d="M208 28L186 21M206 27L204 9" stroke="var(--part-1)" strokeWidth="4" strokeLinecap="round" /><ellipse cx="203" cy="8" rx="8" ry="5" fill="var(--part-1)" transform="rotate(-14 203 8)" />
      <path d="M78 66L70 62L72 74L78 76Z" fill="#c5341a" />
      <g transform="translate(192 56)"><rect width="16" height="15" rx="2.500" fill="#fff" stroke="#d3d9e0" /><path d="M5.200 3.500h2.500v5.700h3.600v2.300H5.200z" fill="#c5341a" /></g>
    </svg>
  );
}
export const VehicleArt = ({ type, className }) => (type === 'SCOOTER' ? <ScooterArt className={className} /> : <CarArt className={className} />);

/** The photographed learner car, cut out so it can stand on any surface. */
export function CarPhoto({ className = '', sizes = '(min-width: 1024px) 620px, 90vw', eager }) {
  const set = (ext) => [520, 860, 1360].map((w) => `/assets/vehicles/learner-car-${w}.${ext} ${w}w`).join(', ');
  return (
    <picture><source type="image/avif" srcSet={set('avif')} sizes={sizes} /><source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src="/assets/vehicles/learner-car-860.webp" width="1700" height="840" alt="" className={className} fetchPriority={eager ? 'high' : undefined} loading={eager ? undefined : 'lazy'} decoding="async" />
    </picture>
  );
}
