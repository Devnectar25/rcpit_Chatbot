// SidebarBrand.js - College logo, branding and collapse/close toggle
window.RCPIT = window.RCPIT || {};

window.RCPIT.SidebarBrand = function SidebarBrand({ onToggleSidebar, t }) {
    return (
        <div className="brand">
            <a
                href="https://www.rcpit.ac.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="brand-link"
                title="Visit official RCPIT website (rcpit.ac.in)"
            >
                <div className="brand-icon">
                    <img
                        src="/images/rcpit-logo.png"
                        onError={(e) => {
                            if (e.target.src.indexOf('rcpit-logo.png') !== -1) {
                                e.target.src = '/images/rcpit-crest.png';
                            }
                        }}
                        alt="RCPIT Shirpur Logo"
                        className="brand-logo-img"
                    />
                </div>
                <div className="brand-titles">
                    <div className="brand-name">{t?.brandName || 'RCPIT Assistant'}</div>
                    <div className="brand-sub">{t?.brandSub || 'RCPIT, Shirpur'}</div>
                </div>
            </a>
            <button
                type="button"
                className="sidebar-toggle-btn"
                id="sidebar-collapse-btn"
                title={t?.toggleSidebar || "Hide sidebar"}
                aria-label={t?.toggleSidebar || "Hide sidebar"}
                onClick={onToggleSidebar}
            >
                <i className="bi bi-layout-sidebar-inset"></i>
                <i className="bi bi-x-lg"></i>
            </button>
        </div>
    );
};
