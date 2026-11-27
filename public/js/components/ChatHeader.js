// ChatHeader.js - Top header with mobile menu trigger, status pulse and language selector
window.RCPIT = window.RCPIT || {};

window.RCPIT.ChatHeader = function ChatHeader({ onToggleSidebar, currentLanguage, onLanguageChange, t }) {
    return (
        <header className="chat-header">
            <div className="header-left">
                <button
                    type="button"
                    className="icon-btn menu"
                    id="sidebar-toggle"
                    title={t?.toggleSidebar || "Toggle sidebar"}
                    aria-label={t?.toggleSidebar || "Toggle sidebar"}
                    onClick={onToggleSidebar}
                >
                    <i className="bi bi-layout-sidebar"></i>
                </button>
                <div className="header-badge">
                    <span className="status-pulse-dot"></span>
                    <span className="header-badge-text" id="ui-header-title">
                        {t?.title || 'RCPIT Assistant'}
                    </span>
                </div>
            </div>
            <div className="header-right">
                <window.RCPIT.LanguageToggle
                    currentLanguage={currentLanguage}
                    onLanguageChange={onLanguageChange}
                />
            </div>
        </header>
    );
};

