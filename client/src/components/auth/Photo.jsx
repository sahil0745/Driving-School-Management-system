const WIDE = new Set(['instructor']);
const widths = (name) => (WIDE.has(name) ? [720, 1200, 1800] : [560, 960, 1400]);
const file = (name, w, ext) => `/assets/authentication/${name}-${w}.${ext}`;

/** A responsive photo. The small file shows at once and the sharp one replaces it, with the space reserved. */
export default function Photo({ name, sizes, alt = '', focus = '50% 50%', className = '', eager }) {
  const list = widths(name); const [w, h] = WIDE.has(name) ? [2272, 1704] : [1824, 2272];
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
export function warm(name) { const list = widths(name); new Image().src = file(name, window.devicePixelRatio > 1.4 ? list[2] : list[1], 'avif'); }
