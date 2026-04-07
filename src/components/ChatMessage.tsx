import type { Message } from '../types/chatbot';

interface ChatMessageProps {
  message: Message;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isBot = message.role === 'bot';

  return (
    <div
      className={`flex ${isBot ? 'justify-start' : 'justify-end'} mb-4 animate-fade-in`}
    >
      <div
        className={`max-w-[70%] rounded-2xl px-4 py-3 ${
          isBot
            ? 'bg-[#0058A3] text-white rounded-tl-none'
            : 'bg-gray-200 text-gray-900 rounded-tr-none'
        }`}
      >
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
          {message.content}
        </p>
      </div>
    </div>
  );
}
