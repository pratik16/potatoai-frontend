/**
 * What the account stores, in plain words (G04, contract phase3.md §6).
 *
 * OWNER REVIEW BEFORE DEPLOY: every line here must stay true of the code. Sources:
 * .cursor/schemas/postgres.schema.json and mongodb.schema.json, and the export's file
 * list in contract phase3.md §2 (the export holds exactly these groups).
 */
const ITEMS: { title: string; body: string }[] = [
  {
    title: 'Your account',
    body:  'Name, email address, a hashed password (never the password itself), profile picture, your settings and custom instructions, whether two-step sign-in is on, and which Google or GitHub account you signed in with.',
  },
  {
    title: 'Chats',
    body:  'Every message you send and every reply, with the model that answered, any reasoning the model showed, web sources, and your thumbs-up or thumbs-down ratings.',
  },
  {
    // Phase 4 §5: Mongo `memories`, at most 100 per user, each at most 300 characters.
    title: 'Memories',
    body:  'Short facts about you that the assistant saves from your chats (for example your job or a preference) so it can use them in later chats. Memory is on by default; you can view, edit or delete each one, or turn memory off, in Settings › Memory. Temporary chats are never used for memory.',
  },
  {
    title: 'Files and images',
    body:  'Files you attach to chats or projects, the text we extract from them so the AI can read them, and images generated for you.',
  },
  {
    title: 'Projects and prompts',
    body:  'Your projects, their instructions and files, and the prompts you save to your library.',
  },
  {
    title: 'Credits and usage',
    // Phase 4 §6/§8: credit packs are the only thing sold; users.pm_type / pm_last_four
    // (Cashier) are kept when Stripe reports a card.
    body:  'Your credit balance, every credit added or spent, and how many tokens each reply used. If you buy a credit pack, Stripe processes the payment and holds the card; we keep the pack, the amount paid, the credits added and when they expire, and at most the card type and its last four digits.',
  },
  {
    title: 'Sign-ins and shared links',
    body:  'The devices signed in to your account (device name, IP address, when last active) and the share links you create.',
  },
];

export function WhatWeStore() {
  return (
    <dl className="grid gap-3 sm:grid-cols-2" data-testid="what-we-store">
      {ITEMS.map((i) => (
        <div key={i.title} className="rounded-lg border border-surface-3 bg-surface-1 p-4">
          <dt className="mb-1 text-sm font-medium text-white">{i.title}</dt>
          <dd className="text-sm text-gray-400">{i.body}</dd>
        </div>
      ))}
    </dl>
  );
}
