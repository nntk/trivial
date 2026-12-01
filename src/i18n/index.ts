import de from './de.json';
import en from './en.json';
import fr from './fr.json';
import it from './it.json';
import type { Locale } from '../types';

export type UiTextMap = typeof de;

export const UI_TEXT: Record<Locale, UiTextMap> = {
  de,
  en,
  fr,
  it
};
