import { supabase } from './supabase.js';
import { apiRequest } from './api.js';

const FRONTEND_ROOT = new URL('../', import.meta.url).href;
let authListenerBound = false;

export function goTo(path) {
    window.location.href = FRONTEND_ROOT + path;
}

export function dashboardPathFor(role) {
    if (role === 'STUDENT') return 'student/dashboard.html';
    if (role === 'TEACHER') return 'teacher/dashboard.html';
    return null;
}

function bindAuthStateListener() {
    if (authListenerBound) return;
    authListenerBound = true;
    supabase.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
            goTo('login.html');
        }
    });
}

function mapSignUpError(error, role) {
    const raw = (error?.message || '').toLowerCase();
    if (raw.includes('invalid_teacher_invite_code')) {
        return 'Invalid teacher invite code';
    }
    if (role === 'TEACHER' && (raw.includes('database error saving new user') || raw.includes('unexpected_failure'))) {
        return 'Invalid teacher invite code';
    }
    if (raw.includes('user already registered') || raw.includes('already been registered')) {
        return 'An account with this email already exists';
    }
    if (raw.includes('register_number')) {
        return 'This register number is already associated with an account';
    }
    return error?.message || 'Registration failed. Please try again.';
}

export async function signUp(payload) {
    const role = payload.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    const metadata = {
        full_name: payload.fullName.trim(),
        role,
        phone: payload.phone ? payload.phone.trim() : null,
        department: payload.department ? payload.department.trim() : null
    };

    if (role === 'STUDENT') {
        metadata.register_number = payload.registerNumber ? payload.registerNumber.trim() : null;
        metadata.year = payload.year ? payload.year.trim() : null;
    } else {
        metadata.designation = payload.designation ? payload.designation.trim() : null;
        metadata.teacher_invite_code = payload.teacherInviteCode || '';
    }

    const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
            emailRedirectTo: `${window.location.origin}/login`,
            data: metadata
        }
    });

    if (error) {
        return { success: false, message: mapSignUpError(error, role) };
    }

    // Supabase returns empty identities when email is already registered with confirmation enabled
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { success: false, message: 'An account with this email already exists' };
    }

    return {
        success: true,
        message: 'Check your email to confirm your account before logging in.',
        data
    };
}

export async function login(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
    });

    if (error) {
        const msg = (error.message || '').toLowerCase();
        if (msg.includes('email not confirmed')) {
            return { success: false, message: 'Please confirm your email first' };
        }
        if (msg.includes('invalid login credentials')) {
            return { success: false, message: 'Incorrect email or password' };
        }
        return { success: false, message: error.message || 'Sign in failed' };
    }

    if (!data.session) {
        return { success: false, message: 'Please confirm your email first' };
    }

    const me = await apiRequest('/me');
    if (!me.success || !me.data) {
        await supabase.auth.signOut();
        return { success: false, message: me.message || 'Could not load user profile' };
    }

    const target = dashboardPathFor(me.data.role);
    if (!target) {
        await supabase.auth.signOut();
        return { success: false, message: `No dashboard available for role ${me.data.role}.` };
    }

    goTo(target);
    return { success: true, data: me.data };
}

export async function logout() {
    await supabase.auth.signOut();
    goTo('login.html');
}

export async function redirectIfAuthenticated() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const me = await apiRequest('/me');
    if (me.success && me.data) {
        const target = dashboardPathFor(me.data.role);
        if (target) {
            goTo(target);
            return true;
        }
    }
    return false;
}

export async function requireRole(expectedRole) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
        goTo('login.html');
        return null;
    }

    const me = await apiRequest('/me');
    if (!me.success || !me.data) {
        await supabase.auth.signOut();
        goTo('login.html');
        return null;
    }

    const profile = me.data;
    if (expectedRole && profile.role !== expectedRole) {
        const target = dashboardPathFor(profile.role);
        goTo(target || 'login.html');
        return null;
    }

    bindAuthStateListener();
    document.body.classList.remove('auth-pending');
    return profile;
}

export async function requireAuth() {
    return requireRole(null);
}

export async function sendPasswordReset(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`
    });
    if (error) {
        console.warn('Password reset notice:', error.message);
    }
    // Always return neutral message to prevent email enumeration
    return {
        success: true,
        message: 'If an account exists for this email, a password reset link has been sent.'
    };
}

export async function updatePassword(newPassword) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
        return { success: false, message: error.message || 'Could not update password' };
    }
    await supabase.auth.signOut();
    return { success: true, message: 'Password updated successfully. Redirecting to login...' };
}
