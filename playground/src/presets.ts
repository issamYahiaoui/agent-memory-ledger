import type { ComparatorKind } from './ledger/playground-ledger.js';

export interface Preset {
  readonly id: string;
  readonly label: string;
  readonly subject: string;
  /** One user turn per line. */
  readonly conversation: string;
  readonly query: string;
  readonly comparator: ComparatorKind;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'duplicate',
    label: 'A repeated fact',
    subject: 'ada',
    conversation: [
      'I like green tea in the morning.',
      'I like green tea in the morning.',
      'I am allergic to peanuts.',
      'I work as a nurse in Lyon.',
      'What should I cook tonight?',
    ].join('\n'),
    query: 'what does ada drink in the morning?',
    comparator: 'lexical',
  },
  {
    id: 'contradiction',
    label: 'A fact that changes',
    subject: 'ada',
    conversation: [
      'I live in Paris.',
      'I like hiking on weekends.',
      'I do not live in Paris.',
    ].join('\n'),
    query: 'where does ada live?',
    comparator: 'embedding',
  },
  {
    id: 'refine',
    label: 'Refine and complement',
    subject: 'ada',
    conversation: [
      'I drink coffee every morning.',
      'I drink coffee every morning with oat milk.',
      'I have a dog called Rex.',
      'My dog Rex is three years old.',
      'I always take my coffee black.',
    ].join('\n'),
    query: 'how does ada take coffee?',
    comparator: 'lexical',
  },
];

export const DEFAULT_PRESET = PRESETS[0] as Preset;
