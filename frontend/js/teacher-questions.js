import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { clearInlineAlert, initAppShell, showInlineAlert, showToast } from './ui.js';

let subjects = [];
let questions = [];

function toggleTypeFields() {
    const type = document.getElementById('q-type').value;
    document.getElementById('mcq-options-group').hidden = type !== 'MULTIPLE_CHOICE';
    document.getElementById('text-answer-group').hidden = type !== 'TEXT';
}

function openModal(question = null) {
    clearInlineAlert(document.getElementById('modal-alert'));
    document.getElementById('question-modal-title').textContent = question ? 'Edit Question' : 'New Question';
    document.getElementById('q-id').value = question ? question.id : '';
    document.getElementById('q-subject').value = question ? question.subjectId : (subjects[0]?.id || '');
    document.getElementById('q-type').value = question ? question.questionType : 'MULTIPLE_CHOICE';
    document.getElementById('q-difficulty').value = question ? question.difficulty : 'MEDIUM';
    document.getElementById('q-marks').value = question ? question.marks : 1;
    document.getElementById('q-text').value = question ? question.questionText : '';
    document.getElementById('q-opt-a').value = question?.optionA || '';
    document.getElementById('q-opt-b').value = question?.optionB || '';
    document.getElementById('q-opt-c').value = question?.optionC || '';
    document.getElementById('q-opt-d').value = question?.optionD || '';
    document.getElementById('q-correct-mcq').value = question?.questionType === 'MULTIPLE_CHOICE' ? (question.correctAnswer || 'A') : 'A';
    document.getElementById('q-correct-text').value = question?.questionType === 'TEXT' ? (question.correctAnswer || '') : '';
    document.getElementById('q-explanation').value = question?.explanation || '';
    toggleTypeFields();
    document.getElementById('question-modal').classList.add('open');
}

function closeModal() {
    document.getElementById('question-modal').classList.remove('open');
}

async function loadSubjects() {
    const res = await apiRequest('/teacher/subjects');
    if (!res.success) return;
    subjects = res.data || [];

    const filterSel = document.getElementById('filter-subject');
    const modalSel = document.getElementById('q-subject');
    const opts = subjects.map(s => `<option value="${s.id}">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('');
    filterSel.innerHTML = `<option value="">All Subjects</option>${opts}`;
    modalSel.innerHTML = opts;
}

async function loadQuestions() {
    const container = document.getElementById('questions-container');
    const alertEl = document.getElementById('questions-alert');
    clearInlineAlert(alertEl);
    container.innerHTML = '<div class="loading-state">Loading questions…</div>';

    const subjectId = document.getElementById('filter-subject').value;
    const endpoint = subjectId ? `/teacher/questions?subjectId=${encodeURIComponent(subjectId)}` : '/teacher/questions';
    const res = await apiRequest(endpoint);

    if (!res.success) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load questions.');
        container.innerHTML = '';
        return;
    }

    questions = res.data || [];
    if (!questions.length) {
        container.innerHTML = '<div class="empty-state">No questions found. Click "+ New Question" to add one.</div>';
        return;
    }

    container.innerHTML = `
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Question</th>
                        <th>Subject</th>
                        <th>Type</th>
                        <th>Marks &amp; Diff</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    ${questions.map(q => `
                        <tr>
                            <td data-label="Question">
                                <strong>${escapeHtml(q.questionText)}</strong>
                                ${q.questionType === 'MULTIPLE_CHOICE'
                                    ? `<div class="form-hint">Answer: ${escapeHtml(q.correctAnswer)}</div>`
                                    : ''}
                            </td>
                            <td data-label="Subject">${escapeHtml(q.subjectCode)} · ${escapeHtml(q.subjectName)}</td>
                            <td data-label="Type"><span class="badge badge-info">${escapeHtml(q.questionType)}</span></td>
                            <td data-label="Marks">${escapeHtml(q.marks)} marks · ${escapeHtml(q.difficulty)}</td>
                            <td data-label="Actions">
                                <div class="actions-row">
                                    <button type="button" class="btn btn-secondary btn-sm edit-q-btn" data-id="${q.id}">Edit</button>
                                    <button type="button" class="btn btn-danger btn-sm delete-q-btn" data-id="${q.id}">Delete</button>
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.edit-q-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const q = questions.find(item => item.id === Number(btn.dataset.id));
            if (q) openModal(q);
        });
    });

    container.querySelectorAll('.delete-q-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!window.confirm('Delete this question?')) return;
            const resDel = await apiRequest(`/teacher/questions/${btn.dataset.id}`, 'DELETE');
            if (resDel.success) {
                showToast('success', 'Question deleted');
                await loadQuestions();
            } else {
                showInlineAlert(alertEl, 'error', resDel.message || 'Could not delete question.');
            }
        });
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;
    initAppShell('TEACHER', 'questions', profile);

    await loadSubjects();
    await loadQuestions();

    document.getElementById('filter-subject').addEventListener('change', loadQuestions);
    document.getElementById('new-question-btn').addEventListener('click', () => openModal(null));
    document.getElementById('close-question-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-question-btn').addEventListener('click', closeModal);
    document.getElementById('q-type').addEventListener('change', toggleTypeFields);

    document.getElementById('question-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const modalAlert = document.getElementById('modal-alert');
        const id = document.getElementById('q-id').value;
        const type = document.getElementById('q-type').value;

        const payload = {
            subjectId: Number(document.getElementById('q-subject').value),
            questionType: type,
            difficulty: document.getElementById('q-difficulty').value,
            marks: Number(document.getElementById('q-marks').value),
            questionText: document.getElementById('q-text').value.trim(),
            optionA: type === 'MULTIPLE_CHOICE' ? document.getElementById('q-opt-a').value.trim() : null,
            optionB: type === 'MULTIPLE_CHOICE' ? document.getElementById('q-opt-b').value.trim() : null,
            optionC: type === 'MULTIPLE_CHOICE' ? document.getElementById('q-opt-c').value.trim() : null,
            optionD: type === 'MULTIPLE_CHOICE' ? document.getElementById('q-opt-d').value.trim() : null,
            correctAnswer: type === 'MULTIPLE_CHOICE'
                ? document.getElementById('q-correct-mcq').value
                : (document.getElementById('q-correct-text').value.trim() || null),
            explanation: document.getElementById('q-explanation').value.trim() || null
        };

        if (!payload.questionText) {
            showInlineAlert(modalAlert, 'error', 'Question text is required.');
            return;
        }

        const btn = document.getElementById('save-question-btn');
        btn.disabled = true;
        btn.textContent = 'Saving…';

        const res = id
            ? await apiRequest(`/teacher/questions/${id}`, 'PUT', payload)
            : await apiRequest('/teacher/questions', 'POST', payload);

        btn.disabled = false;
        btn.textContent = 'Save Question';

        if (res.success) {
            closeModal();
            showToast('success', id ? 'Question updated' : 'Question created');
            await loadQuestions();
        } else {
            showInlineAlert(modalAlert, 'error', res.message || 'Could not save question.');
        }
    });
});
