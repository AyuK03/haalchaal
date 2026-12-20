// Stand-in for one day's call summary, so the family screens can be built and
// tested before real summaries arrive from the backend.

export type Signal = { label: string; value: string };

/** Something from the parent's call that the family can bring up tonight. */
export type CoachHook = { id: string; title: string; detail: string };

export type DaySummary = {
  addressAs: string;
  city: string;
  call: { answeredAt: string; minutes: number; status?: 'answered' | 'missed' | 'declined'; day?: string };
  story: string;
  signals: Signal[];
  worthKnowing: string[];
  hooks: CoachHook[];
};

export const demoDay: DaySummary = {
  addressAs: 'Amma',
  city: 'Lucknow',
  call: { answeredAt: '10:31', minutes: 6 },
  story:
    'Amma walked to the temple this morning and met Mrs Verma on the way. She slept well, made khichdi for lunch, and laughed about the cricket. She sounded cheerful.',
  signals: [
    { label: 'Mood', value: 'Cheerful' },
    { label: 'Went out', value: 'Temple walk' },
    { label: 'Met', value: 'Mrs Verma' },
    { label: 'Sugar tablet', value: 'Taken 8:00' },
  ],
  worthKnowing: ['Knee pain, 2nd day. Saathi will ask again tomorrow.', "She asked you to call. 'Beta ko bolo phone kare.'"],
  hooks: [
    { id: 'temple', title: 'Ask about the temple and Mrs Verma.', detail: 'She enjoyed meeting her. Ask what they talked about.' },
    { id: 'knee', title: 'Her knee hurt for the 2nd day.', detail: 'Ask gently if she would like to see the doctor this week.' },
    { id: 'cricket', title: 'She laughed about the cricket.', detail: 'India play again on Tuesday. Watch it together on the phone.' },
  ],
};
