import { useLanguage } from '../context/LanguageContext';
import { Outlet, Link } from 'react-router-dom';
import { Chakra } from './Chakra';

const Layout = () => {
  const { t } = useLanguage();

  return (
    <div className="portal-layout flex flex-col">
      <main id="main" className="grow flex flex-col items-center p-4 sm:p-6 lg:p-8 w-full">
        <div className="w-full max-w-6xl grow flex flex-col">
          <Outlet />
        </div>
      </main>

      <footer className="gov-footer mt-auto">
        <div className="tricolor-bar h-0.75" />
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-6 py-5 text-sm">
        <span className="flex items-center gap-3"><Chakra size={26} className="text-saffron" />© {new Date().getFullYear()} {t('layout.title')}</span>
        <span className="flex gap-5">
          <Link to="/terms">{t('Terms')}</Link>
          <Link to="/privacy">{t('Privacy')}</Link>
          <Link to="/accessibility">{t('Accessibility')}</Link>
          <Link to="/contact">{t('Contact')}</Link>
        </span>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
