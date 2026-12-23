import { apiRequest, escapeHtml } from './api.js';
import { goTo, requireRole } from './auth.js';
import { initAppShell, showInlineAlert, showToast } from './ui.js';

let attemptId = null;
let questions = [];
let answersState = new Map(); // questionId -> { selectedOption, answerText }
let dirty = false;
let currentIndex = 0;
let showAll = false;
let deadlineMs = 0;
let serverOffsetMs = 0;
let timerInterval = null;
let autosaveInterval = null;
let submitted = false;

function formatRemaining(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = n => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function buildAnswersPayload() {
    return {
        answers: Array.from(answersState.entries()).map(([questionId, val]) => ({
            questionId,
            selectedOption: val.selectedOption || null,
            answerText: val.answerText || null
        }))
    };
}

function isAnswered(qId) {
    const val = answersState.get(qId);
    return !!(val && ((val.selectedOption && val.selectedOption.trim()) || (val.answerText && val.answerText.trim())));
}

function renderNav() {
    const navEl = document.getElementById('question-nav');
    navEl.innerHTML = questions.map((q, idx) => {
        const classes = ['q-pill'];
        if (!showAll && idx === currentIndex) classes.push('active');
        if (isAnswered(q.id)) classes.push('answered');
        return `<button type="button" class="${classes.join(' ')}" data-idx="${idx}">${idx + 1}</button>`;
    }).join('');

    navEl.querySelectorAll('.q-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            currentIndex = Number(btn.dataset.idx);
            if (showAll) {
                document.getElementById(`question-card-${questions[currentIndex].id}`)?.scrollIntoView({ behavior: 'smooth' });
            } else {
                renderStage();
            }
            renderNav();
        });
    });
}

function renderQuestionCard(q, index) {
    const saved = answersState.get(q.id) || {};
    let inputHtml = '';

    if (q.questionType === 'MULTIPLE_CHOICE') {
        const opts = [
            { key: 'A', text: q.optionA },
            { key: 'B', text: q.optionB },
            { key: 'C', text: q.optionC },
            { key: 'D', text: q.optionD }
        ].filter(o => o.text);

        inputHtml = opts.map(o => `
            <label class="option-label">
                <input type="radio" name="q_${q.id}" value="${o.key}" ${saved.selectedOption === o.key ? 'checked' : ''}>
                <span><strong>${o.key}.</strong> ${escapeHtml(o.text)}</span>
            </label>
        `).join('');
    } else {
        inputHtml = `
            <div class="form-group">
                <label for="text_${q.id}">Your Answer</label>
                <textarea id="text_${q.id}" class="form-control" rows="5" placeholder="Write your answer here…">${escapeHtml(saved.answerText || '')}</textarea>
            </div>
        `;
    }

    return `
        <div class="panel" id="question-card-${q.id}" style="margin-bottom: 16px;">
            <div class="panel-header" style="margin-bottom: 10px;">
                <strong>Question ${index + 1} of ${questions.length}</strong>
                <span class="badge badge-info">${escapeHtml(q.marks)} marks · ${escapeHtml(q.difficulty)}</span>
            </div>
            <p style="font-size: 16px; margin-bottom: 16px;">${escapeHtml(q.questionText)}</p>
            ${inputHtml}
        </div>
    `;
}

function bindStageInputs(visibleQuestions) {
    visibleQuestions.forEach(q => {
        if (q.questionType === 'MULTIPLE_CHOICE') {
            document.querySelectorAll(`input[name="q_${q.id}"]`).forEach(radio => {
                radio.addEventListener('change', () => {
                    answersState.set(q.id, { selectedOption: radio.value, answerText: null });
                    dirty = true;
                    renderNav();
                    saveNow(true);
                });
            });
        } else {
            const ta = document.getElementById(`text_${q.id}`);
            if (ta) {
                ta.addEventListener('input', () => {
                    answersState.set(q.id, { selectedOption: null, answerText: ta.value });
                    dirty = true;
                    renderNav();
                });
                ta.addEventListener('blur', () => {
                    if (dirty) saveNow(true);
                });
            }
        }
    });
}

function renderStage() {
    const stage = document.getElementById('questions-stage');
    const controls = document.getElementById('single-nav-controls');
    const toggleBtn = document.getElementById('toggle-view-btn');

    toggleBtn.textContent = showAll ? 'One Question at a Time' : 'Show All Questions';
    controls.hidden = showAll;

    const visible = showAll ? questions : [questions[currentIndex]];
    stage.innerHTML = showAll
        ? questions.map((q, idx) => renderQuestionCard(q, idx)).join('')
        : renderQuestionCard(questions[currentIndex], currentIndex);

    bindStageInputs(visible);

    if (!showAll) {
        document.getElementById('prev-q-btn').disabled = currentIndex === 0;
        document.getElementById('next-q-btn').disabled = currentIndex >= questions.length - 1;
    }
}

async function saveNow(quiet = false) {
    if (!attemptId || submitted || !dirty) return;
    const statusEl = document.getElementById('autosave-status');
    statusEl.textContent = 'Saving…';

    const res = await apiRequest(`/student/attempts/${attemptId}/answers`, 'PUT', buildAnswersPayload());
    if (res.success) {
        dirty = false;
        statusEl.textContent = 'Saved';
    } else {
        statusEl.textContent = 'Save failed';
        if (!quiet) showToast('error', res.message || 'Could not save answers');
    }
}

async function submitExam(isAuto = false) {
    if (submitted) return;
    submitted = true;
    clearInterval(timerInterval);
    clearInterval(autosaveInterval);

    const modal = document.getElementById('confirm-submit-modal');
    modal.classList.remove('open');

    const submitBtn = document.getElementById('submit-viva-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = isAuto ? 'Auto-submitting…' : 'Submitting…';

    if (dirty && !isAuto) {
        await saveNow(true);
    }

    const res = await apiRequest(`/student/attempts/${attemptId}/submit`, 'POST', buildAnswersPayload());
    if (res.success && res.data) {
        showToast('success', isAuto ? 'Time expired. Viva auto-submitted.' : 'Viva submitted!');
        goTo(`student/results.html?attemptId=${encodeURIComponent(res.data.attemptId)}`);
    } else {
        submitted = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Viva';
        showInlineAlert(document.getElementById('exam-alert'), 'error', res.message || 'Submission failed.');
    }
}

function startTimer() {
    const pill = document.getElementById('timer-pill');
    const tick = () => {
        const nowServerMs = Date.now() + serverOffsetMs;
        const remaining = deadlineMs - nowServerMs;
        pill.textContent = formatRemaining(remaining);
        pill.classList.toggle('warning', remaining <= 120000);
        if (remaining <= 0) {
            submitExam(true);
        }
    };
    tick();
    timerInterval = setInterval(tick, 1000);
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;
    initAppShell('STUDENT', 'vivas', profile, 'Take Viva');

    const params = new URLSearchParams(window.location.search);
    const vivaId = params.get('vivaId');
    const loadingEl = document.getElementById('exam-loading');
    const alertEl = document.getElementById('exam-alert');

    if (!vivaId) {
        loadingEl.hidden = true;
        showInlineAlert(alertEl, 'error', 'Missing vivaId. Choose a viva from Test List.');
        return;
    }

    const res = await apiRequest(`/student/vivas/${encodeURIComponent(vivaId)}/start`, 'POST');
    loadingEl.hidden = true;

    if (!res.success || !res.data) {
        showInlineAlert(alertEl, 'error', res.message || 'Unable to start viva.');
        return;
    }

    const d = res.data;
    attemptId = d.attemptId;
    questions = d.questions || [];
    deadlineMs = new Date(d.deadline).getTime();
    serverOffsetMs = d.serverTime ? (new Date(d.serverTime).getTime() - Date.now()) : 0;

    questions.forEach(q => {
        if (q.savedSelectedOption || q.savedAnswerText) {
            answersState.set(q.id, {
                selectedOption: q.savedSelectedOption || null,
                answerText: q.savedAnswerText || null
            });
        }
    });

    document.getElementById('viva-title').textContent = d.title;
    document.getElementById('viva-meta').textContent = `${d.subjectName || ''} · ${d.durationMinutes} min · ${questions.length} questions`;

    if (d.instructions) {
        const inst = document.getElementById('instructions-box');
        inst.textContent = 'Instructions: ' + d.instructions;
        inst.hidden = false;
    }

    document.getElementById('exam-shell').hidden = false;
    renderNav();
    renderStage();
    startTimer();
    autosaveInterval = setInterval(() => saveNow(true), 15000);

    document.getElementById('prev-q-btn').addEventListener('click', () => {
        if (currentIndex > 0) {
            currentIndex--;
            renderNav();
            renderStage();
        }
    });

    document.getElementById('next-q-btn').addEventListener('click', () => {
        if (currentIndex < questions.length - 1) {
            currentIndex++;
            renderNav();
            renderStage();
        }
    });

    document.getElementById('toggle-view-btn').addEventListener('click', () => {
        showAll = !showAll;
        renderNav();
        renderStage();
    });

    const modal = document.getElementById('confirm-submit-modal');
    document.getElementById('submit-viva-btn').addEventListener('click', () => {
        const answeredCount = questions.filter(q => isAnswered(q.id)).length;
        document.getElementById('confirm-summary').textContent =
            `You have answered ${answeredCount} of ${questions.length} questions. Once submitted, you cannot change your answers.`;
        modal.classList.add('open');
    });

    document.getElementById('close-submit-modal').addEventListener('click', () => modal.classList.remove('open'));
    document.getElementById('cancel-submit-btn').addEventListener('click', () => modal.classList.remove('open'));
    document.getElementById('confirm-submit-btn').addEventListener('click', () => submitExam(false));
});
