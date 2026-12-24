import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import {
    clearInlineAlert,
    formatDateTime,
    fromDatetimeLocalValue,
    initAppShell,
    renderPaginationBar,
    showConfirmDialog,
    showInlineAlert,
    showToast,
    toDatetimeLocalValue
} from './ui.js';

let subjects = [];
let allQuestions = [];
let vivas = [];
let questionsEditable = true;
let currentPage = 0;

const STATUS_BADGE = {
    DRAFT: 'badge-warning',
    PUBLISHED: 'badge-success',
    CANCELLED: 'badge-danger'
};

function renderSubjectSelect(selectedId = '') {
    const sel = document.getElementById('v-subject');
    const notice = document.getElementById('no-subjects-notice');
    if (!sel) return;

    const opts = subjects
        .map(s => `<option value="${s.id}">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`)
        .join('');
    sel.innerHTML = `<option value="">Select subject</option>${opts}`;

    if (selectedId && subjects.some(s => String(s.id) === String(selectedId))) {
        sel.value = String(selectedId);
    } else {
        sel.value = '';
    }

    if (notice) {
        notice.hidden = subjects.length > 0;
    }
}

function renderSubjectsList() {
    const container = document.getElementById('subjects-list-container');
    if (!container) return;

    if (!subjects.length) {
        container.innerHTML = '<div class="empty-state">No subjects yet. Add your first subject above (or run <code>supabase/seed.sql</code>).</div>';
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Code</th>
                        <th>Subject Name</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${subjects.map(s => `
                        <tr>
                            <td data-label="Code"><strong>${escapeHtml(s.code)}</strong></td>
                            <td data-label="Subject Name">${escapeHtml(s.name)}</td>
                            <td data-label="Action" style="text-align:right;">
                                <button type="button" class="btn btn-danger btn-sm delete-subject-btn" data-id="${s.id}">Delete</button>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.delete-subject-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const confirmed = await showConfirmDialog({
                title: 'Delete Subject',
                message: 'Delete this subject? Subjects already used by questions or vivas cannot be deleted.',
                confirmLabel: 'Delete Subject'
            });
            if (!confirmed) return;
            const alertEl = document.getElementById('subjects-alert');
            clearInlineAlert(alertEl);
            const res = await apiRequest(`/teacher/subjects/${btn.dataset.id}`, 'DELETE');
            if (res.success) {
                showToast('success', 'Subject deleted');
                await loadPrereqs();
            } else {
                showInlineAlert(alertEl, 'error', res.message || 'Could not delete subject.');
            }
        });
    });
}

async function loadPrereqs() {
    const subjectsAlert = document.getElementById('subjects-alert');
    const [subRes, qRes] = await Promise.all([
        apiRequest('/teacher/subjects'),
        apiRequest('/teacher/questions')
    ]);

    if (!subRes.success && subjectsAlert) {
        showInlineAlert(subjectsAlert, 'error', subRes.message || 'Could not load subjects.');
    }
    subjects = subRes.success ? (subRes.data || []) : [];
    allQuestions = qRes.success ? (qRes.data || []) : [];

    const currentVal = document.getElementById('v-subject')?.value || '';
    renderSubjectSelect(currentVal);
    renderSubjectsList();
}

function renderQuestionChecklist(selectedIds = [], editable = true) {
    questionsEditable = editable;
    document.getElementById('questions-locked-note').hidden = editable;
    const box = document.getElementById('v-questions-checklist');

    if (!allQuestions.length) {
        box.innerHTML = '<p class="form-hint" style="margin: 0;">No questions in your bank yet. <a href="questions.html">Add questions</a> first, or save the viva as a draft.</p>';
        return;
    }

    const selectedSet = new Set(selectedIds);
    box.innerHTML = allQuestions.map(q => `
        <label class="checklist-item">
            <input type="checkbox" name="v_q" value="${q.id}" ${selectedSet.has(q.id) ? 'checked' : ''} ${editable ? '' : 'disabled'}>
            <div>
                <div><strong>${escapeHtml(q.questionText)}</strong></div>
                <div class="form-hint">${escapeHtml(q.subjectCode)} · ${escapeHtml(q.questionType)} · ${escapeHtml(q.marks)} marks</div>
            </div>
        </label>
    `).join('');
}

async function openModal(vivaId = null) {
    clearInlineAlert(document.getElementById('viva-modal-alert'));
    document.getElementById('viva-modal-title').textContent = vivaId ? 'Edit Viva' : 'Create Viva';

    if (!vivaId) {
        document.getElementById('v-id').value = '';
        document.getElementById('v-title').value = '';
        renderSubjectSelect('');
        document.getElementById('v-difficulty').value = 'MEDIUM';
        document.getElementById('v-start').value = '';
        document.getElementById('v-end').value = '';
        document.getElementById('v-duration').value = 30;
        document.getElementById('v-description').value = '';
        document.getElementById('v-instructions').value = '';
        renderQuestionChecklist([], true);
        document.getElementById('viva-modal').classList.add('open');
        return;
    }

    const res = await apiRequest(`/teacher/vivas/${vivaId}`);
    if (!res.success || !res.data) {
        showToast('error', res.message || 'Could not load viva details');
        return;
    }
    const v = res.data;
    document.getElementById('v-id').value = v.id;
    document.getElementById('v-title').value = v.title || '';
    renderSubjectSelect(v.subjectId || '');
    document.getElementById('v-difficulty').value = v.difficulty || 'MEDIUM';
    document.getElementById('v-start').value = toDatetimeLocalValue(v.startTime);
    document.getElementById('v-end').value = toDatetimeLocalValue(v.endTime);
    document.getElementById('v-duration').value = v.durationMinutes || 30;
    document.getElementById('v-description').value = v.description || '';
    document.getElementById('v-instructions').value = v.instructions || '';
    const attachedIds = (v.questions || []).map(q => q.id);
    renderQuestionChecklist(attachedIds, v.questionsEditable !== false);
    document.getElementById('viva-modal').classList.add('open');
}

function closeModal() {
    document.getElementById('viva-modal').classList.remove('open');
}

async function loadVivas() {
    const container = document.getElementById('vivas-container');
    const alertEl = document.getElementById('vivas-alert');
    clearInlineAlert(alertEl);
    container.innerHTML = '<div class="loading-state">Loading vivas…</div>';

    const res = await apiRequest(`/teacher/vivas?page=${currentPage}&size=20`);
    if (!res.success) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load vivas.');
        container.innerHTML = '';
        return;
    }

    vivas = res.data || [];
    if (!vivas.length) {
        container.innerHTML = '<div class="empty-state">No vivas created yet. Click "+ Create Viva" to get started.</div>';
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Title</th>
                        <th>Subject</th>
                        <th>Window</th>
                        <th>Questions / Attempts</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${vivas.map(v => `
                        <tr>
                            <td data-label="Title">
                                <strong>${escapeHtml(v.title)}</strong>
                                <div class="form-hint">${escapeHtml(v.durationMinutes)} min · ${escapeHtml(v.difficulty)}</div>
                            </td>
                            <td data-label="Subject">${escapeHtml(v.subjectCode)} · ${escapeHtml(v.subjectName)}</td>
                            <td data-label="Window">
                                <div>Start: ${escapeHtml(formatDateTime(v.startTime))}</div>
                                <div>End: ${escapeHtml(formatDateTime(v.endTime))}</div>
                            </td>
                            <td data-label="Stats">${escapeHtml(v.questionCount)} Qs · ${escapeHtml(v.attemptCount)} attempts</td>
                            <td data-label="Status"><span class="badge ${STATUS_BADGE[v.status] || 'badge-muted'}">${escapeHtml(v.status)}</span></td>
                            <td data-label="Actions">
                                <div class="actions-row">
                                    ${v.status !== 'CANCELLED' ? `<button type="button" class="btn btn-secondary btn-sm edit-v-btn" data-id="${v.id}">Edit</button>` : ''}
                                    ${v.status === 'DRAFT' ? `<button type="button" class="btn btn-success btn-sm pub-v-btn" data-id="${v.id}">Publish</button>` : ''}
                                    ${v.status !== 'CANCELLED' ? `<button type="button" class="btn btn-danger btn-sm cancel-v-btn" data-id="${v.id}">Cancel</button>` : ''}
                                    <a href="results.html?vivaId=${encodeURIComponent(v.id)}" class="btn btn-outline btn-sm">Results</a>
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.edit-v-btn').forEach(btn => {
        btn.addEventListener('click', () => openModal(Number(btn.dataset.id)));
    });

    container.querySelectorAll('.pub-v-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const resPub = await apiRequest(`/teacher/vivas/${btn.dataset.id}/publish`, 'POST');
            if (resPub.success) {
                showToast('success', 'Viva published');
                await loadVivas();
            } else {
                showInlineAlert(alertEl, 'error', resPub.message || 'Could not publish viva.');
            }
        });
    });

    container.querySelectorAll('.cancel-v-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const confirmed = await showConfirmDialog({
                title: 'Cancel Viva',
                message: 'Cancel this viva? Students will no longer be able to start it.',
                confirmLabel: 'Cancel Viva'
            });
            if (!confirmed) return;
            const resCancel = await apiRequest(`/teacher/vivas/${btn.dataset.id}/cancel`, 'POST');
            if (resCancel.success) {
                showToast('success', 'Viva cancelled');
                await loadVivas();
            } else {
                showInlineAlert(alertEl, 'error', resCancel.message || 'Could not cancel viva.');
            }
        });
    });

    renderPaginationBar(container, res.pagination, (nextPage) => {
        currentPage = nextPage;
        loadVivas();
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;
    initAppShell('TEACHER', 'vivas', profile);

    await loadPrereqs();
    await loadVivas();

    document.getElementById('new-viva-btn').addEventListener('click', () => openModal(null));
    document.getElementById('close-viva-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-viva-btn').addEventListener('click', closeModal);

    document.getElementById('go-manage-subjects-btn')?.addEventListener('click', () => {
        closeModal();
        document.getElementById('manage-subjects-panel')?.scrollIntoView({ behavior: 'smooth' });
        document.getElementById('s-name')?.focus();
    });

    document.getElementById('subject-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById('subjects-alert');
        clearInlineAlert(alertEl);

        const name = document.getElementById('s-name').value.trim();
        const code = document.getElementById('s-code').value.trim();
        if (!name || !code) {
            showInlineAlert(alertEl, 'error', 'Both subject name and code are required.');
            return;
        }

        const btn = document.getElementById('add-subject-btn');
        btn.disabled = true;
        btn.textContent = 'Adding…';

        const res = await apiRequest('/teacher/subjects', 'POST', { name, code });
        btn.disabled = false;
        btn.textContent = 'Add Subject';

        if (res.success) {
            document.getElementById('subject-form').reset();
            showToast('success', 'Subject added');
            await loadPrereqs();
        } else {
            showInlineAlert(alertEl, 'error', res.message || 'Could not add subject.');
        }
    });

    document.getElementById('viva-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const modalAlert = document.getElementById('viva-modal-alert');
        clearInlineAlert(modalAlert);
        const id = document.getElementById('v-id').value;
        const title = document.getElementById('v-title').value.trim();
        const subjectIdRaw = document.getElementById('v-subject').value;

        if (!title) {
            showInlineAlert(modalAlert, 'error', 'Title is required.');
            return;
        }
        if (!subjectIdRaw) {
            showInlineAlert(modalAlert, 'error', 'Please select a subject.');
            return;
        }

        const checkedIds = Array.from(document.querySelectorAll('input[name="v_q"]:checked'))
            .map(el => Number(el.value));

        const payload = {
            title,
            subjectId: Number(subjectIdRaw),
            difficulty: document.getElementById('v-difficulty').value,
            startTime: fromDatetimeLocalValue(document.getElementById('v-start').value),
            endTime: fromDatetimeLocalValue(document.getElementById('v-end').value),
            durationMinutes: Number(document.getElementById('v-duration').value),
            description: document.getElementById('v-description').value.trim() || null,
            instructions: document.getElementById('v-instructions').value.trim() || null
        };

        if (!id || questionsEditable) {
            payload.questionIds = checkedIds;
        }

        const btn = document.getElementById('save-viva-btn');
        btn.disabled = true;
        btn.textContent = 'Saving…';

        const res = id
            ? await apiRequest(`/teacher/vivas/${id}`, 'PUT', payload)
            : await apiRequest('/teacher/vivas', 'POST', payload);

        btn.disabled = false;
        btn.textContent = 'Save Viva';

        if (res.success) {
            closeModal();
            showToast('success', id ? 'Viva updated' : 'Viva created');
            await loadVivas();
        } else {
            showInlineAlert(modalAlert, 'error', res.message || 'Could not save viva.');
        }
    });
});
