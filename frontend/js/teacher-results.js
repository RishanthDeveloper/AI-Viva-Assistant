import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import {
    clearInlineAlert,
    formatDateTime,
    initAppShell,
    refreshIcons,
    showInlineAlert,
    showToast
} from './ui.js';

let allVivas = [];
let currentVivaId = null;
let currentVivaData = null;
let allAttempts = [];

function renderAttemptsSkeleton() {
    const container = document.getElementById('attempts-container');
    if (!container) return;
    container.innerHTML = `
        <div class="skeleton-row">
            <span class="skeleton skeleton-line" style="width:28%;"></span>
            <span class="skeleton skeleton-line" style="width:16%;"></span>
            <span class="skeleton skeleton-line" style="width:14%;"></span>
            <span class="skeleton" style="width:110px;height:32px;"></span>
        </div>
        <div class="skeleton-row">
            <span class="skeleton skeleton-line" style="width:34%;"></span>
            <span class="skeleton skeleton-line" style="width:16%;"></span>
            <span class="skeleton skeleton-line" style="width:14%;"></span>
            <span class="skeleton" style="width:110px;height:32px;"></span>
        </div>
    `;
}

function populateVivaDropdown(preselectVivaId = null) {
    const select = document.getElementById('viva-select');
    const includeOther = document.getElementById('include-other-vivas');
    if (!select) return;

    if (preselectVivaId) {
        const pre = allVivas.find(v => String(v.id) === String(preselectVivaId));
        if (pre && pre.status !== 'PUBLISHED' && includeOther) {
            includeOther.checked = true;
        }
    }

    const showAll = Boolean(includeOther?.checked);
    const published = allVivas.filter(v => v.status === 'PUBLISHED');
    const drafts = showAll ? allVivas.filter(v => v.status === 'DRAFT') : [];
    const cancelled = showAll ? allVivas.filter(v => v.status === 'CANCELLED') : [];

    const groups = [];
    if (published.length) {
        groups.push(`<optgroup label="Published">${published.map(v => `<option value="${v.id}">${escapeHtml(v.title)}</option>`).join('')}</optgroup>`);
    }
    if (drafts.length) {
        groups.push(`<optgroup label="Draft">${drafts.map(v => `<option value="${v.id}">${escapeHtml(v.title)} (DRAFT)</option>`).join('')}</optgroup>`);
    }
    if (cancelled.length) {
        groups.push(`<optgroup label="Cancelled">${cancelled.map(v => `<option value="${v.id}">${escapeHtml(v.title)} (CANCELLED)</option>`).join('')}</optgroup>`);
    }

    if (!groups.length) {
        select.innerHTML = '<option value="">No published vivas</option>';
        currentVivaId = null;
        return;
    }

    select.innerHTML = groups.join('');

    const visibleIds = new Set([...published, ...drafts, ...cancelled].map(v => String(v.id)));
    if (preselectVivaId && visibleIds.has(String(preselectVivaId))) {
        select.value = String(preselectVivaId);
    } else if (currentVivaId && visibleIds.has(String(currentVivaId))) {
        select.value = String(currentVivaId);
    }
    currentVivaId = select.value || null;
}

async function loadVivasDropdown(preselectVivaId) {
    const container = document.getElementById('attempts-container');
    const res = await apiRequest('/teacher/vivas?size=100');

    if (!res.success) {
        showInlineAlert(document.getElementById('results-alert'), 'error', res.message || 'Could not load vivas.');
        container.innerHTML = '';
        return;
    }

    allVivas = res.data || [];
    if (!allVivas.length) {
        document.getElementById('viva-select').innerHTML = '<option value="">No vivas yet</option>';
        document.getElementById('results-summary-strip').hidden = true;
        document.getElementById('export-csv-btn').disabled = true;
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true"><i data-lucide="clipboard-x"></i></span>
                <h3>No vivas created yet</h3>
                <p>Create and publish a viva first to view student submissions.</p>
                <a href="vivas.html" class="btn btn-primary btn-sm">Go to My Vivas</a>
            </div>
        `;
        refreshIcons();
        return;
    }

    populateVivaDropdown(preselectVivaId);
    if (!currentVivaId) {
        document.getElementById('results-summary-strip').hidden = true;
        document.getElementById('export-csv-btn').disabled = true;
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true"><i data-lucide="eye-off"></i></span>
                <h3>No published vivas</h3>
                <p>Publish a viva or check "Include Draft &amp; Cancelled vivas" above.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    await loadVivaResults(currentVivaId);
}

function updateSummaryStrip() {
    const strip = document.getElementById('results-summary-strip');
    if (!strip) return;

    if (!allAttempts.length) {
        strip.hidden = true;
        return;
    }
    strip.hidden = false;

    const finished = allAttempts.filter(a => a.status !== 'IN_PROGRESS');
    const percentages = finished.map(a => Number(a.percentage)).filter(Number.isFinite);
    const avg = percentages.length ? (percentages.reduce((s, x) => s + x, 0) / percentages.length).toFixed(1) + '%' : '—';
    const high = percentages.length ? Math.max(...percentages).toFixed(1) + '%' : '—';
    const low = percentages.length ? Math.min(...percentages).toFixed(1) + '%' : '—';
    const pendingCount = currentVivaData?.hasTextQuestions
        ? finished.filter(a => !a.feedback && Number(a.score) >= 0).length
        : 0;

    document.getElementById('sum-attempts').textContent = String(allAttempts.length);
    document.getElementById('sum-average').textContent = avg;
    document.getElementById('sum-highest').textContent = high;
    document.getElementById('sum-lowest').textContent = low;
    document.getElementById('sum-pending').textContent = String(pendingCount);
}

function getFilteredAttempts() {
    const query = (document.getElementById('search-student-input')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('filter-status-select')?.value || '';

    return allAttempts.filter(a => {
        if (statusFilter && a.status !== statusFilter) return false;
        if (query) {
            const hay = `${a.studentName || ''} ${a.registerNumber || ''} ${a.studentEmail || ''}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }
        return true;
    });
}

function buildAttemptRowHtml(a) {
    const pct = Number.isFinite(Number(a.percentage)) ? `${Number(a.percentage).toFixed(1)}%` : '—';
    const badgeCls = a.status === 'IN_PROGRESS' ? 'badge-warning' : 'badge-success';
    return `
        <tr data-attempt-id="${a.attemptId}">
            <td>
                <div class="table-primary-text">${escapeHtml(a.studentName)}</div>
                <div class="table-subtext">${escapeHtml(a.studentEmail)}</div>
            </td>
            <td>${escapeHtml(a.registerNumber || '—')}</td>
            <td>${escapeHtml(formatDateTime(a.submittedAt))}</td>
            <td><span class="badge ${badgeCls}">${escapeHtml(a.status)}</span></td>
            <td>
                <span class="table-primary-text">${escapeHtml(a.score)} / ${escapeHtml(a.totalMarks)}</span>
                <span class="table-subtext"> (${escapeHtml(pct)})</span>
            </td>
            <td style="text-align:right;">
                ${a.status !== 'IN_PROGRESS'
                    ? `<button type="button" class="btn btn-primary btn-sm open-grade-btn" data-id="${a.attemptId}">Review &amp; Grade</button>`
                    : '<span class="table-subtext">In progress</span>'}
            </td>
        </tr>
    `;
}

function renderAttemptsTable() {
    const container = document.getElementById('attempts-container');
    const exportBtn = document.getElementById('export-csv-btn');

    if (!allAttempts.length) {
        if (exportBtn) exportBtn.disabled = true;
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true"><i data-lucide="users"></i></span>
                <h3>No attempts yet</h3>
                <p>No students have attempted this viva yet.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    if (exportBtn) exportBtn.disabled = false;
    const filtered = getFilteredAttempts();
    if (!filtered.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true"><i data-lucide="search-x"></i></span>
                <h3>No matching attempts</h3>
                <p>Try clearing your student search or status filter.</p>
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
                        <th>Reg No</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Score</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map(buildAttemptRowHtml).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.open-grade-btn').forEach(btn => {
        btn.addEventListener('click', () => openAttemptGrading(Number(btn.dataset.id)));
    });
    refreshIcons();
}

async function loadVivaResults(vivaId) {
    if (!vivaId) return;
    const alertEl = document.getElementById('results-alert');
    clearInlineAlert(alertEl);
    renderAttemptsSkeleton();

    const res = await apiRequest(`/teacher/vivas/${encodeURIComponent(vivaId)}/results?size=200`);
    if (!res.success || !res.data) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load results.');
        document.getElementById('attempts-container').innerHTML = '';
        document.getElementById('results-summary-strip').hidden = true;
        document.getElementById('export-csv-btn').disabled = true;
        return;
    }

    currentVivaData = res.data;
    allAttempts = res.data.attempts || [];
    updateSummaryStrip();
    renderAttemptsTable();
}

function updateAttemptRowInPlace(updatedReview) {
    const idx = allAttempts.findIndex(a => String(a.attemptId) === String(updatedReview.attemptId));
    if (idx !== -1) {
        allAttempts[idx] = {
            ...allAttempts[idx],
            score: updatedReview.score,
            totalMarks: updatedReview.totalMarks,
            percentage: updatedReview.percentage,
            feedback: updatedReview.feedback,
            status: updatedReview.status
        };
    }

    const rowEl = document.querySelector(`tr[data-attempt-id="${updatedReview.attemptId}"]`);
    if (rowEl && idx !== -1) {
        rowEl.outerHTML = buildAttemptRowHtml(allAttempts[idx]);
        const newRow = document.querySelector(`tr[data-attempt-id="${updatedReview.attemptId}"]`);
        newRow?.querySelector('.open-grade-btn')?.addEventListener('click', () => openAttemptGrading(Number(updatedReview.attemptId)));
    }
    updateSummaryStrip();
}

function csvSafeCell(value) {
    let str = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
}

function exportCsv() {
    if (!allAttempts.length) return;
    const headers = ['Student Name', 'Email', 'Register Number', 'Status', 'Score', 'Total Marks', 'Percentage', 'Submitted At', 'Feedback'];
    const rows = getFilteredAttempts().map(a => [
        csvSafeCell(a.studentName),
        csvSafeCell(a.studentEmail),
        csvSafeCell(a.registerNumber),
        csvSafeCell(a.status),
        csvSafeCell(a.score),
        csvSafeCell(a.totalMarks),
        csvSafeCell(a.percentage),
        csvSafeCell(a.submittedAt || ''),
        csvSafeCell(a.feedback || '')
    ].join(','));

    const csv = [headers.map(csvSafeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const titleSlug = String(currentVivaData?.vivaTitle || 'viva_results')
        .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    a.href = url;
    a.download = `${titleSlug || 'viva_results'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('success', 'CSV exported');
}

function validateGradeInputs(panel) {
    const inputs = Array.from(panel.querySelectorAll('.grade-input'));
    const saveBtn = document.getElementById('save-grade-btn');
    let allValid = true;

    inputs.forEach(input => {
        const errEl = document.getElementById(`err_${input.id}`);
        const raw = input.value.trim();
        const max = Number(input.dataset.max);
        let msg = '';

        if (raw === '') {
            msg = 'Marks cannot be empty.';
        } else {
            const num = Number(raw);
            if (!Number.isFinite(num)) {
                msg = 'Enter a valid number.';
            } else if (num < 0 || num > max) {
                msg = `Marks must be between 0 and ${max}.`;
            }
        }

        if (msg) {
            allValid = false;
            input.classList.add('is-invalid');
            if (errEl) {
                errEl.textContent = msg;
                errEl.hidden = false;
            }
        } else {
            input.classList.remove('is-invalid');
            if (errEl) {
                errEl.textContent = '';
                errEl.hidden = true;
            }
        }
    });

    if (saveBtn) saveBtn.disabled = !allValid;
    return allValid;
}

async function openAttemptGrading(attemptId, keepScroll = false) {
    const scrollY = window.scrollY;
    const panel = document.getElementById('grading-panel');
    panel.hidden = false;
    panel.innerHTML = '<div class="loading-state">Loading submission…</div>';
    if (!keepScroll) {
        panel.scrollIntoView({ behavior: 'smooth' });
    }

    const res = await apiRequest(`/teacher/attempts/${encodeURIComponent(attemptId)}`);
    if (!res.success || !res.data) {
        panel.innerHTML = `<div class="alert alert-error">${escapeHtml(res.message || 'Could not load attempt.')}</div>`;
        return;
    }

    const r = res.data;
    const pct = Number.isFinite(Number(r.percentage)) ? `${Number(r.percentage).toFixed(1)}%` : '—';
    panel.innerHTML = `
        <div class="panel-header">
            <div>
                <h2 class="panel-title">Grading: ${escapeHtml(r.studentName)} ${r.studentRegisterNumber ? `(${escapeHtml(r.studentRegisterNumber)})` : ''}</h2>
                <p class="panel-subtitle">${escapeHtml(r.vivaTitle)} · Score: ${escapeHtml(r.score)} / ${escapeHtml(r.totalMarks)} (${escapeHtml(pct)})</p>
            </div>
            <button type="button" id="close-grading-btn" class="btn btn-secondary btn-sm">Close</button>
        </div>

        <div id="grade-alert" class="alert" hidden></div>

        <form id="grade-form" novalidate>
            ${(r.items || []).map((item, idx) => `
                <div class="grading-question-card">
                    <div class="panel-header" style="margin-bottom: 10px;">
                        <strong>Q${idx + 1}. (${escapeHtml(item.questionType === 'MULTIPLE_CHOICE' ? 'MCQ' : 'Written')})</strong>
                        <span class="badge badge-info">Max ${escapeHtml(item.maxMarks)} marks</span>
                    </div>
                    <p style="margin-bottom: 10px; color: var(--text-primary);">${escapeHtml(item.questionText)}</p>
                    ${item.questionType === 'MULTIPLE_CHOICE' ? `
                        <p style="color: var(--text-secondary);"><strong>Selected:</strong> ${escapeHtml(item.selectedOption || 'None')} · <strong>Correct:</strong> ${escapeHtml(item.correctAnswer)}</p>
                    ` : `
                        <p style="color: var(--text-secondary); margin-bottom: 6px;"><strong>Student Answer:</strong></p>
                        <div class="alert alert-info" style="white-space: pre-wrap;">${escapeHtml(item.answerText || 'No answer provided')}</div>
                    `}
                    <div class="form-group" style="max-width: 240px; margin-top: 10px; margin-bottom: 0;">
                        <label for="grade_q_${item.questionId}">Marks Awarded (0 – ${escapeHtml(item.maxMarks)})</label>
                        <input type="number" step="0.5" min="0" max="${escapeHtml(item.maxMarks)}"
                               class="form-control grade-input"
                               data-qid="${item.questionId}"
                               data-max="${item.maxMarks}"
                               id="grade_q_${item.questionId}"
                               value="${escapeHtml(item.marksObtained)}">
                        <div class="field-error" id="err_grade_q_${item.questionId}" hidden></div>
                    </div>
                </div>
            `).join('')}

            <div class="form-group">
                <label for="grade-feedback">Feedback for Student</label>
                <textarea id="grade-feedback" class="form-control" maxlength="2000">${escapeHtml(r.feedback || '')}</textarea>
            </div>

            <button type="submit" id="save-grade-btn" class="btn btn-success">
                <i data-lucide="check" aria-hidden="true"></i>
                <span>Save Grades &amp; Feedback</span>
            </button>
        </form>
    `;

    refreshIcons();
    if (keepScroll) {
        window.scrollTo({ top: scrollY });
    }

    panel.querySelectorAll('.grade-input').forEach(input => {
        input.addEventListener('input', () => validateGradeInputs(panel));
        input.addEventListener('blur', () => {
            const raw = input.value.trim();
            const max = Number(input.dataset.max);
            if (raw !== '' && Number.isFinite(Number(raw))) {
                const clamped = Math.min(max, Math.max(0, Number(raw)));
                input.value = String(clamped);
            }
            validateGradeInputs(panel);
        });
    });

    validateGradeInputs(panel);

    document.getElementById('close-grading-btn').addEventListener('click', () => {
        panel.hidden = true;
    });

    document.getElementById('grade-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!validateGradeInputs(panel)) return;

        const gradeAlert = document.getElementById('grade-alert');
        clearInlineAlert(gradeAlert);
        const grades = Array.from(panel.querySelectorAll('.grade-input')).map(input => ({
            questionId: Number(input.dataset.qid),
            marksObtained: Number(input.value.trim())
        }));

        const btn = document.getElementById('save-grade-btn');
        btn.disabled = true;
        btn.textContent = 'Saving…';

        const saveRes = await apiRequest(`/teacher/attempts/${attemptId}/grade`, 'PUT', {
            feedback: document.getElementById('grade-feedback').value.trim() || null,
            grades
        });

        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="check" aria-hidden="true"></i><span>Save Grades &amp; Feedback</span>';
        refreshIcons();

        if (saveRes.success && saveRes.data) {
            showToast('success', 'Grades saved');
            updateAttemptRowInPlace(saveRes.data);
            await openAttemptGrading(attemptId, true);
        } else {
            showInlineAlert(gradeAlert, 'error', saveRes.message || 'Could not save grades.');
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;
    initAppShell('TEACHER', 'results', profile, 'Reports');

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

    document.getElementById('include-other-vivas').addEventListener('change', async () => {
        populateVivaDropdown(null);
        document.getElementById('grading-panel').hidden = true;
        if (currentVivaId) {
            await loadVivaResults(currentVivaId);
        } else {
            allAttempts = [];
            updateSummaryStrip();
            renderAttemptsTable();
        }
    });

    document.getElementById('search-student-input').addEventListener('input', renderAttemptsTable);
    document.getElementById('filter-status-select').addEventListener('change', renderAttemptsTable);
    document.getElementById('export-csv-btn').addEventListener('click', exportCsv);
});
