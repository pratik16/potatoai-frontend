/** U09 (contract phase5.md §4): one starter card. */
export interface StarterCard {
  id:      string;
  title:   string;
  /** The grey second line on the card. */
  hint:    string;
  /** What fills the composer. Defaults end in ": " so the user carries straight on typing. */
  body:    string;
  pinned?: boolean;
  icon?:   'concept' | 'email' | 'summary' | 'week';
}

/** The four built-in starters, used when the user has fewer than 4 pinned prompts. */
export const STARTER_DEFAULTS: StarterCard[] = [
  { id: 'default-concept', icon: 'concept', title: 'Explain a concept simply',
    hint: 'As if I am new to it, with one everyday example',
    body: 'Explain this simply, as if I am new to it, with one everyday example: ' },
  { id: 'default-email',   icon: 'email',   title: 'Draft an email',
    hint: 'Short and friendly: who it is to and what to say',
    body: 'Draft a short, friendly email. Who it is to and what it needs to say: ' },
  { id: 'default-summary', icon: 'summary', title: 'Summarise a document',
    hint: '5 bullet points, then actions and deadlines',
    body: 'Summarise the attached document in 5 bullet points, then list any actions or deadlines. ' },
  { id: 'default-week',    icon: 'week',    title: 'Plan my week',
    hint: 'From my tasks, deadlines and fixed commitments',
    body: 'Help me plan my week. My tasks, deadlines and fixed commitments are: ' },
];
