import { el, toDom } from '../render/vnode';

const PATHS = {
  select: 'M5 2.8v13.6l3.4-3.3 2.4 5.3 2.2-1-2.4-5.2h4.8z',
  hand: 'M7 10V4.6a1.2 1.2 0 0 1 2.4 0V9m0-.2V3.6a1.2 1.2 0 0 1 2.4 0V9m0-.2V4.6a1.2 1.2 0 0 1 2.4 0V10m0-.2V7a1.2 1.2 0 0 1 2.4 0v5.4c0 3.1-2.2 5.6-5.2 5.6H10c-1.8 0-3-.8-4-2.2l-2.4-3.2a1.3 1.3 0 0 1 2-1.6L7 12.4V10',
  undo: 'M7.5 4.5 3.5 8.5l4 4M3.5 8.5H12a4.5 4.5 0 0 1 0 9H9',
  redo: 'M12.5 4.5l4 4-4 4M16.5 8.5H8a4.5 4.5 0 0 0 0 9h3',
  file: 'M5 2.5h7l3.5 3.5v11.5H5zM12 2.5V6h3.5M10 9v6M7 12h6',
  open: 'M2.5 5.5a1 1 0 0 1 1-1h4l2 2h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z',
  save: 'M10 3v9M6.5 8.5 10 12l3.5-3.5M3.5 13v3.5h13V13',
  export: 'M10 12.5V3M6.5 6.5 10 3l3.5 3.5M4 10v6.5h12V10',
  link: 'M8.5 11.5l3-3M7.2 9.3l-1.9 1.9a2.8 2.8 0 0 0 4 4l1.9-1.9M12.8 10.7l1.9-1.9a2.8 2.8 0 0 0-4-4L8.8 6.7',
  help: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM7.8 7.8a2.2 2.2 0 1 1 3 2c-.6.3-.8.7-.8 1.3v.4M10 14v.4',
  plus: 'M4 10h12M10 4v12',
  minus: 'M4 10h12',
  fit: 'M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5',
  trash: 'M4 6h12M8 6V3.8h4V6M5.5 6l.8 10.5h7.4L14.5 6',
  swap: 'M4 7h11M12 4l3 3-3 3M16 13H5M8 10l-3 3 3 3',
  close: 'M5 5l10 10M15 5 5 15',
  copy: 'M7 7h9.5v10.5H7zM4 13.5V3.5h9.5',
  duplicate: 'M7 7h9.5v10.5H7zM4 13.5V3.5h9.5M11.75 9.5v6M8.75 12.5h6',
  globe: 'M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM2.5 10h15M10 2.5c2 2 3 4.5 3 7.5s-1 5.5-3 7.5c-2-2-3-4.5-3-7.5s1-5.5 3-7.5z',
  'align-left': 'M3 3v14M6 5.5h9v3H6zM6 11.5h6v3H6z',
  'align-hcenter': 'M10 3v14M5 5.5h10v3H5zM7 11.5h6v3H7z',
  'align-right': 'M17 3v14M5 5.5h9v3H5zM8 11.5h6v3H8z',
  'align-top': 'M3 3h14M5.5 6v9h3V6zM11.5 6v6h3V6z',
  'align-vcenter': 'M3 10h14M5.5 5v10h3V5zM11.5 7v6h3V7z',
  'align-bottom': 'M3 17h14M5.5 5v9h3V5zM11.5 8v6h3V8z',
  'distribute-horizontal': 'M3 3v14M17 3v14M8 6h4v8H8z',
  'distribute-vertical': 'M3 3h14M3 17h14M6 8h8v4H6z',
} as const;

export type IconName = keyof typeof PATHS;

const FILLED: ReadonlySet<IconName> = new Set<IconName>(['select']);

export function icon(name: IconName): SVGElement {
  const filled = FILLED.has(name);
  return toDom(
    el('svg', { viewBox: '0 0 20 20', width: 18, height: 18, 'aria-hidden': 'true', focusable: 'false', class: 'icon' }, [
      el('path', {
        d: PATHS[name],
        fill: filled ? 'currentColor' : 'none',
        stroke: 'currentColor',
        'stroke-width': filled ? 1 : 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    ]),
  );
}
