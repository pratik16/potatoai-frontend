import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { EyeOff, Loader2, ScrollText } from 'lucide-react';
import { useAppDispatch } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { useContinueSummaryMutation, useGetChatQuery } from '../chatApi';
import { prependChat } from '../chatSlice';
import { asApiError, isNetworkError, retryAfterSeconds } from '../../../utils/apiError';
import type { Message } from '../../../types/chat.types';

function summaryError(err: unknown): string {
  if (isNetworkError(err)) return "You're offline. Reconnect and try again.";
  const { status, data } = asApiError(err);
  switch (data?.code) {
    case 'TEMPORARY_CHAT':
      return "A temporary chat can't be continued in a new chat.";
    case 'NOT_FOUND':
      return 'This chat no longer exists.';
    case 'CHAT_EMPTY':
      return 'This chat has nothing to summarise yet.';
    case 'SUMMARY_UNAVAILABLE':
      return "The summary couldn't be written right now. Try again in a moment.";
  }
  if (status === 429) {
    const secs = retryAfterSeconds(data);
    const mins = secs ? Math.max(1, Math.ceil(secs / 60)) : null;
    return mins
      ? `You've made several summaries recently. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`
      : "You've made several summaries recently. Try again later.";
  }
  return data?.message ?? "Couldn't write the summary. Please try again.";
}

/**
 * G03 (contract phase4.md §4): under the latest reply, when the model wrote it without
 * the oldest turns of a long chat. Offers a new chat that starts from a summary (house
 * cost: the summary is not charged to the user).
 *
 * Rolling summary: when the oldest messages reached the model only as a summary, says so
 * calmly. Messages dropped entirely after the summary keep the "can no longer see" wording.
 */
export function ContextNotice({ message }: { message: Message }) {
  const { chatId } = useParams<{ chatId: string }>();
  const dispatch   = useAppDispatch();
  const navigate   = useNavigate();
  const [continueSummary] = useContinueSummaryMutation();
  const [pending, setPending] = useState(false);
  const { temporary } = useGetChatQuery({ id: chatId ?? '' }, {
    skip: !chatId,
    selectFromResult: ({ data }) => ({ temporary: !!data?.temporary }),
  });

  // The notice counts messages; a turn is a question and its reply, so two each.
  const dropped = message.context_dropped_messages || (message.context_dropped_turns ?? 0) * 2;
  // Rolling summary: the oldest messages, seen as a summary. Dropped ones come after them.
  const summarized = message.context_summarized_messages ?? 0;
  if (message.role !== 'assistant' || (dropped <= 0 && summarized <= 0) || !chatId) return null;

  const plural = (n: number) => (n === 1 ? '' : 's');
  let notice: string;
  if (summarized > 0 && dropped > 0) {
    notice = `The first ${summarized} ${summarized === 1 ? 'message is' : 'messages are'} summarised for the model, and it can no longer see the ${dropped} message${plural(dropped)} after ${summarized === 1 ? 'it' : 'them'}.`;
  } else if (summarized > 0) {
    notice = `The first ${summarized} ${summarized === 1 ? 'message' : 'messages'} of this chat ${summarized === 1 ? 'is' : 'are'} summarised for the model.`;
  } else {
    notice = `The model can no longer see the first ${dropped} message${plural(dropped)} of this chat.`;
  }
  const Icon = dropped > 0 ? EyeOff : ScrollText;

  const run = async () => {
    setPending(true);
    try {
      const { chat } = await continueSummary(chatId).unwrap();
      const id = chat.id ?? chat._id;
      dispatch(prependChat({ ...chat, id, _id: id }));
      navigate(`/chat/${id}`);
    } catch (err) {
      dispatch(showToast({ message: summaryError(err), type: 'error' }));
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      data-testid="context-notice"
      className="-mt-3 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-10 text-xs text-gray-500"
    >
      <span className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {notice}
      </span>
      {/* Only offered when something was lost outright: a summary already carries the gist. */}
      {!temporary && dropped > 0 && (
        <button
          type="button"
          onClick={() => { void run(); }}
          disabled={pending}
          aria-busy={pending}
          className="inline-flex items-center gap-1.5 rounded font-medium text-potato-500 hover:text-potato-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:cursor-wait disabled:opacity-70 [@media(pointer:coarse)]:min-h-[44px]"
        >
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {pending ? 'Writing a summary…' : 'Summarise and continue in a new chat'}
        </button>
      )}
    </div>
  );
}
