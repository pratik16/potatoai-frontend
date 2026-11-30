/** The new-chat greeting (contract phase6.md §2). A temporary chat says so instead. */
export function EmptyState({ temporary = false }: { temporary?: boolean }) {
  return (
    <h1 className="text-center text-[26px] font-semibold leading-tight tracking-[-0.01em] text-fg sm:text-[30px]">
      {temporary ? 'Temporary chat' : 'What are we working on today?'}
    </h1>
  );
}
