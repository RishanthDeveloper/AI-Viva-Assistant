import { APP_NAME } from './supabase.js';
import { escapeHtml } from './api.js';
import { logout } from './auth.js';

const FRONTEND_ROOT = new URL('../', import.meta.url).href;

export function initAppShell(role, activeKey, profile) {
    const sidebar = document.getElementById('app-sidebar');
    const topbarLeft = document.getElementById('topbar-left');
    const avatar = document.getElementById('profile-initial');
    const topbarName = document.getElementById('topbar-user-name');

    if (avatar && profile) {
        avatar.textContent = (profile.fullName || 'U').charAt(0).toUpperCase();
    }
    if (topbarName && profile) {
        topbarName.textContent = profile.fullName || '';
    }

    const links = role === 'TEACHER'
        ? [
            { key: 'dashboard', label: 'Dashboard', icon: '📊', href: 'teacher/dashboard.html' },
            { key: 'questions', label: 'Questions', icon: '❓', href: 'teacher/questions.html' },
            { key: 'vivas', label: 'My Vivas', icon: '📋', href: 'teacher/vivas.html' },
            { key: 'results', label: 'Reports', icon: '📈', href: 'teacher/results.html' },
            { key: 'profile', label: 'Profile', icon: '👤', href: 'profile.html' }
        ]
        : [
            { key: 'dashboard', label: 'Dashboard', icon: '📊', href: 'student/dashboard.html' },
            { key: 'vivas', label: 'Test List', icon: '📋', href: 'student/vivas.html' },
            { key: 'results', label: 'Test Reports', icon: '📈', href: 'student/results.html' },
            { key: 'profile', label: 'Profile', icon: '👤', href: 'profile.html' }
        ];

    if (sidebar) {
        sidebar.innerHTML = `
            <div class="sidebar-header">
                <span>🎯 ${escapeHtml(APP_NAME)}</span>
                <button type="button" class="sidebar-close-btn" id="sidebar-close-btn" aria-label="Close navigation">✕</button>
            </div>
            <nav class="sidebar-nav" aria-label="Primary navigation">
                ${links.map(l => `
                    <a href="${new URL(l.href, FRONTEND_ROOT).href}" class="nav-item ${l.key === activeKey ? 'active' : ''}">
                        <span>${l.icon}</span>
                        <span>${escapeHtml(l.label)}</span>
                    </a>
                `).join('')}
                <button type="button" class="nav-item nav-logout-btn" id="sidebar-logout-btn">
                    <span>🚪</span>
                    <span>Logout</span>
                </button>
            </nav>
        `;

        const logoutBtn = document.getElementById('sidebar-logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => logout());
        }
    }

    if (topbarLeft && !topbarLeft.querySelector('.menu-toggle-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-toggle-btn';
        btn.id = 'menu-toggle-btn';
        btn.setAttribute('aria-label', 'Open navigation menu');
        btn.textContent = '☰';
        topbarLeft.prepend(btn);
    }

    let backdrop = document.getElementById('sidebar-backdrop');
    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'sidebar-backdrop';
        backdrop.className = 'sidebar-backdrop';
        document.body.appendChild(backdrop);
    }

    const openSidebar = () => {
        sidebar?.classList.add('open');
        backdrop.classList.add('open');
    };
    const closeSidebar = () => {
        sidebar?.classList.remove('open');
        backdrop.classList.remove('open');
    };

    document.getElementById('menu-toggle-btn')?.addEventListener('click', openSidebar);
    document.getElementById('sidebar-close-btn')?.addEventListener('click', closeSidebar);
    backdrop.addEventListener('click', closeSidebar);
}

export function showToast(type, message) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('toast-hide');
        setTimeout(() => toast.remove(), 300);
    }, 3500);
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
    return d.toLocaleString();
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
