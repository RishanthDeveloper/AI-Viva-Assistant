import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import {
    clearInlineAlert,
    formatDateTime,
    initAppShell,
    refreshIcons,
    renderPaginationBar,
    showInlineAlert,
    showToast
} from './ui.js';

let currentPage = 0;

const STATUS_BADGE = {
    OPEN: 'badge-success',
    UPCOMING: 'badge-info',
    ATTEMPTED: 'badge-muted',
    CLOSED: 'badge-danger'
};

function statusLabel(status) {
    const upper = String(status || '').toUpperCase();
    return upper ? upper.charAt(0) + upper.slice(1).toLowerCase() : 'Unknown';
}

async function loadVivas(showRefreshToast = false) {
    const container = document.getElementById('vivas-container');
    const alertEl = document.getElementById('vivas-alert');
    clearInlineAlert(alertEl);
    container.innerHTML = `
        <div class="skeleton-row">
            <span class="skeleton skeleton-line" style="width:28%;"></span>
            <span class="skeleton skeleton-line" style="width:18%;"></span>
            <span class="skeleton skeleton-line" style="width:22%;"></span>
            <span class="skeleton" style="width:84px;height:32px;"></span>
        </div>
        <div class="skeleton-row">
            <span class="skeleton skeleton-line" style="width:32%;"></span>
            <span class="skeleton skeleton-line" style="width:16%;"></span>
            <span class="skeleton skeleton-line" style="width:22%;"></span>
            <span class="skeleton" style="width:84px;height:32px;"></span>
        </div>
    `;

    const res = await apiRequest(`/student/vivas?page=${currentPage}&size=20`);
    if (!res.success) {
        container.innerHTML = `
            <div class="error-card" role="alert" style="margin-bottom:0;">
                <div class="error-card-body">
                    <i data-lucide="alert-circle" aria-hidden="true"></i>
                    <div>
                        <h3>Could not load vivas</h3>
                        <p>${escapeHtml(res.message || 'Please check your connection and try again.')}</p>
                    </div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" id="vivas-retry-btn">
                    <i data-lucide="refresh-cw" aria-hidden="true"></i>
                    <span>Retry</span>
                </button>
            </div>
        `;
        document.getElementById('vivas-retry-btn')?.addEventListener('click', () => loadVivas(true));
        refreshIcons();
        return;
    }

    if (showRefreshToast) {
        showToast('success', 'Viva list updated');
    }

    const vivas = res.data || [];
    if (!vivas.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="clipboard-x"></i>
                </span>
                <h3>No vivas available</h3>
                <p>No published laboratory vivas are scheduled right now. Check back later.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Viva</th>
                        <th>Subject</th>
                        <th>Window</th>
                        <th>Duration &amp; Qs</th>
                        <th>Status</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${vivas.map(v => {
                        const badgeClass = STATUS_BADGE[v.status] || 'badge-muted';
                        let actionHtml = '<span class="badge badge-muted">Unavailable</span>';
                        if (v.status === 'OPEN') {
                            const label = v.attemptStatus === 'IN_PROGRESS' ? 'Resume Viva' : 'Start Viva';
                            actionHtml = `<a href="viva.html?vivaId=${encodeURIComponent(v.id)}" class="btn btn-primary btn-sm">
                                <i data-lucide="play" aria-hidden="true"></i>
                                <span>${label}</span>
                            </a>`;
                        } else if (v.status === 'ATTEMPTED' && v.attemptId) {
                            const pct = Number.isFinite(Number(v.percentage)) ? `${Number(v.percentage).toFixed(1)}%` : '—';
                            actionHtml = `<a href="results.html?attemptId=${encodeURIComponent(v.attemptId)}" class="btn btn-outline btn-sm">
                                View Report (${escapeHtml(pct)})
                            </a>`;
                        }

                        return `
                            <tr>
                                <td>
                                    <div class="table-primary-text">${escapeHtml(v.title)}</div>
                                    ${v.description ? `<div class="table-subtext">${escapeHtml(v.description)}</div>` : ''}
                                </td>
                                <td>
                                    <div class="table-primary-text">${escapeHtml(v.subject || '—')}</div>
                                    ${v.subjectCode ? `<div class="table-subtext">${escapeHtml(v.subjectCode)}</div>` : ''}
                                </td>
                                <td>
                                    <div>Start: ${escapeHtml(formatDateTime(v.startTime))}</div>
                                    <div class="table-subtext">End: ${escapeHtml(formatDateTime(v.endTime))}</div>
                                </td>
                                <td>
                                    <div>${escapeHtml(v.durationMinutes)} min · ${escapeHtml(v.questionCount)} Qs</div>
                                    <div class="table-subtext">${escapeHtml(v.difficulty)}</div>
                                </td>
                                <td>
                                    <span class="badge ${badgeClass}">${escapeHtml(statusLabel(v.status))}</span>
                                </td>
                                <td style="text-align:right;">${actionHtml}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
    refreshIcons();
    renderPaginationBar(container, res.pagination, (nextPage) => {
        currentPage = nextPage;
        loadVivas(false);
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;
    initAppShell('STUDENT', 'vivas', profile, 'Test List');

    document.getElementById('refresh-vivas-btn').addEventListener('click', () => loadVivas(true));
    await loadVivas(false);
});
