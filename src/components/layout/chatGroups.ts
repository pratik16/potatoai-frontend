import type { ChatMeta } from '../../types/chat.types';

export interface ChatGroup {
  /** Stable key for React. */
  key:   string;
  label: string;
  chats: ChatMeta[];
}

const DAY_MS = 86_400_000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Phase 6 (contract phase6.md §3): the sidebar's chat list, grouped Starred (kept from
 * before), Today, Previous 7 days, Previous 30 days, then by month. A chat is placed by its
 * last message, or when it was created if it has none. Order inside a group is the API's.
 * Pure: `now` is passed in so the grouping is testable.
 */
export function groupChats(chats: ChatMeta[], now: Date = new Date()): ChatGroup[] {
  const today = startOfDay(now);
  const fixed: ChatGroup[] = [
    { key: 'starred', label: 'Starred',           chats: [] },
    { key: 'today',   label: 'Today',             chats: [] },
    { key: 'week',    label: 'Previous 7 days',   chats: [] },
    { key: 'month',   label: 'Previous 30 days',  chats: [] },
  ];
  const months = new Map<string, ChatGroup>();
  const undated: ChatGroup = { key: 'older', label: 'Older', chats: [] };

  for (const c of chats) {
    if (c.starred) { fixed[0].chats.push(c); continue; }
    const when = new Date(c.last_message_at ?? c.created_at);
    if (Number.isNaN(when.getTime())) { undated.chats.push(c); continue; }
    const day = startOfDay(when);
    if (day >= today) fixed[1].chats.push(c);
    else if (day >= today - 7 * DAY_MS) fixed[2].chats.push(c);
    else if (day >= today - 30 * DAY_MS) fixed[3].chats.push(c);
    else {
      const key = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}`;
      let group = months.get(key);
      if (!group) {
        const sameYear = when.getFullYear() === now.getFullYear();
        const label = when.toLocaleDateString('en-US', sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' });
        group = { key, label, chats: [] };
        months.set(key, group);
      }
      group.chats.push(c);
    }
  }

  const byMonth = [...months.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
  return [...fixed, ...byMonth, undated].filter((g) => g.chats.length > 0);
}
