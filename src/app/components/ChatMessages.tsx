export type ChatMessage = {
  content: string;
  highLight?: boolean;
};

export function ChatMessages({
  messages,
  isIngame,
}: {
  messages: ChatMessage[];
  isIngame: boolean;
}) {
  const baseColor = isIngame ? "#f8f9fa" : "#374151";
  const visibleMessages = isIngame ? [...messages].reverse() : [...messages];

  return (
    <div className={`chat-messages ${isIngame ? "ingame" : ""}`.trim()}>
      {visibleMessages.map((message, index) => (
        <p
          key={`${index}-${message.content}`}
          className={`chat-line ${message.highLight ? "highlight" : ""}`.trim()}
          style={{ color: message.highLight ? "#ff6b6b" : baseColor }}
        >
          {message.content}
        </p>
      ))}
    </div>
  );
}
