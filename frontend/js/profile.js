import { apiRequest } from './api.js';
import { requireAuth } from './auth.js';
import { initAppShell, showInlineAlert, showToast } from './ui.js';

function populateForm(profile) {
    document.getElementById('email').value = profile.email || '';
    document.getElementById('role').value = profile.role || '';
    document.getElementById('role-badge').textContent = profile.role || '';
    document.getElementById('fullName').value = profile.fullName || '';
    document.getElementById('phone').value = profile.phone || '';

    const studentFields = document.getElementById('student-profile-fields');
    const teacherFields = document.getElementById('teacher-profile-fields');

    if (profile.role === 'STUDENT') {
        studentFields.hidden = false;
        teacherFields.hidden = true;
        document.getElementById('registerNumber').value = profile.student?.registerNumber || '';
        document.getElementById('year').value = profile.student?.year || '';
        document.getElementById('studentDepartment').value = profile.student?.department || '';
    } else {
        studentFields.hidden = true;
        teacherFields.hidden = false;
        document.getElementById('teacherDepartment').value = profile.teacher?.department || '';
        document.getElementById('designation').value = profile.teacher?.designation || '';
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireAuth();
    if (!profile) return;

    initAppShell(profile.role, 'profile', profile, 'Profile');
    populateForm(profile);

    const form = document.getElementById('profile-form');
    const alertEl = document.getElementById('profile-alert');
    const saveBtn = document.getElementById('save-profile-btn');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fullName = document.getElementById('fullName').value.trim();
        if (!fullName) {
            showInlineAlert(alertEl, 'error', 'Full name is required.');
            return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving…';

        const payload = {
            fullName,
            phone: document.getElementById('phone').value.trim() || null
        };

        if (profile.role === 'STUDENT') {
            payload.registerNumber = document.getElementById('registerNumber').value.trim() || null;
            payload.year = document.getElementById('year').value.trim() || null;
            payload.department = document.getElementById('studentDepartment').value.trim() || null;
        } else {
            payload.department = document.getElementById('teacherDepartment').value.trim() || null;
            payload.designation = document.getElementById('designation').value.trim() || null;
        }

        const res = await apiRequest('/me', 'PUT', payload);
        if (res.success && res.data) {
            populateForm(res.data);
            initAppShell(res.data.role, 'profile', res.data, 'Profile');
            showInlineAlert(alertEl, 'success', 'Profile updated successfully.');
            showToast('success', 'Profile saved');
        } else {
            showInlineAlert(alertEl, 'error', res.message || 'Could not update profile.');
        }

        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Changes';
    });
});
