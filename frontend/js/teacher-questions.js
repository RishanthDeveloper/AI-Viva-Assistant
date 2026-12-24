import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import { clearInlineAlert, initAppShell, refreshIcons, renderPaginationBar, showConfirmDialog, showInlineAlert, showToast } from './ui.js';

let subjects = [];
let questions = [];
let currentPage = 0;

function toggleTypeFields() {
    const type = document.getElementById('q-type').value;
    document.getElementById('mcq-options-group').hidden = type !== 'MULTIPLE_CHOICE';
    document.getElementById('text-answer-group').hidden = type !== 'TEXT';
}

function openModal(question = null) {
    clearInlineAlert(document.getElementById('modal-alert'));
    document.getElementById('question-modal-title').textContent = question ? 'Edit Question' : 'New Question';
    document.getElementById('q-id').value = question ? question.id : '';
    document.getElementById('q-subject').value = question ? String(question.subjectId) : '';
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
    if (!res.success) {
        showInlineAlert(document.getElementById('questions-alert'), 'error', res.message || 'Could not load subjects.');
        return;
    }
    subjects = res.data || [];

    const filterSel = document.getElementById('filter-subject');
    const modalSel = document.getElementById('q-subject');
    const quickSel = document.getElementById('qa-subject');
    const noSubjectsBanner = document.getElementById('no-subjects-banner');

    const opts = subjects.map(s => `<option value="${s.id}">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('');
    filterSel.innerHTML = `<option value="">All Subjects</option>${opts}`;
    modalSel.innerHTML = `<option value="">Select subject</option>${opts}`;
    if (quickSel) {
        quickSel.innerHTML = `<option value="">Select subject</option>${opts}`;
    }
    if (noSubjectsBanner) {
        noSubjectsBanner.hidden = subjects.length > 0;
    }
}

async function loadQuestions() {
    const container = document.getElementById('questions-container');
    const alertEl = document.getElementById('questions-alert');
    clearInlineAlert(alertEl);
    container.innerHTML = '<div class="loading-state">Loading questions…</div>';

    const subjectId = document.getElementById('filter-subject').value;
    const endpoint = subjectId
        ? `/teacher/questions?subjectId=${encodeURIComponent(subjectId)}&page=${currentPage}&size=20`
        : `/teacher/questions?page=${currentPage}&size=20`;
    const res = await apiRequest(endpoint);

    if (!res.success) {
        showInlineAlert(alertEl, 'error', res.message || 'Could not load questions.');
        container.innerHTML = '';
        return;
    }

    questions = res.data || [];
    if (!questions.length) {
        container.innerHTML = '<div class="empty-state">No questions yet. Add one using the form above, "+ New Question", or CSV bulk import.</div>';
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
                                ${q.correctAnswer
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
            const confirmed = await showConfirmDialog({
                title: 'Delete Question',
                message: 'Delete this question? This action cannot be undone.',
                confirmLabel: 'Delete Question'
            });
            if (!confirmed) return;
            const resDel = await apiRequest(`/teacher/questions/${btn.dataset.id}`, 'DELETE');
            if (resDel.success) {
                showToast('success', 'Question deleted');
                await loadQuestions();
            } else {
                showInlineAlert(alertEl, 'error', resDel.message || 'Could not delete question.');
            }
        });
    });

    renderPaginationBar(container, res.pagination, (nextPage) => {
        currentPage = nextPage;
        loadQuestions();
    });
}

// ---------- RFC-4180 CSV Parser ----------
function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    const clean = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        const next = clean[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                row.push(cell.trim());
                cell = '';
            } else if (ch === '\r' && next === '\n') {
                row.push(cell.trim());
                if (row.some(v => v !== '')) rows.push(row);
                row = [];
                cell = '';
                i++;
            } else if (ch === '\n' || ch === '\r') {
                row.push(cell.trim());
                if (row.some(v => v !== '')) rows.push(row);
                row = [];
                cell = '';
            } else {
                cell += ch;
            }
        }
    }
    row.push(cell.trim());
    if (row.some(v => v !== '')) rows.push(row);
    return rows;
}

function findSubjectMatch(rawSubject) {
    const needle = String(rawSubject || '').trim().toLowerCase();
    if (!needle) return null;
    return subjects.find(s =>
        String(s.code || '').trim().toLowerCase() === needle
        || String(s.name || '').trim().toLowerCase() === needle
    ) || null;
}

function parseCsvImportPayload(csvText) {
    const rows = parseCsvRows(csvText);
    if (!rows.length) {
        return { payloads: [], errors: ['CSV is empty.'] };
    }

    const header = rows[0].map(h => h.toLowerCase().replace(/\s+/g, '_'));
    const hasHeader = header.includes('question') || header.includes('subject');
    const colIdx = {
        subject: hasHeader ? header.indexOf('subject') : 0,
        question: hasHeader ? header.indexOf('question') : 1,
        expected_answer: hasHeader ? header.indexOf('expected_answer') : 2,
        difficulty: hasHeader ? header.indexOf('difficulty') : 3,
        marks: hasHeader ? header.indexOf('marks') : 4
    };

    if (colIdx.subject === -1 || colIdx.question === -1) {
        return {
            payloads: [],
            errors: ['CSV header must include: subject,question,expected_answer,difficulty,marks']
        };
    }

    const dataRows = hasHeader ? rows.slice(1) : rows;
    const payloads = [];
    const errors = [];

    dataRows.forEach((cols, idx) => {
        const lineNum = hasHeader ? idx + 2 : idx + 1;
        const subjectRaw = cols[colIdx.subject] || '';
        const questionText = cols[colIdx.question] || '';
        const expectedAnswer = colIdx.expected_answer >= 0 ? (cols[colIdx.expected_answer] || '') : '';
        const diffRaw = (colIdx.difficulty >= 0 ? (cols[colIdx.difficulty] || 'MEDIUM') : 'MEDIUM').toUpperCase();
        const marksRaw = colIdx.marks >= 0 ? (cols[colIdx.marks] || '1') : '1';

        const subject = findSubjectMatch(subjectRaw);
        if (!subject) {
            errors.push(`Row ${lineNum}: Unknown subject "${subjectRaw}". Add the subject first or check the code/name.`);
            return;
        }
        if (!questionText) {
            errors.push(`Row ${lineNum}: Question text is required.`);
            return;
        }
        const difficulty = ['EASY', 'MEDIUM', 'HARD'].includes(diffRaw) ? diffRaw : 'MEDIUM';
        const marks = Number(marksRaw);
        if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
            errors.push(`Row ${lineNum}: Marks must be a whole number between 1 and 100 (got "${marksRaw}").`);
            return;
        }

        payloads.push({
            subjectId: subject.id,
            questionType: 'TEXT',
            difficulty,
            marks,
            questionText,
            correctAnswer: expectedAnswer ? expectedAnswer.slice(0, 500) : null,
            explanation: null
        });
    });

    return { payloads, errors };
}

function downloadSampleCsv() {
    const defaultSubject = subjects[0]?.code || 'CBB1402';
    const secondSubject = subjects[1]?.code || defaultSubject;
    const sample = [
        'subject,question,expected_answer,difficulty,marks',
        `${defaultSubject},"What is database normalization and why is it used?","Organizing relational tables to reduce data redundancy and improve integrity.",MEDIUM,2`,
        `${secondSubject},"Explain the difference between a process and a thread.","A process has its own memory space while threads within a process share memory.",EASY,2`
    ].join('\n');

    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vivax_sample_questions.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('TEACHER');
    if (!profile) return;
    initAppShell('TEACHER', 'questions', profile);

    await loadSubjects();
    await loadQuestions();

    document.getElementById('filter-subject').addEventListener('change', () => {
        currentPage = 0;
        loadQuestions();
    });
    document.getElementById('new-question-btn').addEventListener('click', () => openModal(null));
    document.getElementById('close-question-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-question-btn').addEventListener('click', closeModal);
    document.getElementById('q-type').addEventListener('change', toggleTypeFields);
    document.getElementById('download-sample-csv-btn').addEventListener('click', downloadSampleCsv);

    // Quick Add Question Form (Written / Expected Answer)
    document.getElementById('quick-question-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById('quick-add-alert');
        clearInlineAlert(alertEl);

        const subjectIdRaw = document.getElementById('qa-subject').value;
        const questionText = document.getElementById('qa-text').value.trim();
        const expectedAnswer = document.getElementById('qa-answer').value.trim();
        const difficulty = document.getElementById('qa-difficulty').value;
        const marks = Number(document.getElementById('qa-marks').value);

        if (!subjectIdRaw) {
            showInlineAlert(alertEl, 'error', 'Please select a subject.');
            return;
        }
        if (!questionText) {
            showInlineAlert(alertEl, 'error', 'Question text is required.');
            return;
        }

        const btn = document.getElementById('qa-submit-btn');
        btn.disabled = true;
        btn.textContent = 'Adding…';

        const res = await apiRequest('/teacher/questions', 'POST', {
            subjectId: Number(subjectIdRaw),
            questionType: 'TEXT',
            difficulty,
            marks,
            questionText,
            correctAnswer: expectedAnswer || null,
            explanation: null
        });

        btn.disabled = false;
        btn.textContent = 'Add Question';

        if (res.success) {
            document.getElementById('qa-text').value = '';
            document.getElementById('qa-answer').value = '';
            showToast('success', 'Question added');
            await loadQuestions();
        } else {
            showInlineAlert(alertEl, 'error', res.message || 'Could not add question.');
        }
    });

    // CSV File Upload -> populate textarea + count
    const csvTextarea = document.getElementById('csv-text-input');
    const csvPreviewCount = document.getElementById('csv-preview-count');

    const updateCsvPreview = () => {
        const rows = parseCsvRows(csvTextarea.value);
        const count = Math.max(0, rows.length - (rows[0]?.join(',').toLowerCase().includes('question') ? 1 : 0));
        csvPreviewCount.textContent = count > 0 ? `${count} row(s) ready to import` : '';
    };

    csvTextarea.addEventListener('input', updateCsvPreview);

    document.getElementById('csv-file-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        csvTextarea.value = text;
        updateCsvPreview();
    });

    document.getElementById('csv-import-btn').addEventListener('click', async () => {
        const csvAlert = document.getElementById('csv-import-alert');
        clearInlineAlert(csvAlert);

        const raw = csvTextarea.value.trim();
        if (!raw) {
            showInlineAlert(csvAlert, 'error', 'Upload a CSV file or paste CSV rows first.');
            return;
        }

        const { payloads, errors } = parseCsvImportPayload(raw);
        if (!payloads.length) {
            showInlineAlert(csvAlert, 'error', errors.join(' | ') || 'No valid rows found.');
            return;
        }

        const btn = document.getElementById('csv-import-btn');
        btn.disabled = true;
        btn.textContent = `Importing ${payloads.length}…`;

        let imported = 0;
        for (const payload of payloads) {
            const res = await apiRequest('/teacher/questions', 'POST', payload);
            if (res.success) {
                imported++;
            } else {
                errors.push(`"${payload.questionText.slice(0, 32)}…": ${res.message || 'Failed'}`);
            }
        }

        btn.disabled = false;
        btn.textContent = 'Import CSV Questions';

        if (imported > 0) {
            showToast('success', `Imported ${imported} question(s)`);
            await loadQuestions();
        }
        if (errors.length) {
            showInlineAlert(csvAlert, imported > 0 ? 'warning' : 'error',
                `Imported ${imported}/${payloads.length}. Errors: ${errors.slice(0, 3).join(' | ')}`);
        } else {
            showInlineAlert(csvAlert, 'success', `Successfully imported ${imported} question(s).`);
            csvTextarea.value = '';
            document.getElementById('csv-file-input').value = '';
            csvPreviewCount.textContent = '';
        }
    });

    // Modal Question Form (MCQ or Text)
    document.getElementById('question-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const modalAlert = document.getElementById('modal-alert');
        clearInlineAlert(modalAlert);
        const id = document.getElementById('q-id').value;
        const subjectIdRaw = document.getElementById('q-subject').value;
        const type = document.getElementById('q-type').value;

        if (!subjectIdRaw) {
            showInlineAlert(modalAlert, 'error', 'Please select a subject.');
            return;
        }

        const payload = {
            subjectId: Number(subjectIdRaw),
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
