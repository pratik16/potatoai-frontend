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
    title: 'Files and images',
    body:  'Files you attach to chats or projects, the text we extract from them so the AI can read them, and images generated for you.',
  },
  {
    title: 'Projects and prompts',
    body:  'Your projects, their instructions and files, and the prompts you save to your library.',
  },
  {
    title: 'Credits and usage',
    // users.pm_type / users.pm_last_four (Cashier) are kept when a card is on file.
    body:  'Your credit balance, every credit added or spent, and how many tokens each reply used. If you pay, Stripe handles the card; we keep only your plan, the card type and its last four digits.',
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
