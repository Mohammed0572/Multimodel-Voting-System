import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Navbar from '../components/Navbar';
import Home from '../pages/Home';
import VoterLogin from '../pages/VoterLogin';
import { languages, type Language } from '../i18n/types';
import { messages, translator } from '../i18n/translate';
import { aliases } from '../i18n/labels';
import { LanguageProvider } from './LanguageContext';

vi.mock('./AuthContext', () => ({ useAuth: () => ({ session: null }) }));

function renderPage(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <LanguageProvider>
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<VoterLogin />} />
          <Route path="*" element={null} />
        </Routes>
      </LanguageProvider>
    </MemoryRouter>
  );
}

function choose(lang: Language) {
  const button = screen.getByRole('button', { name: languages[lang] });
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(document.documentElement.lang).toBe(lang);
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem('prajatantra-language');
  document.documentElement.lang = 'en';
});

describe('language switching', () => {
  it('updates navigation, the headline, actions, FAQ, and footer in all six languages', () => {
    renderPage();
    for (const lang of ['kn', 'ta', 'ml', 'hi', 'te', 'en'] as const) {
      choose(lang);
      const t = translator(lang);
      expect(document.title).toContain(t('layout.title'));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(t('Your vote.'));
      expect(screen.getByRole('link', { name: t('Register ID Card') })).toHaveAttribute('href', '/register');
      expect(screen.getAllByRole('link', { name: t('Live Results') })).toHaveLength(2);
      expect(screen.getByText(t('Is my vote anonymous?'))).toBeInTheDocument();
      expect(screen.getByText(t('Contact the project team'))).toBeInTheDocument();
      if (lang !== 'en') {
        expect(screen.queryByText('Register ID Card')).not.toBeInTheDocument();
        expect(screen.queryByText(/Your vote\./)).not.toBeInTheDocument();
      }
    }
  });

  it('uses English for login and restores the selected language on return home', () => {
    renderPage();
    choose('te');
    fireEvent.click(screen.getByRole('link', { name: 'సురక్షిత లాగిన్' }));
    expect(screen.getByLabelText('Voter Identification Number')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: languages.te })).not.toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toContain('Prajatantra e-Voting Platform');
    fireEvent.click(screen.getByRole('link', { name: /Prajatantra e-Voting Platform/ }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('మీ ఓటు.');
    expect(document.documentElement.lang).toBe('te');
  });

  it('keeps a saved preference on homepage section links and reloads', () => {
    const page = renderPage();
    choose('kn');
    page.unmount();
    renderPage('/#faq');
    expect(screen.getByRole('button', { name: languages.kn })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ನಿಮ್ಮ ಮತ.');
  });

  it.each([
    '/register', '/login', '/results', '/analytics', '/voting', '/admin-login',
    '/admin', '/terms', '/privacy', '/accessibility', '/contact',
  ])('hides language controls on direct visits to %s without resetting the homepage', path => {
    localStorage.setItem('prajatantra-language', 'ml');
    renderPage(path);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Live Results' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('prajatantra-language')).toBe('ml');
  });

  it('handles invalid or unavailable browser storage', () => {
    localStorage.setItem('prajatantra-language', 'constructor');
    renderPage().unmount();
    expect(document.documentElement.lang).toBe('en');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    renderPage();
    choose('ta');
    expect(screen.getByText('பாதுகாப்பான உள்நுழைவு')).toBeInTheDocument();
  });

  it('keeps all translations and interpolation variables in sync', () => {
    const slots = (text: string) => text.match(/\{\w+\}/g)?.sort() ?? [];
    for (const english of Object.values(aliases)) expect(messages[english]).toBeDefined();
    for (const [english, translations] of Object.entries(messages)) {
      expect(translations, english).toHaveLength(Object.keys(languages).length - 1);
      for (const text of translations) {
        expect(text.trim(), english).not.toBe('');
        expect(slots(text), english).toEqual(slots(english));
      }
    }
    expect(translator('hi')('{count} votes', { count: 15 })).toContain('15');
    expect(translator('ml')('Unknown provider message')).toBe('Unknown provider message');
  });
});
