import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, initAppShell, showInlineAlert } from './ui.js';

const STATUS_BADGE = {
    OPEN: 'badge-success',
    UPCOMING: 'badge-info',
    ATTEMPTED: 'badge-muted',
    CLOSED: 'badge-danger'
};

async function loadVivas() {
    const container = document.getElementById('vivas-container');
    const alertEl = document.getElementById('vivas-alert');
    container.innerHTML = '<div class="loading-state">Loading vivas…</div>';

    const res = await apiRequest('/student/vivas');
    if (!res.success) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load vivas.');
        container.innerHTML = '';
        return;
    }

    const vivas = res.data || [];
    if (!vivas.length) {
        container.innerHTML = '<div class="empty-state">No published vivas are available right now.</div>';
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
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${vivas.map(v => {
                        const badgeClass = STATUS_BADGE[v.status] || 'badge-muted';
                        let actionHtml = '<span class="badge badge-muted">Unavailable</span>';
                        if (v.status === 'OPEN') {
                            const label = v.attemptStatus === 'IN_PROGRESS' ? 'Resume Viva' : 'Start Viva';
                            actionHtml = `<a href="viva.html?vivaId=${encodeURIComponent(v.id)}" class="btn btn-primary btn-sm">${label}</a>`;
                        } else if (v.status === 'ATTEMPTED' && v.attemptId) {
                            actionHtml = `<a href="results.html?attemptId=${encodeURIComponent(v.attemptId)}" class="btn btn-outline btn-sm">View Result (${escapeHtml(v.percentage)}%)</a>`;
                        }

                        return `
                            <tr>
                                <td data-label="Viva">
                                    <strong>${escapeHtml(v.title)}</strong>
                                    ${v.description ? `<div class="form-hint">${escapeHtml(v.description)}</div>` : ''}
                                </td>
                                <td data-label="Subject">
                                    ${escapeHtml(v.subject || '—')}
                                    ${v.subjectCode ? `<div class="form-hint">${escapeHtml(v.subjectCode)}</div>` : ''}
                                </td>
                                <td data-label="Window">
                                    <div>Start: ${escapeHtml(formatDateTime(v.startTime))}</div>
                                    <div>End: ${escapeHtml(formatDateTime(v.endTime))}</div>
                                </td>
                                <td data-label="Duration">
                                    ${escapeHtml(v.durationMinutes)} min · ${escapeHtml(v.questionCount)} Qs
                                    <div class="form-hint">${escapeHtml(v.difficulty)}</div>
                                </td>
                                <td data-label="Status">
                                    <span class="badge ${badgeClass}">${escapeHtml(v.status)}</span>
                                </td>
                                <td data-label="Action">${actionHtml}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;
    initAppShell('STUDENT', 'vivas', profile);

    document.getElementById('refresh-vivas-btn').addEventListener('click', loadVivas);
    await loadVivas();
});
