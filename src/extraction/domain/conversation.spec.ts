import { statedAtOf, type ConversationTurn } from './conversation.js';

describe('statedAtOf', () => {
  const may1 = new Date('2023-05-01T09:00:00.000Z');
  const may3 = new Date('2023-05-03T09:00:00.000Z');
  const turns: ConversationTurn[] = [
    { role: 'user', content: 'I live in Paris.', occurredAt: may3 },
    { role: 'assistant', content: 'Noted.', occurredAt: may1 },
    { role: 'user', content: 'I have a dog.' },
  ];

  it("takes the time of the fact's own turn", () => {
    expect(statedAtOf(turns, 0)).toEqual(may3);
    expect(statedAtOf(turns, 1)).toEqual(may1);
  });

  it('gives no time for an undated turn, so the fact counts as said when written', () => {
    expect(statedAtOf(turns, 2)).toBeUndefined();
  });

  it('takes the latest time of the conversation when the turn is unknown', () => {
    expect(statedAtOf(turns, null)).toEqual(may3);
    expect(statedAtOf([{ role: 'user', content: 'I have a dog.' }], null)).toBeUndefined();
  });
});
