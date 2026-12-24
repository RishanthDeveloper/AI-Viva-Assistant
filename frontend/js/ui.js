import { APP_NAME } from './supabase.js';
import { apiRequest, escapeHtml } from './api.js';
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

    initAiHelpWidget(role, activeKey, profile);

    refreshIcons();
}

function renderSafeMarkdown(rawText) {
    let html = escapeHtml(rawText || '');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\n/g, '<br>');
    return html;
}

export function initAiHelpWidget(role = 'STUDENT', activeKey = 'dashboard', profile = null) {
    if (document.getElementById('vivax-ai-fab')) return;

    const isTeacher = role === 'TEACHER';
    const userKey = profile?.id ? String(profile.id) : role;
    const storageKey = `vivax_ai_chat_${userKey}`;

    const quickChips = isTeacher
        ? [
            'How do I publish a viva?',
            "Why can't students see my viva?",
            'How do I grade answers?'
        ]
        : [
            'How do I start a viva?',
            'How is my score calculated?'
        ];

    const loadHistory = () => {
        try {
            const raw = sessionStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.slice(-20) : [];
        } catch (_) {
            return [];
        }
    };

    const saveHistory = (items) => {
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(items.slice(-20)));
        } catch (_) {
            /* ignore storage quota */
        }
    };

    let history = loadHistory();
    let isSending = false;
    let lastFailedMessage = '';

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
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'VivaX AI Help');
    panel.innerHTML = `
        <div class="ai-panel-header">
            <span class="ai-panel-title">
                <i data-lucide="sparkles" aria-hidden="true"></i>
                <span>VivaX AI Help</span>
            </span>
            <div class="actions-row" style="gap: 4px;">
                <button type="button" class="icon-btn" id="vivax-ai-clear" title="Clear chat" aria-label="Clear chat" style="width:32px;height:32px;">
                    <i data-lucide="trash-2" aria-hidden="true"></i>
                </button>
                <button type="button" class="icon-btn" id="vivax-ai-close" aria-label="Close AI Help" style="width:32px;height:32px;">
                    <i data-lucide="x" aria-hidden="true"></i>
                </button>
            </div>
        </div>
        <div class="ai-chat-messages" id="vivax-ai-messages" aria-live="polite"></div>
        <div class="ai-chips" id="vivax-ai-chips">
            ${quickChips.map(q => `<button type="button" class="ai-chip-btn">${escapeHtml(q)}</button>`).join('')}
        </div>
        <form class="ai-chat-form" id="vivax-ai-form">
            <textarea id="vivax-ai-input" class="ai-chat-input" rows="1" maxlength="1000"
                      placeholder="Ask about VivaX…" aria-label="Ask AI Help"></textarea>
            <button type="submit" id="vivax-ai-send" class="btn btn-primary btn-sm" aria-label="Send message" style="min-height:40px;">
                <i data-lucide="send" aria-hidden="true"></i>
            </button>
        </form>
    `;

    document.body.appendChild(panel);
    document.body.appendChild(fab);

    const messagesEl = panel.querySelector('#vivax-ai-messages');
    const inputEl = panel.querySelector('#vivax-ai-input');
    const sendBtn = panel.querySelector('#vivax-ai-send');
    const clearBtn = panel.querySelector('#vivax-ai-clear');
    const closeBtn = panel.querySelector('#vivax-ai-close');
    const formEl = panel.querySelector('#vivax-ai-form');

    const renderMessages = (errorText = '') => {
        if (!history.length && !isSending && !errorText) {
            const intro = isTeacher
                ? 'Ask me anything about managing subjects, questions, CSV import, publishing vivas, or grading.'
                : 'Ask me anything about starting a viva, autosave, timers, or viewing your test reports.';
            messagesEl.innerHTML = `<div class="ai-msg ai-msg-assistant">${escapeHtml(intro)}</div>`;
        } else {
            messagesEl.innerHTML = history.map(m => {
                const cls = m.role === 'user' ? 'ai-msg-user' : 'ai-msg-assistant';
                const content = m.role === 'user' ? escapeHtml(m.content) : renderSafeMarkdown(m.content);
                return `<div class="ai-msg ${cls}">${content}</div>`;
            }).join('');
        }

        if (isSending) {
            messagesEl.innerHTML += `
                <div class="ai-msg ai-msg-assistant" aria-label="AI is typing">
                    <span class="ai-typing-dots"><span></span><span></span><span></span></span>
                </div>
            `;
        }

        if (errorText) {
            messagesEl.innerHTML += `
                <div class="ai-msg ai-msg-error">
                    <div>${escapeHtml(errorText)}</div>
                    <button type="button" class="btn btn-secondary btn-sm" id="vivax-ai-retry" style="margin-top:8px;">
                        <i data-lucide="refresh-cw" aria-hidden="true"></i>
                        <span>Retry</span>
                    </button>
                </div>
            `;
            messagesEl.querySelector('#vivax-ai-retry')?.addEventListener('click', () => {
                if (lastFailedMessage) {
                    sendQuestion(lastFailedMessage, true);
                }
            });
        }

        messagesEl.scrollTop = messagesEl.scrollHeight;
        refreshIcons();
    };

    const sendQuestion = async (rawText, isRetry = false) => {
        const message = String(rawText || '').trim();
        if (!message || isSending) return;

        if (!isRetry) {
            history.push({ role: 'user', content: message });
            saveHistory(history);
            inputEl.value = '';
        }

        lastFailedMessage = message;
        isSending = true;
        sendBtn.disabled = true;
        renderMessages();

        const historyTurns = history.slice(0, -1).slice(-10);
        const res = await apiRequest('/ai/help', 'POST', {
            message,
            history: historyTurns,
            page: `${role.toLowerCase()}:${activeKey}`
        }, { redirectOn401: true });

        isSending = false;
        sendBtn.disabled = false;

        if (res.success && res.data?.reply) {
            lastFailedMessage = '';
            history.push({ role: 'assistant', content: res.data.reply });
            saveHistory(history);
            renderMessages();
        } else {
            renderMessages(res.message || 'Unable to get a response right now.');
        }
    };

    const togglePanel = (forceOpen) => {
        const next = typeof forceOpen === 'boolean' ? forceOpen : !panel.classList.contains('open');
        panel.classList.toggle('open', next);
        fab.setAttribute('aria-expanded', next ? 'true' : 'false');
        if (next) {
            renderMessages();
            setTimeout(() => inputEl.focus(), 50);
        }
    };

    fab.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePanel();
    });
    closeBtn?.addEventListener('click', () => {
        togglePanel(false);
        fab.focus();
    });
    clearBtn?.addEventListener('click', () => {
        history = [];
        lastFailedMessage = '';
        saveHistory(history);
        renderMessages();
        inputEl.focus();
    });

    panel.querySelectorAll('.ai-chip-btn').forEach(chip => {
        chip.addEventListener('click', () => sendQuestion(chip.textContent));
    });

    formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        sendQuestion(inputEl.value);
    });

    inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendQuestion(inputEl.value);
        }
    });

    // Focus trap inside AI panel when open
    panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            togglePanel(false);
            fab.focus();
            return;
        }
        if (e.key !== 'Tab') return;
        const focusables = Array.from(panel.querySelectorAll('button:not(:disabled), textarea:not(:disabled), a[href]'));
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    });

    document.addEventListener('click', (e) => {
        if (panel.classList.contains('open') && !panel.contains(e.target) && !fab.contains(e.target)) {
            togglePanel(false);
        }
    });
}

export function showConfirmDialog({
    title = 'Confirm action',
    message = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'danger'
} = {}) {
    return new Promise((resolve) => {
        const prevFocus = document.activeElement;
        const backdrop = document.createElement('div');
        backdrop.className = 'modal-backdrop open';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.setAttribute('aria-labelledby', 'vivax-confirm-title');

        const btnClass = variant === 'danger' ? 'btn-danger' : 'btn-primary';
        backdrop.innerHTML = `
            <div class="modal-card" style="max-width: 440px;">
                <div class="modal-header">
                    <div class="actions-row" style="gap: 12px;">
                        <span class="confirm-icon-chip" aria-hidden="true">
                            <i data-lucide="alert-triangle"></i>
                        </span>
                        <h3 id="vivax-confirm-title">${escapeHtml(title)}</h3>
                    </div>
                    <button type="button" class="icon-btn" id="vivax-confirm-close" aria-label="Close dialog" style="width:34px;height:34px;">
                        <i data-lucide="x" aria-hidden="true"></i>
                    </button>
                </div>
                <p style="color: var(--text-secondary); margin-bottom: 20px; font-size: var(--text-sm);">${escapeHtml(message)}</p>
                <div class="actions-row" style="justify-content: flex-end;">
                    <button type="button" class="btn btn-secondary" id="vivax-confirm-cancel">${escapeHtml(cancelLabel)}</button>
                    <button type="button" class="btn ${btnClass}" id="vivax-confirm-ok">${escapeHtml(confirmLabel)}</button>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        refreshIcons();

        const cancelBtn = backdrop.querySelector('#vivax-confirm-cancel');
        const okBtn = backdrop.querySelector('#vivax-confirm-ok');
        const closeBtn = backdrop.querySelector('#vivax-confirm-close');
        const focusables = [closeBtn, cancelBtn, okBtn].filter(Boolean);

        const cleanup = (result) => {
            document.removeEventListener('keydown', onKeyDown);
            backdrop.remove();
            if (prevFocus && typeof prevFocus.focus === 'function') {
                prevFocus.focus();
            }
            resolve(result);
        };

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(false);
            } else if (e.key === 'Tab' && focusables.length > 0) {
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        document.addEventListener('keydown', onKeyDown);
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) cleanup(false);
        });
        closeBtn?.addEventListener('click', () => cleanup(false));
        cancelBtn?.addEventListener('click', () => cleanup(false));
        okBtn?.addEventListener('click', () => cleanup(true));

        cancelBtn?.focus();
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

export function renderPaginationBar(container, pagination, onPageChange) {
    if (!container || !pagination || pagination.totalPages <= 1) return;
    const bar = document.createElement('div');
    bar.className = 'pagination-bar';
    bar.innerHTML = `
        <span>Page ${pagination.page + 1} of ${pagination.totalPages} (${pagination.totalItems} total)</span>
        <div class="actions-row">
            <button type="button" class="btn btn-secondary btn-sm" data-page="${pagination.page - 1}" ${pagination.hasPrevious ? '' : 'disabled'}>Previous</button>
            <button type="button" class="btn btn-secondary btn-sm" data-page="${pagination.page + 1}" ${pagination.hasNext ? '' : 'disabled'}>Next</button>
        </div>
    `;
    bar.querySelectorAll('button[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!btn.disabled) onPageChange(Number(btn.dataset.page));
        });
    });
    container.appendChild(bar);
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
