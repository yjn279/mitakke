import { getLocales } from 'expo-localization';

import type { Lang } from '../lib/date';
import { en } from './en';
import { ja } from './ja';
import { pickLang } from './lang';

export const lang: Lang = pickLang(getLocales());
export const strings = lang === 'ja' ? ja : en;
