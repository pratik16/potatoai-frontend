import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { useGetProjectsQuery } from '../projectsApi';
import { ProjectFormModal } from './ProjectFormModal';
import { Badge } from '../../../components/ui/Badge';

const SIDEBAR_LIMIT = 5;

export function ProjectSidebarSection() {
  const location = useLocation();
  const { data: projects = [] } = useGetProjectsQuery({ sort: 'last_activity' });
  const [modalOpen, setModalOpen] = useState(false);

  const visible = projects.slice(0, SIDEBAR_LIMIT);
  const hasMore = projects.length > SIDEBAR_LIMIT;

  return (
    <>
      <div className="flex flex-col gap-0.5 pl-6">
            {visible.length === 0 ? (
              <p className="px-3 py-1.5 text-xs text-fg-secondary">No projects yet</p>
            ) : (
              visible.map((p) => {
                const id   = p.id ?? p._id;
                const path = `/projects/${id}`;
                const active = location.pathname === path || location.pathname.startsWith(`${path}/`);
                return (
                  <Link
                    key={id}
                    to={path}
                    aria-current={location.pathname === path ? 'page' : undefined}
                    className={clsx(
                      'flex min-h-11 items-center justify-between rounded-[10px] px-3 text-sm text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11',
                      active ? 'bg-selected' : 'hover:bg-surface-2',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0">{p.emoji ?? '📁'}</span>
                      <span className="truncate">{p.name}</span>
                    </span>
                    {(p.chat_count ?? 0) > 0 && (
                      <Badge className="ml-1 shrink-0 bg-transparent text-fg-secondary">{p.chat_count}</Badge>
                    )}
                  </Link>
                );
              })
            )}

            {hasMore && (
              <Link
                to="/projects"
                className="flex min-h-11 items-center rounded-[10px] px-3 text-xs text-fg-secondary hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11"
              >
                See all ({projects.length})
              </Link>
            )}

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="flex min-h-11 w-full items-center gap-1.5 rounded-[10px] px-3 text-xs text-fg-secondary hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              New project
            </button>
      </div>

      <ProjectFormModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
