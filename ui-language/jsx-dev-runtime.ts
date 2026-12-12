import { jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime';
import { localizedTag } from './element';
export { Fragment } from 'react/jsx-dev-runtime';
export type { JSX } from 'react/jsx-dev-runtime';
export const jsxDEV: typeof reactJsxDEV = (type, props, key, isStaticChildren, source, self) => reactJsxDEV(typeof type === 'string' ? localizedTag(type) : type, props, key, isStaticChildren, source, self);
