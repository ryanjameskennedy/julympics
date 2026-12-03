export type NationCode = 'SWE' | 'NOR' | 'GER' | 'FRA' | 'ITA' | 'FIN' | 'AUT' | 'SUI' | 'USA' | 'CZE';

export interface Nation {
  code: NationCode;
  name: string;
  suit: number;
  accent: number;
}

export const NATIONS: Record<NationCode, Nation> = {
  SWE: { code: 'SWE', name: 'Sweden', suit: 0x1d5fb4, accent: 0xfecc02 },
  NOR: { code: 'NOR', name: 'Norway', suit: 0xc8102e, accent: 0x00205b },
  GER: { code: 'GER', name: 'Germany', suit: 0x2b2b2b, accent: 0xffce00 },
  FRA: { code: 'FRA', name: 'France', suit: 0x0055a4, accent: 0xef4135 },
  ITA: { code: 'ITA', name: 'Italy', suit: 0x0a6ebd, accent: 0x009246 },
  FIN: { code: 'FIN', name: 'Finland', suit: 0xeef2f7, accent: 0x002f6c },
  AUT: { code: 'AUT', name: 'Austria', suit: 0xed2939, accent: 0xffffff },
  SUI: { code: 'SUI', name: 'Switzerland', suit: 0xd52b1e, accent: 0xffffff },
  USA: { code: 'USA', name: 'USA', suit: 0x0a3161, accent: 0xb31942 },
  CZE: { code: 'CZE', name: 'Czechia', suit: 0x11457e, accent: 0xd7141a },
};
