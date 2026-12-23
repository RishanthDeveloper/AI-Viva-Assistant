import { APP_NAME } from './supabase.js';
import { escapeHtml } from './api.js';
import { logout } from './auth.js';

const FRONTEND_ROOT = new URL('../', import.meta.url).href;
const THEME_STORAGE_KEY = 'vivax_theme';

const PAGE_LABELS = {
    dashboard: 'Dashboard',
    vivas: 'Test List',
    results: 'Test Reports',
    questions: 'Question Bank',
    profile: 'Profile',
    viva: 'Take Viva'
};

export function refreshIcons() {
    if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

export function getTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {
        /* ignore storage error */
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch (_) {
        /* ignore storage error */
    }
    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
        const isDark = normalized === 'dark';
        toggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        toggleBtn.setAttribute('title', isDark ? 'Light mode' : 'Dark mode');
        toggleBtn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}"></i>`;
        refreshIcons();
    }
    window.dispatchEvent(new CustomEvent('vivax:themechange', { detail: { theme: normalized } }));
}

export function toggleTheme() {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

export function getGreeting(fullName) {
    const hour = new Date().getHours();
    let prefix = 'Good evening';
    if (hour < 12) prefix = 'Good morning';
    else if (hour < 17) prefix = 'Good afternoon';

    const first = String(fullName || 'Student').trim().split(/\s+/)[0] || 'Student';
    return `${prefix}, ${first}`;
}

export function initAppShell(role, activeKey, profile, pageTitleOverride = null) {
    const sidebar = document.getElementById('app-sidebar');
    const topbarLeft = document.getElementById('topbar-left');
    const topbarRight = document.querySelector('.topbar-right');

    const isTeacher = role === 'TEACHER';
    const portalLabel = isTeacher ? 'Teacher Portal' : 'Student Portal';
    const currentLabel = pageTitleOverride || PAGE_LABELS[activeKey] || 'Dashboard';

    const links = isTeacher
        ? [
            { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', href: 'teacher/dashboard.html' },
            { key: 'questions', label: 'Questions', icon: 'help-circle', href: 'teacher/questions.html' },
            { key: 'vivas', label: 'My Vivas', icon: 'clipboard-list', href: 'teacher/vivas.html' },
            { key: 'results', label: 'Reports', icon: 'file-bar-chart-2', href: 'teacher/results.html' },
            { key: 'profile', label: 'Profile', icon: 'user', href: 'profile.html' }
        ]
        : [
            { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', href: 'student/dashboard.html' },
            { key: 'vivas', label: 'Test List', icon: 'clipboard-list', href: 'student/vivas.html' },
            { key: 'results', label: 'Test Reports', icon: 'file-bar-chart-2', href: 'student/results.html' },
            { key: 'profile', label: 'Profile', icon: 'user', href: 'profile.html' }
        ];

    const homeHref = new URL(isTeacher ? 'teacher/dashboard.html' : 'student/dashboard.html', FRONTEND_ROOT).href;
    const profileHref = new URL('profile.html', FRONTEND_ROOT).href;

    if (sidebar) {
        sidebar.innerHTML = `
            <div class="sidebar-header">
                <a href="${homeHref}" class="sidebar-brand" aria-label="${escapeHtml(APP_NAME)} Home">
                    <span class="sidebar-brand-mark" aria-hidden="true">
                        <i data-lucide="graduation-cap"></i>
                    </span>
                    <span>${escapeHtml(APP_NAME)}</span>
                </a>
                <button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Close navigation menu">
                    <i data-lucide="x"></i>
                </button>
            </div>
            <nav class="sidebar-nav" aria-label="Primary navigation">
                <div class="nav-section-label">${escapeHtml(portalLabel)}</div>
                ${links.map(l => `
                    <a href="${new URL(l.href, FRONTEND_ROOT).href}"
                       class="nav-item ${l.key === activeKey ? 'active' : ''}"
                       ${l.key === activeKey ? 'aria-current="page"' : ''}>
                        <i data-lucide="${l.icon}" aria-hidden="true"></i>
                        <span>${escapeHtml(l.label)}</span>
                    </a>
                `).join('')}
            </nav>
            <div class="sidebar-footer">
                <button type="button" class="nav-item nav-logout-btn" id="sidebar-logout-btn">
                    <i data-lucide="log-out" aria-hidden="true"></i>
                    <span>Logout</span>
                </button>
            </div>
        `;

        document.getElementById('sidebar-logout-btn')?.addEventListener('click', () => logout());
    }

    if (topbarLeft) {
        topbarLeft.innerHTML = `
            <button type="button" class="menu-toggle-btn" id="menu-toggle-btn" aria-label="Open navigation menu" aria-controls="app-sidebar" aria-expanded="false">
                <i data-lucide="menu" aria-hidden="true"></i>
            </button>
            <nav class="breadcrumb" aria-label="Breadcrumb">
                <span class="breadcrumb-root">${escapeHtml(portalLabel)}</span>
                <span class="breadcrumb-sep" aria-hidden="true"><i data-lucide="chevron-right"></i></span>
                <span class="breadcrumb-current" aria-current="page">${escapeHtml(currentLabel)}</span>
            </nav>
        `;
    }

    if (topbarRight && profile) {
        const initial = (profile.fullName || 'U').trim().charAt(0).toUpperCase();
        const displayName = profile.fullName || 'User';
        const displayEmail = profile.email || '';
        const isDark = getTheme() === 'dark';

        topbarRight.innerHTML = `
            <button type="button" class="icon-btn" id="theme-toggle-btn"
                    aria-label="${isDark ? 'Switch to light mode' : 'Switch to dark mode'}"
                    title="${isDark ? 'Light mode' : 'Dark mode'}">
                <i data-lucide="${isDark ? 'sun' : 'moon'}" aria-hidden="true"></i>
            </button>
            <div class="avatar-menu-wrapper">
                <button type="button" class="avatar-trigger" id="avatar-menu-btn"
                        aria-haspopup="menu" aria-expanded="false" aria-controls="avatar-dropdown"
                        aria-label="Open account menu">
                    <div class="profile-circle" id="profile-initial" aria-hidden="true">${escapeHtml(initial)}</div>
                    <span class="topbar-user-name" id="topbar-user-name">${escapeHtml(displayName)}</span>
                    <i data-lucide="chevron-down" class="avatar-chevron" aria-hidden="true"></i>
                </button>
                <div class="avatar-dropdown" id="avatar-dropdown" role="menu" aria-label="Account options">
                    <div class="dropdown-user-header">
                        <div class="dropdown-user-name">${escapeHtml(displayName)}</div>
                        <div class="dropdown-user-email">${escapeHtml(displayEmail)}</div>
                    </div>
                    <a href="${profileHref}" class="dropdown-item" role="menuitem">
                        <i data-lucide="user" aria-hidden="true"></i>
                        <span>Profile</span>
                    </a>
                    <button type="button" class="dropdown-item dropdown-item-danger" id="dropdown-logout-btn" role="menuitem">
                        <i data-lucide="log-out" aria-hidden="true"></i>
                        <span>Logout</span>
                    </button>
                </div>
            </div>
        `;

        document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
        document.getElementById('dropdown-logout-btn')?.addEventListener('click', () => logout());

        const avatarBtn = document.getElementById('avatar-menu-btn');
        const dropdown = document.getElementById('avatar-dropdown');

        const closeDropdown = () => {
            dropdown?.classList.remove('open');
            avatarBtn?.setAttribute('aria-expanded', 'false');
        };

        avatarBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = dropdown?.classList.toggle('open');
            avatarBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });

        document.addEventListener('click', (e) => {
            if (dropdown && !dropdown.contains(e.target) && !avatarBtn?.contains(e.target)) {
                closeDropdown();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeDropdown();
            }
        });
    }

    // Mobile drawer backdrop & handlers
    let backdrop = document.getElementById('sidebar-backdrop');
    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'sidebar-backdrop';
        backdrop.className = 'sidebar-backdrop';
        document.body.appendChild(backdrop);
    }

    const menuBtn = document.getElementById('menu-toggle-btn');
    const closeBtn = document.getElementById('sidebar-close-btn');

    const openSidebar = () => {
        sidebar?.classList.add('open');
        backdrop.classList.add('open');
        menuBtn?.setAttribute('aria-expanded', 'true');
        closeBtn?.focus();
    };
    const closeSidebar = () => {
        sidebar?.classList.remove('open');
        backdrop.classList.remove('open');
        menuBtn?.setAttribute('aria-expanded', 'false');
    };

    menuBtn?.addEventListener('click', openSidebar);
    closeBtn?.addEventListener('click', closeSidebar);
    backdrop.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar?.classList.contains('open')) {
            closeSidebar();
            menuBtn?.focus();
        }
    });

    if (!isTeacher) {
        initAiHelpWidget();
    }

    refreshIcons();
}

export function initAiHelpWidget() {
    if (document.getElementById('vivax-ai-fab')) return;

    const vivasHref = new URL('student/vivas.html', FRONTEND_ROOT).href;
    const resultsHref = new URL('student/results.html', FRONTEND_ROOT).href;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'vivax-ai-fab';
    fab.className = 'ai-fab';
    fab.setAttribute('aria-label', 'Open AI Help assistant');
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'vivax-ai-panel');
    fab.innerHTML = `<i data-lucide="sparkles" aria-hidden="true"></i><span>AI Help</span>`;

    const panel = document.createElement('aside');
    panel.id = 'vivax-ai-panel';
    panel.className = 'ai-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'VivaX AI Help');
    panel.innerHTML = `
        <div class="ai-panel-header">
            <span class="ai-panel-title">
                <i data-lucide="sparkles" aria-hidden="true"></i>
                <span>VivaX Study Help</span>
            </span>
            <button type="button" class="icon-btn" id="vivax-ai-close" aria-label="Close AI Help" style="width:32px;height:32px;">
                <i data-lucide="x" aria-hidden="true"></i>
            </button>
        </div>
        <div class="ai-panel-body">
            <p>Quick tips to help you prepare and complete your lab viva smoothly:</p>
            <div class="ai-tip-card">
                <strong>Before starting</strong>
                Check the viva window, duration, and instructions in Test List. Make sure you have a stable connection.
            </div>
            <div class="ai-tip-card">
                <strong>During the exam</strong>
                MCQ answers save immediately and written answers autosave every 15 seconds. The timer submits automatically when time ends.
            </div>
            <div class="ai-tip-card">
                <strong>After submission</strong>
                MCQ scores appear right away in Test Reports. Written answers are updated once your teacher grades them.
            </div>
            <div class="ai-panel-actions">
                <a href="${vivasHref}" class="btn btn-primary btn-sm">
                    <i data-lucide="clipboard-list" aria-hidden="true"></i>
                    <span>Browse Available Vivas</span>
                </a>
                <a href="${resultsHref}" class="btn btn-secondary btn-sm">
                    <i data-lucide="file-bar-chart-2" aria-hidden="true"></i>
                    <span>Review Past Reports</span>
                </a>
            </div>
        </div>
    `;

    document.body.appendChild(panel);
    document.body.appendChild(fab);

    const closeBtn = document.getElementById('vivax-ai-close');
    const togglePanel = (forceOpen) => {
        const next = typeof forceOpen === 'boolean' ? forceOpen : !panel.classList.contains('open');
        panel.classList.toggle('open', next);
        fab.setAttribute('aria-expanded', next ? 'true' : 'false');
    };

    fab.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePanel();
    });
    closeBtn?.addEventListener('click', () => togglePanel(false));

    document.addEventListener('click', (e) => {
        if (panel.classList.contains('open') && !panel.contains(e.target) && !fab.contains(e.target)) {
            togglePanel(false);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panel.classList.contains('open')) {
            togglePanel(false);
            fab.focus();
        }
    });
}

export function showToast(type, message) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconName = type === 'success' ? 'check-circle-2'
        : type === 'error' ? 'alert-circle'
        : type === 'warning' ? 'alert-triangle'
        : 'info';

    toast.innerHTML = `<i data-lucide="${iconName}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    refreshIcons();

    setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => toast.remove(), 300);
    }, 3600);
}

export function showInlineAlert(el, type, message) {
    if (!el) return;
    el.className = `alert alert-${type}`;
    el.textContent = message;
    el.hidden = false;
}

export function clearInlineAlert(el) {
    if (!el) return;
    el.hidden = true;
    el.textContent = '';
}

export function formatDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

export function formatShortDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric'
    });
}

export function toDatetimeLocalValue(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(val) {
    if (!val) return null;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
