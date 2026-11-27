// ChatPanel.js - Main right-hand panel wrapping Header, Body and Footer
window.RCPIT = window.RCPIT || {};

window.RCPIT.ChatPanel = function ChatPanel({
    onToggleSidebar,
    currentLanguage,
    onLanguageChange,
    t,
    messages,
    isTyping,
    onSelectChip,
    onEditSubmit,
    onRetry,
    isSending,
    inputText,
    setInputText,
    onSend,
    onStopGenerating,
    onRegenerate,
    onFeedback
}) {
    return (
        <main className="chat-panel">
            <window.RCPIT.ChatHeader
                onToggleSidebar={onToggleSidebar}
                currentLanguage={currentLanguage}
                onLanguageChange={onLanguageChange}
                t={t}
            />

            <window.RCPIT.ChatBody
                messages={messages}
                isTyping={isTyping}
                t={t}
                onSelectChip={onSelectChip}
                onEditSubmit={onEditSubmit}
                onRetry={onRetry}
                isSending={isSending}
                onRegenerate={onRegenerate}
                onFeedback={onFeedback}
            />

            <window.RCPIT.ChatFooter
                inputText={inputText}
                setInputText={setInputText}
                onSend={onSend}
                onStopGenerating={onStopGenerating}
                isSending={isSending}
                t={t}
                currentLanguage={currentLanguage}
            />
        </main>
    );
};
