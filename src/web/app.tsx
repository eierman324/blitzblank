import { useEffect } from 'preact/hooks';
import { Layout } from './components/Layout';
import { DialogProvider } from './lib/dialog';
import { matchPath, useLocation } from './lib/router';
import { SessionProvider } from './lib/session';
import { AdminPage } from './pages/Admin';
import { CleanPage } from './pages/Clean';
import { FaqPage } from './pages/Faq';
import { HomePage } from './pages/Home';
import { LeaderboardPage } from './pages/Leaderboard';
import { LoginPage } from './pages/Login';
import { NotFoundPage } from './pages/NotFound';
import { ImprintPage } from './pages/Imprint';
import { PrivacyPage } from './pages/Privacy';
import { ProfilePage } from './pages/Profile';
import { QrSheetPage } from './pages/QrSheet';
import { ReportPage } from './pages/Report';
import { ScanPage } from './pages/Scan';
import { RulesPage } from './pages/Rules';
import { ToiletPage } from './pages/Toilet';
import { TransparencyPage } from './pages/Transparency';

const TITLES: [string, string][] = [
  ['/melden', 'Problem melden'],
  ['/scannen', 'QR-Code scannen'],
  ['/putzen', 'Saubermachen'],
  ['/rangliste', 'Rangliste'],
  ['/profil', 'Profil'],
  ['/anmelden', 'Anmelden'],
  ['/admin', 'Admin'],
  ['/so-gehts', "So funktioniert's"],
  ['/datenschutz', 'Datenschutz'],
  ['/impressum', 'Impressum'],
  ['/fragen', 'Fragen & Antworten'],
  ['/transparenz', 'Transparenz'],
];

function Routes() {
  const { path } = useLocation();

  useEffect(() => {
    const t = TITLES.find(([p]) => path.startsWith(p))?.[1];
    document.title = t ? `${t} – Blitzblank` : 'Blitzblank';
  }, [path]);

  if (path === '/admin/qr') return <QrSheetPage />;

  let page;
  const toilet = matchPath('/t/:slug', path);
  if (path === '/') page = <HomePage />;
  else if (toilet) page = <ToiletPage slug={toilet.slug!} />;
  else if (path === '/melden') page = <ReportPage />;
  else if (path === '/scannen') page = <ScanPage />;
  else if (path === '/putzen') page = <CleanPage />;
  else if (path === '/rangliste') page = <LeaderboardPage />;
  else if (path === '/profil') page = <ProfilePage />;
  else if (path === '/anmelden') page = <LoginPage />;
  else if (path === '/admin') page = <AdminPage />;
  else if (path === '/so-gehts') page = <RulesPage />;
  else if (path === '/datenschutz') page = <PrivacyPage />;
  else if (path === '/impressum') page = <ImprintPage />;
  else if (path === '/fragen') page = <FaqPage />;
  else if (path === '/transparenz') page = <TransparencyPage />;
  else page = <NotFoundPage />;

  return <Layout>{page}</Layout>;
}

export function App() {
  return (
    <SessionProvider>
      <DialogProvider>
        <Routes />
      </DialogProvider>
    </SessionProvider>
  );
}
