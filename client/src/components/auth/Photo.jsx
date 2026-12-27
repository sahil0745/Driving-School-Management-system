// Every photo: the widths on disk, then its full size. The rest are portraits.
const SHOTS = {
  staff: [[720, 1200, 2336], 2336, 1760],
  instructor: [[480, 960], 960, 1200],
  learner: [[480, 960], 960, 1200],
};
const shot = (name) => SHOTS[name] ?? [[560, 960, 1400], 1824, 2272];
const file = (name, w, ext) => `/assets/authentication/${name}-${w}.${ext}`;

/** A responsive photo. The small file shows at once and the sharp one replaces it, with the space reserved. */
export default function Photo({ name, sizes, alt = '', focus = '50% 50%', className = '', eager }) {
  const [list, w, h] = shot(name);
  const set = (ext) => list.map((x) => `${file(name, x, ext)} ${x}w`).join(', ');
  return (
    <picture className="contents">
      <source type="image/avif" srcSet={set('avif')} sizes={sizes} /><source type="image/webp" srcSet={set('webp')} sizes={sizes} />
      <img src={file(name, list[1], 'webp')} alt={alt} width={w} height={h} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async"
        className={`size-full object-cover ${className}`} style={{ objectPosition: focus, backgroundImage: eager ? `url(${file(name, list[0], 'avif')})` : undefined, backgroundSize: 'cover', backgroundPosition: focus }} />
    </picture>
  );
}
/** Fetches the next page's photo while the pointer is still on the card. */
export function warm(name) { const [list] = shot(name); new Image().src = file(name, window.devicePixelRatio > 1.4 ? list.at(-1) : list[1], 'avif'); }
