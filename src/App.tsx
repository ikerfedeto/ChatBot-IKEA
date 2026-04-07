import { useEffect, useRef } from 'react';
import { useChatbot } from './hooks/useChatbot';
import { ChatMessage } from './components/ChatMessage';
import { TypingIndicator } from './components/TypingIndicator';
import { ChatInput } from './components/ChatInput';

function App() {
  const { messages, isTyping, sendMessage, conversationState } = useChatbot();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const isEscalated = conversationState === 'escalated';
  const isResolved = conversationState === 'resolved';

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-[#0058A3] text-white shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-[#FFDA1A] px-6 py-2 rounded">
              <h1 className="text-2xl font-bold text-[#0058A3] tracking-wide">
                IKEA
              </h1>
            </div>
            <div className="text-sm">
              <p className="font-medium">Asistente Virtual</p>
              <p className="text-blue-200 text-xs">Atención al Cliente</p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto flex flex-col bg-white shadow-lg my-6 rounded-lg overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-2">
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))}
          {isTyping && <TypingIndicator />}
          <div ref={messagesEndRef} />
        </div>

        <ChatInput
          onSend={sendMessage}
          disabled={isTyping || isEscalated || isResolved}
        />

        {(isEscalated || isResolved) && (
          <div className="bg-gray-100 border-t border-gray-200 px-4 py-3 text-center">
            <p className="text-sm text-gray-600">
              {isEscalated
                ? 'Conversación transferida a un especialista'
                : 'Caso registrado correctamente'}
            </p>
          </div>
        )}
      </main>

      <footer className="bg-white border-t border-gray-200 py-4">
        <div className="max-w-4xl mx-auto px-4 text-center text-xs text-gray-500">
          <p>IKEA Customer Service Bot</p>
          <p className="mt-1">Práctica 8 · Flujo 2: Devolución/Incidencia + Excepciones + Handoff</p>
        </div>
      </footer>
    </div>
  );
}

export default App;
