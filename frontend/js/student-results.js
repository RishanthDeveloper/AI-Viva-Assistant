import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, initAppShell, showInlineAlert } from './ui.js';

async function loadResultList() {
    const listPanel = document.getElementById('results-list-panel');
    const detailPanel = document.getElementById('result-detail-panel');
    const container = document.getElementById('results-list-container');
    const alertEl = document.getElementById('results-alert');

    document.getElementById('page-title').textContent = 'My Results';
    document.getElementById('back-to-list-btn').hidden = true;
    listPanel.hidden = false;
    detailPanel.hidden = true;

    const res = await apiRequest('/student/results');
    if (!res.success) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load results.');
        container.innerHTML = '';
        return;
    }

    const rows = res.data || [];
    if (!rows.length) {
        container.innerHTML = '<div class="empty-state">You have not submitted any vivas yet.</div>';
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Viva</th>
                        <th>Subject</th>
                        <th>Submitted</th>
                        <th>Score</th>
                        <th>Status</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => `
                        <tr>
                            <td data-label="Viva"><strong>${escapeHtml(r.vivaTitle)}</strong></td>
                            <td data-label="Subject">${escapeHtml(r.subjectName || '—')}</td>
                            <td data-label="Submitted">${escapeHtml(formatDateTime(r.submittedAt))}</td>
                            <td data-label="Score">
                                <strong>${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)}</strong>
                                <span class="form-hint">(${escapeHtml(r.percentage)}%)</span>
                                ${r.hasPendingManualGrading ? '<div class="form-hint">Includes written questions</div>' : ''}
                            </td>
                            <td data-label="Status"><span class="badge badge-success">${escapeHtml(r.status)}</span></td>
                            <td data-label="Action">
                                <a href="results.html?attemptId=${encodeURIComponent(r.attemptId)}" class="btn btn-outline btn-sm">View Review</a>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

async function loadResultDetail(attemptId) {
    const listPanel = document.getElementById('results-list-panel');
    const detailPanel = document.getElementById('result-detail-panel');
    const alertEl = document.getElementById('results-alert');

    listPanel.hidden = true;
    detailPanel.hidden = false;
    detailPanel.innerHTML = '<div class="panel"><div class="loading-state">Loading result review…</div></div>';
    document.getElementById('back-to-list-btn').hidden = false;

    const res = await apiRequest(`/student/results/${encodeURIComponent(attemptId)}`);
    if (!res.success || !res.data) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load result details.');
        detailPanel.innerHTML = '';
        return;
    }

    const r = res.data;
    document.getElementById('page-title').textContent = `Review: ${r.vivaTitle}`;

    detailPanel.innerHTML = `
        <div class="panel">
            <div class="panel-header">
                <div>
                    <h2>${escapeHtml(r.vivaTitle)}</h2>
                    <p class="form-hint">${escapeHtml(r.subjectName || '')} · Submitted ${escapeHtml(formatDateTime(r.submittedAt))}</p>
                </div>
                <div class="actions-row" style="align-items: center;">
                    <span class="badge badge-success">${escapeHtml(r.status)}</span>
                    <span class="badge badge-info">${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)} (${escapeHtml(r.percentage)}%)</span>
                </div>
            </div>
            ${r.feedback ? `<div class="alert alert-info"><strong>Teacher Feedback:</strong> ${escapeHtml(r.feedback)}</div>` : ''}
        </div>

        ${(r.items || []).map((item, idx) => `
            <div class="panel">
                <div class="panel-header">
                    <strong>Q${idx + 1}. (${escapeHtml(item.questionType)})</strong>
                    <span class="badge ${item.marksObtained > 0 ? 'badge-success' : 'badge-muted'}">
                        ${escapeHtml(item.marksObtained)} / ${escapeHtml(item.maxMarks)} marks
                    </span>
                </div>
                <p style="margin-bottom: 12px;">${escapeHtml(item.questionText)}</p>
                ${item.questionType === 'MULTIPLE_CHOICE' ? `
                    <p><strong>Your Answer:</strong> ${escapeHtml(item.selectedOption || 'Not answered')}</p>
                    <p><strong>Correct Answer:</strong> ${escapeHtml(item.correctAnswer || '—')}</p>
                ` : `
                    <p><strong>Your Answer:</strong> ${escapeHtml(item.answerText || 'Not answered')}</p>
                    ${item.correctAnswer ? `<p style="margin-top: 6px;"><strong>Reference Answer:</strong> ${escapeHtml(item.correctAnswer)}</p>` : ''}
                `}
                ${item.explanation ? `<p class="form-hint" style="margin-top: 8px;">Explanation: ${escapeHtml(item.explanation)}</p>` : ''}
            </div>
        `).join('')}
    `;
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;
    initAppShell('STUDENT', 'results', profile);

    const attemptId = new URLSearchParams(window.location.search).get('attemptId');
    if (attemptId) {
        await loadResultDetail(attemptId);
    } else {
        await loadResultList();
    }
});
