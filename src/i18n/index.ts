import de from './de.json';
import type { Locale } from '../types';

export type UiTextMap = typeof de;

const loadedUiText: Partial<Record<Locale, UiTextMap>> = { de };
const inflightUiLoads: Partial<Record<Locale, Promise<UiTextMap>>> = {};

const uiLoaders: Record<Exclude<Locale, 'de'>, () => Promise<UiTextMap>> = {
  en: () => import('./en.json').then((m) => m.default as UiTextMap),
  fr: () => import('./fr.json').then((m) => m.default as UiTextMap),
  it: () => import('./it.json').then((m) => m.default as UiTextMap)
};

export const UI_TEXT: Partial<Record<Locale, UiTextMap>> & { de: UiTextMap } = loadedUiText as Partial<
  Record<Locale, UiTextMap>
> & { de: UiTextMap };

export function getUiText(locale: Locale): UiTextMap {
  return loadedUiText[locale] || de;
}

export function ensureUiLocaleLoaded(locale: Locale): Promise<UiTextMap> {
  const existing = loadedUiText[locale];
  if (existing) return Promise.resolve(existing);
  const pending = inflightUiLoads[locale];
  if (pending) return pending;

  const loader = uiLoaders[locale as Exclude<Locale, 'de'>];
  if (!loader) return Promise.resolve(de);

  const p = loader()
    .then((dict) => {
      loadedUiText[locale] = dict;
      return dict;
    })
    .finally(() => {
      delete inflightUiLoads[locale];
    });
  inflightUiLoads[locale] = p;
  return p;
}
