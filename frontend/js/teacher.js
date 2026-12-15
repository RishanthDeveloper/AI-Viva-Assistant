import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, initAppShell } from './ui.js';

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;

    initAppShell('TEACHER', 'dashboard', profile);

    const nameEl = document.getElementById('user-name-banner');
    if (nameEl) nameEl.textContent = profile.fullName || 'Teacher';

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
    document.getElementById('avg-score').textContent = Number(d.avgScore || 0).toFixed(2) + '%';

    if (!d.recentSubmissions || !d.recentSubmissions.length) {
        container.innerHTML = '<div class="empty-state">No student submissions yet.</div>';
        return;
    }

    container.innerHTML = d.recentSubmissions.map(s => `
        <div class="test-item">
            <div class="test-info">
                <h4>👤 ${escapeHtml(s.studentName)} — ${escapeHtml(s.vivaTitle)}</h4>
                <p>📅 ${escapeHtml(formatDateTime(s.submittedAt))} · Score: ${escapeHtml(s.score)} (${escapeHtml(s.percentage)}%)</p>
            </div>
            <div class="actions-row">
                <span class="test-status">✔ ${escapeHtml(s.status || 'Submitted')}</span>
                <a href="results.html?vivaId=${encodeURIComponent(s.vivaId)}&attemptId=${encodeURIComponent(s.id)}" class="btn btn-outline btn-sm">Grade / View</a>
            </div>
        </div>
    `).join('');
});
