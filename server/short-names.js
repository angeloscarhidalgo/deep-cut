import { COUNTRY_SHORT } from '../data/short-forms.js';
import { normalize } from '../core/match.js';

// "en.uae" -> "United Arab Emirates", from the country names built into the runtime.
export const COUNTRY_NAMES = new Map(Object.entries(COUNTRY_SHORT).filter(([lang]) => lang !== '*').flatMap(([lang, list]) => {
  const names = new Intl.DisplayNames([lang], { type: 'region' });
  return Object.entries(list).flatMap(([code, forms]) => forms.map(f => [`${lang}.${normalize(f, lang)}`, names.of(code)]));
}));
