import { languages, type Language } from "../i18n/types";
import { Link, useLocation } from "react-router-dom";
import { Chakra } from "./Chakra";
import { ArrowRight, Landmark, LogOut, Phone } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { lang, setLang, t } = useLanguage();
  const { session, logout } = useAuth();
  const location = useLocation();

  return (
    <>
      <div className="tricolor-bar h-0.75 w-full" />

      {/* Top utility bar */}
      <div className="portal-utility border-b border-hairline bg-paper-warm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-muted-foreground sm:px-6">
          <div className="flex items-center gap-2"><Landmark size={15} aria-hidden="true" />{t("Government of India")} · {t("Election Commission")}</div>
          <div className="flex flex-wrap items-center gap-2">
            {setLang && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("Languages")}>
                {(Object.keys(languages) as Language[]).map(code => (
                  <button
                    key={code}
                    type="button"
                    lang={code}
                    aria-pressed={lang === code}
                    onClick={() => setLang(code)}
                    className="rounded px-1.5 py-1 font-medium text-ink hover:text-saffron aria-pressed:bg-ink aria-pressed:text-paper"
                  >
                    {languages[code]}
                  </button>
                ))}
              </div>
            )}
            <span className="inline-flex items-center gap-1.5"><Phone size={13} aria-hidden="true" />{t("Helpline 1950")}</span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <header className="portal-nav sticky top-0 z-40 border-b border-hairline bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-3">
            <Chakra size={40} className="text-ashoka shrink-0" />
            <div className="leading-tight">
              <div className="font-display text-lg font-semibold">
                {t('layout.title')}
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                {t('layout.desc')}
              </div>
            </div>
          </Link>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink max-lg:order-last max-lg:w-full">
            <Link to="/results" className="hover:text-saffron font-medium inline-flex items-center gap-1.5 text-ashoka">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {t("Live Results")}
            </Link>
            {session && session.role === 'user' && (
              <Link to="/voting" className="hover:text-saffron">{t('layout.cast_vote')}</Link>
            )}
            {session && session.role === 'admin' && (
              <Link to="/admin" className="hover:text-saffron">{t('layout.admin')}</Link>
            )}
            <a href="/#how" className="hover:text-saffron">
              {t("How it works")}
            </a>
            <a href="/#chain" className="hover:text-saffron">
              {t("Verify vote")}
            </a>
            <a href="/#security" className="hover:text-saffron">
              {t("Security")}
            </a>
            <a href="/#faq" className="hover:text-saffron">
              {t("About")}
            </a>
          </nav>
          {session ? (
            <button
              onClick={() => logout()}
              className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-saffron cursor-pointer"
            >
              {t('layout.logout')} <LogOut className="size-4" aria-hidden="true" />
            </button>
          ) : !['/login', '/admin-login'].includes(location.pathname) ? (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-md bg-ink px-4 py-2 text-sm font-medium text-paper hover:bg-saffron"
            >
              {t('layout.voter_portal')} <ArrowRight className="size-4" />
            </Link>
          ) : null}
        </div>
      </header>
    </>
  );
}
