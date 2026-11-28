import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Download, Trash2, FileText } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { useAppSelector } from '../app/hooks';
import { BrandLogo } from '../components/BrandLogo';
import { WhatWeStore } from '../features/privacy/components/WhatWeStore';
import { ProcessorsList } from '../features/privacy/components/ProcessorsList';

/**
 * Public "Your data" page (G04, contract phase3.md §6): what we store, who processes it
 * (live from `GET /api/privacy/processors`), and how to export or delete it.
 *
 * OWNER REVIEW BEFORE DEPLOY: the copy here and in WhatWeStore / ProcessorsList.
 */
export default function YourDataPage() {
  useTheme();
  const signedIn = useAppSelector((s) => s.auth.isAuthenticated);
  const settingsData = '/settings?section=data';

  return (
    <div className="flex min-h-screen flex-col bg-surface-0">
      <Helmet>
        <title>Your data — PotatoAIHub | PotatoChat</title>
        <meta
          name="description"
          content="What PotatoChat stores about you, which services process it, which AI providers see your messages, and how to download or delete your data."
        />
      </Helmet>
      <header className="sticky top-0 z-10 border-b border-surface-3 bg-surface-1 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <Link to={signedIn ? '/chat/new' : '/'} className="flex items-center gap-2" aria-label="PotatoAIHub home">
            <BrandLogo size="sm" />
          </Link>
          <Link to={signedIn ? '/chat/new' : '/login'} className="text-sm text-potato-500 hover:text-potato-400">
            {signedIn ? 'Back to chats' : 'Sign in'}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="mb-2 text-2xl font-bold text-white sm:text-3xl">Your data</h1>
        <p className="mb-8 text-sm text-gray-400">
          A plain summary of what PotatoChat keeps about you and who helps us run it. The full legal text is in the{' '}
          <Link to="/privacy" className="text-potato-500 hover:text-potato-400">Privacy Policy</Link>.
        </p>

        <section aria-labelledby="store-heading" className="mb-10">
          <h2 id="store-heading" className="mb-3 text-lg font-semibold text-white">What we store</h2>
          <WhatWeStore />
          <p className="mt-3 text-sm text-gray-400">
            We also keep server logs (IP address, time, which page or API was called) to keep the service secure and
            working.
          </p>
        </section>

        <section aria-labelledby="who-heading" className="mb-10">
          <h2 id="who-heading" className="mb-3 text-lg font-semibold text-white">Who processes it</h2>
          <ProcessorsList />
        </section>

        <section aria-labelledby="control-heading" className="mb-10">
          <h2 id="control-heading" className="mb-3 text-lg font-semibold text-white">Take it with you, or delete it</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-medium text-white">
                <Download className="h-4 w-4" aria-hidden="true" /> Download your data
              </p>
              <p className="mb-3 text-sm text-gray-400">
                A ZIP with your profile, chats, projects, files, images, prompts, credits and usage. We email you when it&apos;s
                ready, and the file is deleted from our servers after 7 days.
              </p>
              <Link
                to={signedIn ? settingsData : `/login`}
                className="text-sm text-potato-500 hover:text-potato-400"
              >
                {signedIn ? 'Go to Settings › Your data' : 'Sign in to request it'}
              </Link>
            </div>
            <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
              <p className="mb-1 flex items-center gap-2 text-sm font-medium text-white">
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete your account
              </p>
              <p className="mb-3 text-sm text-gray-400">
                Signs you out everywhere at once, cancels any paid plan, then deletes your chats, files, images and the
                rest of your account in the background.
              </p>
              <div className="flex flex-col gap-1 text-sm">
                <Link to={signedIn ? settingsData : '/login'} className="text-potato-500 hover:text-potato-400">
                  {signedIn ? 'Go to Settings › Your data' : 'Sign in to delete it'}
                </Link>
                <Link to="/delete-account" className="text-gray-400 hover:text-gray-300">Can&apos;t sign in? Send a deletion request</Link>
              </div>
            </div>
          </div>
          <p className="mt-3 text-sm text-gray-400">
            Encrypted nightly backups of our databases can still hold deleted data until those backups are replaced.
          </p>
        </section>

        <p className="flex items-center gap-2 text-sm text-gray-500">
          <FileText className="h-4 w-4" aria-hidden="true" />
          Questions? <a href="mailto:support@potatoaihub.com" className="text-potato-500 hover:text-potato-400">support@potatoaihub.com</a>
        </p>
      </main>
    </div>
  );
}
