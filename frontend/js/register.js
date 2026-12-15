import { signUp, redirectIfAuthenticated } from './auth.js';
import { showInlineAlert } from './ui.js';

redirectIfAuthenticated();

let selectedRole = 'STUDENT';

const studentBtn = document.getElementById('role-student-btn');
const teacherBtn = document.getElementById('role-teacher-btn');
const studentFields = document.getElementById('student-fields');
const teacherFields = document.getElementById('teacher-fields');
const statusEl = document.getElementById('status');
const form = document.getElementById('register-form');
const submitBtn = document.getElementById('register-btn');

function setRole(role) {
    selectedRole = role;
    studentBtn.classList.toggle('active', role === 'STUDENT');
    teacherBtn.classList.toggle('active', role === 'TEACHER');
    studentFields.hidden = role !== 'STUDENT';
    teacherFields.hidden = role !== 'TEACHER';
}

studentBtn.addEventListener('click', () => setRole('STUDENT'));
teacherBtn.addEventListener('click', () => setRole('TEACHER'));

function validateForm() {
    const fullName = document.getElementById('fullName').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (!fullName) return 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Please enter a valid email address.';

    if (selectedRole === 'STUDENT') {
        if (!document.getElementById('registerNumber').value.trim()) return 'Register number is required.';
        if (!document.getElementById('year').value.trim()) return 'Please select your year of study.';
        if (!document.getElementById('studentDepartment').value.trim()) return 'Department is required.';
    } else {
        if (!document.getElementById('teacherDepartment').value.trim()) return 'Department is required.';
        if (!document.getElementById('designation').value.trim()) return 'Designation is required.';
        if (!document.getElementById('inviteCode').value.trim()) return 'Teacher invite code is required.';
    }

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        return 'Password must be at least 8 characters and include at least one letter and one number.';
    }
    if (password !== confirmPassword) {
        return 'Passwords do not match.';
    }
    return null;
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorMsg = validateForm();
    if (errorMsg) {
        showInlineAlert(statusEl, 'error', errorMsg);
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating account…';
    showInlineAlert(statusEl, 'info', 'Submitting registration…');

    const payload = {
        fullName: document.getElementById('fullName').value,
        email: document.getElementById('email').value,
        phone: document.getElementById('phone').value,
        password: document.getElementById('password').value,
        role: selectedRole,
        registerNumber: document.getElementById('registerNumber').value,
        year: document.getElementById('year').value,
        department: selectedRole === 'STUDENT'
            ? document.getElementById('studentDepartment').value
            : document.getElementById('teacherDepartment').value,
        designation: document.getElementById('designation').value,
        teacherInviteCode: document.getElementById('inviteCode').value
    };

    const result = await signUp(payload);
    if (result.success) {
        showInlineAlert(statusEl, 'success', 'Check your email to confirm your account.');
        form.reset();
        setRole('STUDENT');
    } else {
        showInlineAlert(statusEl, 'error', result.message);
    }

    submitBtn.disabled = false;
    submitBtn.textContent = 'Create Account';
});
