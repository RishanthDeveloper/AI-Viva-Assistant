import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { clearInlineAlert, formatDateTime, initAppShell, showInlineAlert, showToast } from './ui.js';

let currentVivaId = null;

async function loadVivasDropdown(preselectVivaId) {
    const select = document.getElementById('viva-select');
    const container = document.getElementById('attempts-container');
    const res = await apiRequest('/teacher/vivas');

    if (!res.success) {
        showInlineAlert(document.getElementById('results-alert'), 'error', res.message || 'Could not load vivas.');
        container.innerHTML = '';
        return;
    }

    const vivas = res.data || [];
    if (!vivas.length) {
        select.innerHTML = '<option value="">No vivas yet</option>';
        container.innerHTML = '<div class="empty-state">Create and publish a viva first to view submissions.</div>';
        return;
    }

    select.innerHTML = vivas
        .map(v => `<option value="${v.id}">${escapeHtml(v.title)} (${escapeHtml(v.status)})</option>`)
        .join('');

    if (preselectVivaId && vivas.some(v => String(v.id) === String(preselectVivaId))) {
        select.value = String(preselectVivaId);
    }
    currentVivaId = select.value;
    await loadVivaResults(currentVivaId);
}

async function loadVivaResults(vivaId) {
    if (!vivaId) return;
    const container = document.getElementById('attempts-container');
    const alertEl = document.getElementById('results-alert');
    clearInlineAlert(alertEl);
    container.innerHTML = '<div class="loading-state">Loading student attempts…</div>';

    const res = await apiRequest(`/teacher/vivas/${encodeURIComponent(vivaId)}/results`);
    if (!res.success || !res.data) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load results.');
        container.innerHTML = '';
        return;
    }

    const attempts = res.data.attempts || [];
    if (!attempts.length) {
        container.innerHTML = '<div class="empty-state">No students have attempted this viva yet.</div>';
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Student</th>
                        <th>Reg No</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Score</th>
                        <th>Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${attempts.map(a => `
                        <tr>
                            <td data-label="Student">
                                <strong>${escapeHtml(a.studentName)}</strong>
                                <div class="form-hint">${escapeHtml(a.studentEmail)}</div>
                            </td>
                            <td data-label="Reg No">${escapeHtml(a.registerNumber || '—')}</td>
                            <td data-label="Submitted">${escapeHtml(formatDateTime(a.submittedAt))}</td>
                            <td data-label="Status"><span class="badge ${a.status === 'IN_PROGRESS' ? 'badge-warning' : 'badge-success'}">${escapeHtml(a.status)}</span></td>
                            <td data-label="Score">
                                <strong>${escapeHtml(a.score)} / ${escapeHtml(a.totalMarks)}</strong>
                                <span class="form-hint">(${escapeHtml(a.percentage)}%)</span>
                            </td>
                            <td data-label="Action">
                                ${a.status !== 'IN_PROGRESS'
                                    ? `<button type="button" class="btn btn-primary btn-sm open-grade-btn" data-id="${a.attemptId}">Review &amp; Grade</button>`
                                    : '<span class="form-hint">In progress</span>'}
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.open-grade-btn').forEach(btn => {
        btn.addEventListener('click', () => openAttemptGrading(Number(btn.dataset.id)));
    });
}

async function openAttemptGrading(attemptId) {
    const panel = document.getElementById('grading-panel');
    panel.hidden = false;
    panel.innerHTML = '<div class="loading-state">Loading submission…</div>';
    panel.scrollIntoView({ behavior: 'smooth' });

    const res = await apiRequest(`/teacher/attempts/${encodeURIComponent(attemptId)}`);
    if (!res.success || !res.data) {
        panel.innerHTML = `<div class="alert alert-error">${escapeHtml(res.message || 'Could not load attempt.')}</div>`;
        return;
    }

    const r = res.data;
    panel.innerHTML = `
        <div class="panel-header">
            <div>
                <h2>Grading: ${escapeHtml(r.studentName)} ${r.studentRegisterNumber ? `(${escapeHtml(r.studentRegisterNumber)})` : ''}</h2>
                <p class="form-hint">${escapeHtml(r.vivaTitle)} · Score: ${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)} (${escapeHtml(r.percentage)}%)</p>
            </div>
            <button type="button" id="close-grading-btn" class="btn btn-secondary btn-sm">Close</button>
        </div>

        <div id="grade-alert" class="alert" hidden></div>

        <form id="grade-form" novalidate>
            ${(r.items || []).map((item, idx) => `
                <div class="panel" style="background: #F9FAFB;">
                    <div class="panel-header">
                        <strong>Q${idx + 1}. (${escapeHtml(item.questionType)})</strong>
                        <span class="badge badge-info">Max ${escapeHtml(item.maxMarks)} marks</span>
                    </div>
                    <p style="margin-bottom: 10px;">${escapeHtml(item.questionText)}</p>
                    ${item.questionType === 'MULTIPLE_CHOICE' ? `
                        <p><strong>Selected:</strong> ${escapeHtml(item.selectedOption || 'None')} · <strong>Correct:</strong> ${escapeHtml(item.correctAnswer)}</p>
                    ` : `
                        <p><strong>Student Answer:</strong></p>
                        <div class="alert alert-info" style="white-space: pre-wrap;">${escapeHtml(item.answerText || 'No answer provided')}</div>
                    `}
                    <div class="form-group" style="max-width: 220px; margin-top: 10px; margin-bottom: 0;">
                        <label for="grade_q_${item.questionId}">Marks Awarded (0 – ${escapeHtml(item.maxMarks)})</label>
                        <input type="number" step="0.5" min="0" max="${escapeHtml(item.maxMarks)}"
                               class="form-control grade-input"
                               data-qid="${item.questionId}"
                               id="grade_q_${item.questionId}"
                               value="${escapeHtml(item.marksObtained)}">
                    </div>
                </div>
            `).join('')}

            <div class="form-group">
                <label for="grade-feedback">Feedback for Student</label>
                <textarea id="grade-feedback" class="form-control" maxlength="2000">${escapeHtml(r.feedback || '')}</textarea>
            </div>

            <button type="submit" id="save-grade-btn" class="btn btn-success">Save Grades &amp; Feedback</button>
        </form>
    `;

    document.getElementById('close-grading-btn').addEventListener('click', () => {
        panel.hidden = true;
    });

    document.getElementById('grade-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const gradeAlert = document.getElementById('grade-alert');
        const grades = Array.from(panel.querySelectorAll('.grade-input')).map(input => ({
            questionId: Number(input.dataset.qid),
            marksObtained: Number(input.value)
        }));

        const btn = document.getElementById('save-grade-btn');
        btn.disabled = true;
        btn.textContent = 'Saving…';

        const saveRes = await apiRequest(`/teacher/attempts/${attemptId}/grade`, 'PUT', {
            feedback: document.getElementById('grade-feedback').value.trim() || null,
            grades
        });

        btn.disabled = false;
        btn.textContent = 'Save Grades & Feedback';

        if (saveRes.success) {
            showToast('success', 'Grades saved');
            await loadVivaResults(currentVivaId);
            await openAttemptGrading(attemptId);
        } else {
            showInlineAlert(gradeAlert, 'error', saveRes.message || 'Could not save grades.');
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;
    initAppShell('TEACHER', 'results', profile);

    const params = new URLSearchParams(window.location.search);
    const vivaId = params.get('vivaId');
    const attemptId = params.get('attemptId');

    await loadVivasDropdown(vivaId);
    if (attemptId) {
        await openAttemptGrading(attemptId);
    }

    document.getElementById('viva-select').addEventListener('change', async (e) => {
        currentVivaId = e.target.value;
        document.getElementById('grading-panel').hidden = true;
        await loadVivaResults(currentVivaId);
    });
});
