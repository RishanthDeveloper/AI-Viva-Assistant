import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { formatDateTime, initAppShell, refreshIcons, renderPaginationBar, showInlineAlert } from './ui.js';

let currentPage = 0;

function statusBadgeClass(status) {
    const upper = String(status || '').toUpperCase();
    if (upper === 'SUBMITTED' || upper === 'COMPLETED' || upper === 'GRADED') return 'badge-success';
    if (upper === 'AUTO_SUBMITTED') return 'badge-warning';
    return 'badge-info';
}

function statusLabel(status) {
    const upper = String(status || 'Submitted').toUpperCase();
    if (upper === 'AUTO_SUBMITTED') return 'Auto-submitted';
    return upper.charAt(0) + upper.slice(1).toLowerCase();
}

async function loadResultList() {
    const listPanel = document.getElementById('results-list-panel');
    const detailPanel = document.getElementById('result-detail-panel');
    const container = document.getElementById('results-list-container');
    const alertEl = document.getElementById('results-alert');

    document.getElementById('page-title').textContent = 'My Results';
    document.getElementById('back-to-list-btn').hidden = true;
    listPanel.hidden = false;
    detailPanel.hidden = true;

    const res = await apiRequest(`/student/results?page=${currentPage}&size=20`);
    if (!res.success) {
        container.innerHTML = `
            <div class="error-card" role="alert" style="margin-bottom:0;">
                <div class="error-card-body">
                    <i data-lucide="alert-circle" aria-hidden="true"></i>
                    <div>
                        <h3>Could not load results</h3>
                        <p>${escapeHtml(res.message || 'Please check your connection and try again.')}</p>
                    </div>
                </div>
                <button type="button" class="btn btn-secondary btn-sm" id="results-retry-btn">
                    <i data-lucide="refresh-cw" aria-hidden="true"></i>
                    <span>Retry</span>
                </button>
            </div>
        `;
        document.getElementById('results-retry-btn')?.addEventListener('click', loadResultList);
        refreshIcons();
        return;
    }

    const rows = res.data || [];
    if (!rows.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="file-bar-chart-2"></i>
                </span>
                <h3>No tests completed yet</h3>
                <p>Submit a viva examination to view detailed scores and teacher feedback here.</p>
                <a href="vivas.html" class="btn btn-primary">
                    <i data-lucide="compass" aria-hidden="true"></i>
                    <span>Browse Tests</span>
                </a>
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
                        <th>Submitted</th>
                        <th>Score</th>
                        <th>Status</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(r => {
                        const pct = Number.isFinite(Number(r.percentage)) ? `${Number(r.percentage).toFixed(1)}%` : '—';
                        return `
                            <tr>
                                <td><span class="table-primary-text">${escapeHtml(r.vivaTitle)}</span></td>
                                <td>${escapeHtml(r.subjectName || '—')}</td>
                                <td>${escapeHtml(formatDateTime(r.submittedAt))}</td>
                                <td>
                                    <span class="table-primary-text">${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)}</span>
                                    <span class="table-subtext"> (${escapeHtml(pct)})</span>
                                    ${r.hasPendingManualGrading ? '<div class="table-subtext">Includes written questions</div>' : ''}
                                </td>
                                <td><span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(statusLabel(r.status))}</span></td>
                                <td style="text-align:right;">
                                    <a href="results.html?attemptId=${encodeURIComponent(r.attemptId)}" class="btn btn-outline btn-sm">View Report</a>
                                </td>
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
        loadResultList();
    });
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
    const pct = Number.isFinite(Number(r.percentage)) ? `${Number(r.percentage).toFixed(1)}%` : '—';
    document.getElementById('page-title').textContent = `Review: ${r.vivaTitle}`;

    detailPanel.innerHTML = `
        <div class="panel">
            <div class="panel-header">
                <div>
                    <h2 class="panel-title">${escapeHtml(r.vivaTitle)}</h2>
                    <p class="panel-subtitle">${escapeHtml(r.subjectName || '')} · Submitted ${escapeHtml(formatDateTime(r.submittedAt))}</p>
                </div>
                <div class="actions-row">
                    <span class="badge ${statusBadgeClass(r.status)}">${escapeHtml(statusLabel(r.status))}</span>
                    <span class="badge badge-info">${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)} (${escapeHtml(pct)})</span>
                </div>
            </div>
            ${r.feedback ? `<div class="alert alert-info" style="margin-bottom:0;"><strong>Teacher Feedback:</strong> ${escapeHtml(r.feedback)}</div>` : ''}
        </div>

        ${(r.items || []).map((item, idx) => `
            <div class="panel">
                <div class="panel-header">
                    <strong>Q${idx + 1}. (${escapeHtml(item.questionType === 'MULTIPLE_CHOICE' ? 'MCQ' : 'Written')})</strong>
                    <span class="badge ${item.marksObtained > 0 ? 'badge-success' : 'badge-muted'}">
                        ${escapeHtml(item.marksObtained)} / ${escapeHtml(item.maxMarks)} marks
                    </span>
                </div>
                <p style="margin-bottom: 12px; color: var(--text-primary);">${escapeHtml(item.questionText)}</p>
                ${item.questionType === 'MULTIPLE_CHOICE' ? `
                    <p style="color: var(--text-secondary);"><strong>Your Answer:</strong> ${escapeHtml(item.selectedOption || 'Not answered')}</p>
                    <p style="color: var(--text-secondary); margin-top: 4px;"><strong>Correct Answer:</strong> ${escapeHtml(item.correctAnswer || '—')}</p>
                ` : `
                    <p style="color: var(--text-secondary);"><strong>Your Answer:</strong> ${escapeHtml(item.answerText || 'Not answered')}</p>
                    ${item.correctAnswer ? `<p style="color: var(--text-secondary); margin-top: 6px;"><strong>Reference Answer:</strong> ${escapeHtml(item.correctAnswer)}</p>` : ''}
                `}
                ${item.explanation ? `<p class="form-hint" style="margin-top: 8px;">Explanation: ${escapeHtml(item.explanation)}</p>` : ''}
            </div>
        `).join('')}
    `;
    refreshIcons();
    renderPaginationBar(container, res.pagination, (nextPage) => {
        currentPage = nextPage;
        loadResultList();
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;
    initAppShell('STUDENT', 'results', profile, 'Test Reports');

    const attemptId = new URLSearchParams(window.location.search).get('attemptId');
    if (attemptId) {
        await loadResultDetail(attemptId);
    } else {
        await loadResultList();
    }
});
