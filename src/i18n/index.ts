import { getLocales } from 'expo-localization';

import type { Lang } from '../lib/date';
import { en } from './en';
import { ja } from './ja';

export const lang: Lang = getLocales()[0]?.languageCode === 'ja' ? 'ja' : 'en';
export const strings = lang === 'ja' ? ja : en;
