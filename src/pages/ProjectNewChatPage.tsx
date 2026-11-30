import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAppDispatch } from '../app/hooks';
import { setActiveChat, clearMessages, setModel } from '../features/chat/chatSlice';
import { useGetProjectQuery } from '../features/projects/projectsApi';
import { ComposerFooter, MessageInput } from '../features/chat/components/MessageInput';
import { ChatTopBar } from '../features/chat/components/ChatTopBar';
import { topBarPill } from '../features/chat/components/topBarStyles';
import { StarterPrompts } from '../features/chat/components/StarterPrompts';
import { Spinner } from '../components/ui/Spinner';
import { MODEL_NAMES } from '../utils/modelConfig';

export default function ProjectNewChatPage() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { data: project, isLoading } = useGetProjectQuery(id!, { skip: !id });

  useEffect(() => {
    dispatch(setActiveChat(null));
    dispatch(clearMessages());
  }, [dispatch, id]);

  useEffect(() => {
    if (project?.default_model) {
      dispatch(setModel(project.default_model));
    }
  }, [dispatch, project?.default_model]);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-fg-secondary">
        <p>Project not found.</p>
        <Link to="/projects" className="text-sm text-potato-500 hover:text-potato-400">Back to projects</Link>
      </div>
    );
  }

  const projectId = project.id ?? project._id;
  const modelLabel = project.default_model
    ? MODEL_NAMES[project.default_model] ?? project.default_model
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatTopBar
        actions={(
          <Link to={`/projects/${projectId}`} className={topBarPill} title={`Back to ${project.name}`}>
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span aria-hidden="true">{project.emoji ?? '📁'}</span>
            <span className="max-w-[9rem] truncate sm:max-w-[16rem]">{project.name}</span>
          </Link>
        )}
      />
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 sm:px-6">
        <div className="my-auto flex w-full max-w-3xl flex-col items-center gap-6 py-6 sm:gap-7" data-testid="new-chat-hero">
          <div className="flex flex-col items-center gap-2 text-center">
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-fg sm:text-[30px]">
              New chat in {project.name}
            </h1>
            {project.system_prompt && (
              <p className="max-w-md text-sm text-fg-secondary line-clamp-2">
                Instructions: {project.system_prompt}
              </p>
            )}
            {modelLabel && (
              <p className="text-xs text-fg-secondary">Default model: {modelLabel}</p>
            )}
          </div>
          <MessageInput projectId={projectId} variant="hero" />
          <StarterPrompts />
        </div>
      </div>
      <ComposerFooter />
    </div>
  );
}
