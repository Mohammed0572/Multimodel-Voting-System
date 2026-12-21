import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { languages, type Language } from '../i18n/types';
import { translator } from '../i18n/translate';

const preference = 'prajatantra-language';

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(preference);
    return saved && Object.prototype.hasOwnProperty.call(languages, saved) ? saved as Language : 'en';
  } catch {
    return 'en';
  }
}

type LanguageContextProps = {
  lang: Language;
  setLang?: (lang: Language) => void;
  t: ReturnType<typeof translator>;
};

const LanguageContext = createContext<LanguageContextProps | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [homeLanguage, setHomeLanguage] = useState<Language>(initialLanguage);
  const isHome = pathname === '/';
  const lang = isHome ? homeLanguage : 'en';
  const t = useMemo(() => translator(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('layout.title') + ' | ' + t('Government of India');
  }, [lang, t]);

  useEffect(() => {
    try {
      localStorage.setItem(preference, homeLanguage);
    } catch {
      // Switching languages still works when storage is disabled.
    }
  }, [homeLanguage]);

  return (
    <LanguageContext.Provider value={{ lang, setLang: isHome ? setHomeLanguage : undefined, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextProps {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider');
  return context;
}
