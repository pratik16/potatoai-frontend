import { useState } from 'react';
import { clsx } from 'clsx';
import { Check, FolderMinus, Plus } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { useMoveChatMutation } from '../chatApi';
import { projectsApi, useGetProjectsQuery } from '../../projects/projectsApi';
import { ProjectFormModal } from '../../projects/components/ProjectFormModal';
import { apiErrorMessage, asApiError, isNetworkError } from '../../../utils/apiError';
import type { Project } from '../../../types/project.types';

interface MoveToProjectDialogProps {
  open:             boolean;
  onClose:          () => void;
  chatId:           string;
  currentProjectId: string | null | undefined;
}

const pid = (p: Project) => p.id ?? p._id;

/**
 * Chat menu > Move to project (F010, contract phase3.md §4): the user's projects with the
 * current one ticked, "Remove from project", and "New project" (created, then moved into).
 * A 404 PROJECT_NOT_FOUND means the project went away meanwhile: the list reloads.
 */
export function MoveToProjectDialog({ open, onClose, chatId, currentProjectId }: MoveToProjectDialogProps) {
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const [creating, setCreating] = useState(false);
  const { data: projects = [], isLoading, isError, error, isFetching, refetch } =
    useGetProjectsQuery(undefined, { skip: !open && !creating });
  const [moveChat, { isLoading: moving, originalArgs }] = useMoveChatMutation();

  const move = async (projectId: string | null, name?: string) => {
    if (projectId === (currentProjectId ?? null)) { onClose(); return; }
    try {
      await moveChat({ id: chatId, project_id: projectId }).unwrap();
      dispatch(projectsApi.util.invalidateTags(['Project']));
      dispatch(showToast({ message: projectId ? `Moved to ${name ?? 'project'}` : 'Removed from project', type: 'success' }));
      onClose();
    } catch (err) {
      const code = asApiError(err).data?.code;
      if (code === 'PROJECT_NOT_FOUND') {
        dispatch(showToast({ message: 'That project no longer exists.', type: 'error' }));
        refetch();
        return;
      }
      if (code === 'TEMPORARY_CHAT') {
        dispatch(showToast({ message: "A temporary chat can't be moved into a project.", type: 'error' }));
        onClose();
        return;
      }
      dispatch(showToast({
        message: isNetworkError(err) ? "You're offline. Reconnect and try again." : apiErrorMessage(err, "Couldn't move the chat."),
        type: 'error',
      }));
    }
  };

  const pendingId = moving ? (originalArgs?.project_id ?? 'none') : null;

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex items-center gap-2 py-2 text-sm text-gray-400"><Spinner className="h-4 w-4" /> Loading projects…</div>;
  } else if (isError && projects.length === 0) {
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        {isNetworkError(error) || !isOnline ? "You're offline, so your projects can't load." : "Couldn't load your projects."}
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching} className="min-h-11 sm:min-h-0">Try again</Button>
      </div>
    );
  } else {
    body = (
      <>
        {projects.length === 0 ? (
          <p className="mb-3 text-sm text-gray-400" data-testid="move-empty">You have no projects yet. Make one to group related chats.</p>
        ) : (
          <ul className="-mx-1 mb-3 max-h-72 overflow-y-auto" aria-label="Your projects" data-testid="move-project-list">
            {projects.map((p) => {
              const current = pid(p) === currentProjectId;
              return (
                <li key={pid(p)}>
                  <button
                    type="button"
                    onClick={() => move(pid(p), p.name)}
                    disabled={moving || !isOnline}
                    aria-current={current ? 'true' : undefined}
                    aria-busy={pendingId === pid(p) || undefined}
                    className={clsx(
                      'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:opacity-60 sm:min-h-10',
                      current ? 'bg-surface-2 text-white' : 'text-gray-300 hover:bg-surface-2 hover:text-white',
                    )}
                  >
                    <span aria-hidden="true" className="w-5 shrink-0 text-center">{p.emoji ?? '📁'}</span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {pendingId === pid(p)
                      ? <Spinner className="h-4 w-4 shrink-0" />
                      : current && (
                        <>
                          <Check className="h-4 w-4 shrink-0 text-potato-600" aria-hidden="true" />
                          <span className="sr-only">(current project)</span>
                        </>
                      )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-col gap-2 border-t border-surface-3 pt-3 sm:flex-row">
          <Button type="button" variant="secondary" onClick={() => setCreating(true)} disabled={moving || !isOnline} className="min-h-11 sm:min-h-0">
            <Plus className="h-4 w-4" aria-hidden="true" /> New project
          </Button>
          {currentProjectId && (
            <Button type="button" variant="ghost" onClick={() => move(null)} loading={pendingId === 'none'} disabled={moving || !isOnline} className="min-h-11 sm:min-h-0">
              <FolderMinus className="h-4 w-4" aria-hidden="true" /> Remove from project
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <Modal open={open && !creating} onClose={onClose} title="Move to project" className="max-w-md">
        {body}
        {!isOnline && !isLoading && <p className="mt-3 text-xs text-yellow-500">You&apos;re offline. Reconnect to move this chat.</p>}
      </Modal>
      <ProjectFormModal
        open={open && creating}
        navigateOnCreate={false}
        onClose={() => { setCreating(false); onClose(); }}
        onSaved={(p) => { void move(pid(p), p.name); }}
      />
    </>
  );
}
