import { useLanguage } from '../context/LanguageContext';
import { Outlet, Link } from 'react-router-dom';

const Layout = () => {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-(--cream) flex flex-col">
      <main id="main" className="grow flex flex-col items-center p-4 sm:p-6 lg:p-8 w-full">
        <div className="w-full max-w-5xl grow flex flex-col">
          <Outlet />
        </div>
      </main>

      <div className="gov-footer mt-auto">
        <span>© {new Date().getFullYear()} {t('layout.title')}</span>
        <span>
          <Link to="/terms">{t('Terms')}</Link> ·
          <Link to="/privacy">{t('Privacy')}</Link> ·
          <Link to="/accessibility">{t('Accessibility')}</Link> ·
          <Link to="/contact">{t('Contact')}</Link>
        </span>
      </div>
    </div>
  );
};

export default Layout;
