import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { User, Shield, CreditCard, Bot, Palette, Bell, Users, FileText, MessageSquareText, Database, Brain } from 'lucide-react';
import { clsx } from 'clsx';
import { ProfileSection }        from '../features/settings/components/ProfileSection';
import { SecuritySection }       from '../features/settings/components/SecuritySection';
import { AIPreferencesSection }  from '../features/settings/components/AIPreferencesSection';
import { CustomInstructionsSection } from '../features/settings/components/CustomInstructionsSection';
import { AppearanceSection }     from '../features/settings/components/AppearanceSection';
import { NotificationsSection }  from '../features/settings/components/NotificationsSection';
import { YourDataSection }       from '../features/settings/components/YourDataSection';
import { MemorySection }         from '../features/memory/MemorySection';
import { isLocalDev } from '../utils/env';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const NAV = [
  { id: 'profile',      label: 'Profile',         icon: User,       group: 'ACCOUNT'      },
  { id: 'security',     label: 'Security',         icon: Shield,     group: 'ACCOUNT'      },
  { id: 'data',         label: 'Your data',        icon: Database,   group: 'ACCOUNT'      },
  { id: 'ai',           label: 'AI Models',        icon: Bot,        group: 'PREFERENCES'  },
  { id: 'instructions', label: 'Custom instructions', icon: MessageSquareText, group: 'PREFERENCES' },
  { id: 'memory',       label: 'Memory',           icon: Brain,      group: 'PREFERENCES'  },
  { id: 'appearance',   label: 'Appearance',       icon: Palette,    group: 'PREFERENCES'  },
  { id: 'notifications',label: 'Notifications',    icon: Bell,       group: 'PREFERENCES'  },
] as const;

// Credit packs are the only thing sold (phase4.md §8): "Buy credits" is a link to the
// Usage page, not a settings section.
const VISIBLE_NAV = NAV;

type NavId = typeof NAV[number]['id'];

const isNavId = (v: string | null): v is NavId => VISIBLE_NAV.some((n) => n.id === v);

export default function SettingsPage() {
  // `?section=data` deep-links a section: the export-ready email points at it (phase3.md §2).
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('section');
  const [active, setActiveState] = useState<NavId>(isNavId(requested) ? requested : 'profile');
  const setActive = (id: NavId) => {
    setActiveState(id);
    setSearchParams(id === 'profile' ? {} : { section: id }, { replace: true });
  };
  useDocumentTitle('Settings — PotatoAIHub');

  // The old Billing section's deep link now lands on Buy credits.
  if (requested === 'billing') return <Navigate to="/usage#buy-credits" replace />;

  const groups = [...new Set(VISIBLE_NAV.map((n) => n.group))];

  return (
    <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
      {/* Settings nav: a sideways-scrolling strip on a phone, a column from md up. */}
      <aside className="flex shrink-0 gap-4 overflow-x-auto border-b border-surface-3 p-3 md:block md:w-52 md:overflow-x-visible md:border-b-0 md:border-r md:p-4">
        {groups.map((group) => (
          <nav key={group} aria-label={group.toLowerCase()} className="flex shrink-0 items-center gap-1 md:mb-4 md:block">
            <p className="mb-1 hidden px-2 text-xs font-semibold uppercase tracking-widest text-gray-600 md:block">{group}</p>
            {VISIBLE_NAV.filter((n) => n.group === group).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setActive(n.id)}
                aria-current={active === n.id ? 'page' : undefined}
                className={clsx(
                  'flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 md:w-full',
                  active === n.id ? 'bg-surface-3 text-white' : 'text-gray-400 hover:bg-surface-2 hover:text-white',
                )}
              >
                <n.icon className="h-4 w-4" aria-hidden="true" />
                {n.label}
              </button>
            ))}
            {group === 'ACCOUNT' && (
              <Link
                to="/usage#buy-credits"
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 py-2 text-sm text-gray-400 transition-colors hover:bg-surface-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 md:w-full"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" /> Buy credits
              </Link>
            )}
          </nav>
        ))}
        {isLocalDev && (
          <div className="hidden md:mt-2 md:block md:border-t md:border-surface-3 md:pt-2">
            <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-widest text-gray-600">DEVELOPER</p>
            <Link
              to="/team/agents"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-400 transition-colors hover:bg-surface-2 hover:text-white"
            >
              <Users className="h-4 w-4" />
              Cursor AI team
            </Link>
          </div>
        )}
        <div className="flex shrink-0 items-center gap-1 md:mt-2 md:block md:border-t md:border-surface-3 md:pt-2">
          <p className="mb-1 hidden px-2 text-xs font-semibold uppercase tracking-widest text-gray-600 md:block">DATA</p>
          <Link
            to="/privacy"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 py-2 text-sm text-gray-400 transition-colors hover:bg-surface-2 hover:text-white md:w-full"
          >
            <FileText className="h-4 w-4" aria-hidden="true" /> Privacy Policy
          </Link>
          <Link
            to="/data"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 py-2 text-sm text-gray-400 transition-colors hover:bg-surface-2 hover:text-white md:w-full"
          >
            <Database className="h-4 w-4" aria-hidden="true" /> How we use data
          </Link>
        </div>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1 overflow-auto p-4 md:p-6">
        {active === 'profile'       && <ProfileSection />}
        {active === 'security'      && <SecuritySection />}
        {active === 'data'          && <YourDataSection />}
        {active === 'ai'            && <AIPreferencesSection />}
        {active === 'instructions'  && <CustomInstructionsSection />}
        {active === 'memory'        && <MemorySection />}
        {active === 'appearance'    && <AppearanceSection />}
        {active === 'notifications' && <NotificationsSection />}
      </div>
    </div>
  );
}
