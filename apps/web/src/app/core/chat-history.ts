import type { ChatMessage } from './chat-session.service';

export function buildChatHistoryPayload(
  messages: ChatMessage[],
): { role: 'user' | 'assistant'; text: string }[] {
  const done = messages.filter(
    (m) => (m.role === 'user' && m.text.trim()) || (m.role === 'assistant' && m.done && m.text.trim()),
  );
  return done.slice(-6).map((m) => ({
    role: m.role,
    text: m.text.slice(0, 1500),
  }));
}
