import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, initAppShell } from './ui.js';

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;

    initAppShell('STUDENT', 'dashboard', profile);

    const nameEl = document.getElementById('user-name-banner');
    if (nameEl) nameEl.textContent = profile.fullName || 'Student';

    const container = document.getElementById('recent-tests-container');
    const data = await apiRequest('/student/dashboard');

    if (!data.success || !data.data) {
        container.innerHTML = `<div class="alert alert-error">${escapeHtml(data.message || 'Failed to load dashboard')}</div>`;
        return;
    }

    const d = data.data;
    document.getElementById('total-tests').textContent = d.totalTests ?? 0;
    document.getElementById('completed-tests').textContent = d.completed ?? 0;
    document.getElementById('upcoming-tests').textContent = d.upcoming ?? 0;
    document.getElementById('avg-score').textContent = Number(d.avgScore || 0).toFixed(2) + '%';

    if (!d.recentTests || !d.recentTests.length) {
        container.innerHTML = '<div class="empty-state">No completed tests yet. Visit <a href="vivas.html">Test List</a> to get started.</div>';
        return;
    }

    container.innerHTML = d.recentTests.map(test => `
        <div class="test-item">
            <div class="test-info">
                <h4>📄 ${escapeHtml(test.vivaTitle)}</h4>
                <p>📅 ${escapeHtml(formatDateTime(test.submittedAt))} · Score: ${escapeHtml(test.score)} (${escapeHtml(test.percentage)}%)</p>
            </div>
            <div class="actions-row">
                <span class="test-status">✔ ${escapeHtml(test.status || 'Completed')}</span>
                <a href="results.html?attemptId=${encodeURIComponent(test.id)}" class="btn btn-outline btn-sm">Review</a>
            </div>
        </div>
    `).join('');
});
