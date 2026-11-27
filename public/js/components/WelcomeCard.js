// WelcomeCard.js - Initial friendly greeting screen with clean, localized suggestion cards
window.RCPIT = window.RCPIT || {};

window.RCPIT.WelcomeCard = function WelcomeCard({ t, onSelectChip }) {
    const defaultCards = [
        {
            icon: 'bi bi-mortarboard-fill',
            title: 'Courses & Intake',
            desc: 'Explore B.Tech engineering branches, MCA & Ph.D. programs',
            query: 'What courses, branches, and intake capacities are offered at RCPIT?'
        },
        {
            icon: 'bi bi-pencil-square',
            title: 'Admissions 2026',
            desc: 'Eligibility criteria, MHT-CET / JEE / MAH-MCA-CET & CAP process',
            query: 'What is the admission procedure and eligibility for B.Tech and MCA at RCPIT?'
        },
        {
            icon: 'bi bi-cash-stack',
            title: 'Fees & Scholarships',
            desc: 'FRA fee structure, EBC/OBC/SC/ST/TFWS & hostel charges',
            query: 'What is the fee structure, scholarship concessions, and hostel fee at RCPIT?'
        },
        {
            icon: 'bi bi-people-fill',
            title: 'Faculty & HODs',
            desc: 'Department heads, professors, qualifications & specializations',
            query: 'Who is the Director and who are the Heads of Department (HODs) at RCPIT?'
        },
        {
            icon: 'bi bi-briefcase-fill',
            title: 'Placements & Packages',
            desc: '38 LPA Amazon highest package, top recruiters & branch records',
            query: 'Tell me about RCPIT placements, highest package, and top recruiters'
        },
        {
            icon: 'bi bi-geo-alt-fill',
            title: 'Campus & Contact',
            desc: 'Shirpur campus address, helplines, hostels & library details',
            query: 'Where is RCPIT located and what are the official contact numbers and emails?'
        }
    ];

    const cards = (t && Array.isArray(t.promptCards) && t.promptCards.length > 0)
        ? t.promptCards
        : defaultCards;

    return (
        <div className="welcome-card" id="welcome-card">
            <div className="welcome-badge">
                <img
                    src="/images/rcpit-logo.png"
                    onError={(e) => {
                        if (e.target.src.indexOf('rcpit-logo.png') !== -1) {
                            e.target.src = '/images/rcpit-crest.png';
                        }
                    }}
                    alt="RCPIT Shirpur"
                    className="welcome-badge-img"
                />
                <span className="welcome-badge-label">{t?.officialBadge || 'Official AI Assistant'}</span>
            </div>
            <h1 className="welcome-title">{t?.welcomeHeading || 'Hello, how can I help?'}</h1>
            <p className="welcome-sub">
                {t?.welcomeSub ||
                    "Ask me anything about R. C. Patel Institute of Technology (RCPIT), Shirpur — B.Tech, MCA, Ph.D. admissions, fees, faculty, hostels, or placements."}
            </p>

            <div className="welcome-grid">
                {cards.map((card, idx) => (
                    <button
                        key={idx}
                        type="button"
                        className="welcome-prompt-card"
                        onClick={() => onSelectChip(card.query)}
                    >
                        <div className="prompt-card-icon">
                            <i className={card.icon}></i>
                        </div>
                        <div className="prompt-card-text">
                            <span className="prompt-card-title">{card.title}</span>
                            <span className="prompt-card-desc">{card.desc}</span>
                        </div>
                        <i className="bi bi-arrow-up-right prompt-card-arrow"></i>
                    </button>
                ))}
            </div>
        </div>
    );
};
