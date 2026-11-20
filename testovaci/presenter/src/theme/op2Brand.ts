import logoSvg from '../assets/op2-logo.svg?raw';
import logoPng from '../assets/op2-logo.png?inline';

/** Exact user-supplied school artwork, embedded so exports need no asset server. */
export const OP2_BLUE = '#1674bb';
export const OP2_LOGO_SVG_DATA_URI = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoSvg)}`;
export const OP2_LOGO_PNG_DATA_URI = logoPng;
