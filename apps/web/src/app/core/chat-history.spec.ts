import { buildChatHistoryPayload } from './chat-history';
import type { ChatMessage } from './chat-session.service';

describe('buildChatHistoryPayload', () => {
  it('keeps last six completed turns and truncates text', () => {
    const messages: ChatMessage[] = [];
    for (let i = 0; i < 8; i += 1) {
      messages.push({ id: `u${i}`, role: 'user', text: `q${i}` });
      messages.push({
        id: `a${i}`,
        role: 'assistant',
        text: 'x'.repeat(2000),
        done: true,
        question: `q${i}`,
        sources: [],
        suggestions: [],
        feedback: null,
      });
    }
    const history = buildChatHistoryPayload(messages);
    expect(history.length).toBe(6);
    expect(history[0]?.role).toBe('user');
    expect(history[0]?.text).toBe('q5');
    const lastAssistant = history.filter((h) => h.role === 'assistant').at(-1);
    expect(lastAssistant?.text.length).toBe(1500);
  });

  it('drops in-flight assistant and empty user lines', () => {
    const history = buildChatHistoryPayload([
      { id: 'u1', role: 'user', text: '  ' },
      { id: 'u2', role: 'user', text: 'hello' },
      { id: 'a1', role: 'assistant', text: 'partial', done: false, question: 'hello', sources: [], suggestions: [], feedback: null },
      { id: 'a2', role: 'assistant', text: 'done', done: true, question: 'hello', sources: [], suggestions: [], feedback: null },
    ]);
    expect(history).toEqual([
      { role: 'user', text: 'hello' },
      { role: 'assistant', text: 'done' },
    ]);
  });
});
