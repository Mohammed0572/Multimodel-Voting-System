export const languages = {
  en: 'EN',
  hi: 'हिंदी',
  kn: 'ಕನ್ನಡ',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  ml: 'മലയാളം',
} as const;

export type Language = keyof typeof languages;
export type Messages = Record<string, readonly [
  hindi: string, kannada: string, tamil: string, telugu: string, malayalam: string
]>;
export type Values = Record<string, string | number>;
