import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, getGreeting, initAppShell, refreshIcons } from './ui.js';

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;

    initAppShell('TEACHER', 'dashboard', profile, 'Dashboard');

    const nameEl = document.getElementById('user-name-banner');
    if (nameEl) nameEl.textContent = getGreeting(profile.fullName);

    const container = document.getElementById('recent-submissions-container');
    const data = await apiRequest('/teacher/dashboard');

    if (!data.success || !data.data) {
        container.innerHTML = `<div class="alert alert-error">${escapeHtml(data.message || 'Failed to load dashboard')}</div>`;
        return;
    }

    const d = data.data;
    document.getElementById('total-vivas').textContent = d.totalVivas ?? 0;
    document.getElementById('published-vivas').textContent = d.publishedVivas ?? 0;
    document.getElementById('total-submissions').textContent = d.totalSubmissions ?? 0;
    document.getElementById('avg-score').textContent = Number(d.totalSubmissions || 0) > 0
        ? Number(d.avgScore || 0).toFixed(1) + '%'
        : '—';

    if (!d.recentSubmissions || !d.recentSubmissions.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true"><i data-lucide="inbox"></i></span>
                <h3>No student submissions yet</h3>
                <p>Once students submit a published viva, their attempts will appear here.</p>
                <a href="vivas.html" class="btn btn-primary btn-sm">Manage Vivas</a>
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
                        <th>Student</th>
                        <th>Viva</th>
                        <th>Submitted</th>
                        <th>Score</th>
                        <th>Status</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${d.recentSubmissions.map(s => {
                        const pct = Number.isFinite(Number(s.percentage)) ? `${Number(s.percentage).toFixed(1)}%` : '—';
                        return `
                            <tr>
                                <td><span class="table-primary-text">${escapeHtml(s.studentName)}</span></td>
                                <td>${escapeHtml(s.vivaTitle)}</td>
                                <td>${escapeHtml(formatDateTime(s.submittedAt))}</td>
                                <td>
                                    <span class="table-primary-text">${escapeHtml(s.score)}</span>
                                    <span class="table-subtext"> (${escapeHtml(pct)})</span>
                                </td>
                                <td><span class="badge badge-success">${escapeHtml(s.status || 'Submitted')}</span></td>
                                <td style="text-align:right;">
                                    <a href="results.html?vivaId=${encodeURIComponent(s.vivaId)}&attemptId=${encodeURIComponent(s.id)}" class="btn btn-outline btn-sm">Grade / View</a>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
    refreshIcons();
});
