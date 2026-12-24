import { apiRequest, escapeHtml } from './api.js';
import { requireRole } from './auth.js';
import {
    formatDateTime,
    formatShortDate,
    getGreeting,
    getTheme,
    initAppShell,
    refreshIcons,
    showToast
} from './ui.js';

let scoreChartInstance = null;
let cachedChartAttempts = [];

function setStatSkeletons() {
    const ids = ['total-tests', 'completed-tests', 'upcoming-tests', 'avg-score'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.innerHTML = '<span class="skeleton skeleton-stat" aria-label="Loading"></span>';
        }
    });
}

function setSectionSkeletons() {
    const upcomingEl = document.getElementById('upcoming-vivas-container');
    if (upcomingEl) {
        upcomingEl.innerHTML = `
            <div class="skeleton-row">
                <div style="flex:1;">
                    <span class="skeleton skeleton-line" style="width:65%;margin-bottom:8px;"></span>
                    <span class="skeleton skeleton-line" style="width:45%;height:12px;"></span>
                </div>
                <span class="skeleton" style="width:76px;height:34px;"></span>
            </div>
            <div class="skeleton-row">
                <div style="flex:1;">
                    <span class="skeleton skeleton-line" style="width:55%;margin-bottom:8px;"></span>
                    <span class="skeleton skeleton-line" style="width:40%;height:12px;"></span>
                </div>
                <span class="skeleton" style="width:76px;height:34px;"></span>
            </div>
        `;
    }
    const chartEl = document.getElementById('score-trend-container');
    if (chartEl) {
        chartEl.innerHTML = '<div class="skeleton" style="width:100%;height:220px;"></div>';
    }
    const recentEl = document.getElementById('recent-tests-container');
    if (recentEl) {
        recentEl.innerHTML = `
            <div class="skeleton-row">
                <span class="skeleton skeleton-line" style="width:32%;"></span>
                <span class="skeleton skeleton-line" style="width:20%;"></span>
                <span class="skeleton skeleton-line" style="width:12%;"></span>
                <span class="skeleton" style="width:88px;height:28px;"></span>
            </div>
            <div class="skeleton-row">
                <span class="skeleton skeleton-line" style="width:38%;"></span>
                <span class="skeleton skeleton-line" style="width:18%;"></span>
                <span class="skeleton skeleton-line" style="width:12%;"></span>
                <span class="skeleton" style="width:88px;height:28px;"></span>
            </div>
        `;
    }
}

function showErrorCard(message) {
    const container = document.getElementById('dashboard-error-container');
    if (!container) return;
    container.hidden = false;
    container.innerHTML = `
        <div class="error-card" role="alert">
            <div class="error-card-body">
                <i data-lucide="alert-circle" aria-hidden="true"></i>
                <div>
                    <h3>Unable to load dashboard data</h3>
                    <p>${escapeHtml(message || 'Something went wrong while fetching your latest tests.')}</p>
                </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="dashboard-retry-btn">
                <i data-lucide="refresh-cw" aria-hidden="true"></i>
                <span>Retry</span>
            </button>
        </div>
    `;
    document.getElementById('dashboard-retry-btn')?.addEventListener('click', () => {
        showToast('info', 'Refreshing dashboard…');
        loadDashboard();
    });
    refreshIcons();
}

function hideErrorCard() {
    const container = document.getElementById('dashboard-error-container');
    if (container) {
        container.hidden = true;
        container.innerHTML = '';
    }
}

function statusBadgeClass(status) {
    const upper = String(status || '').toUpperCase();
    if (upper === 'SUBMITTED' || upper === 'COMPLETED' || upper === 'GRADED') return 'badge-success';
    if (upper === 'AUTO_SUBMITTED') return 'badge-warning';
    if (upper === 'IN_PROGRESS' || upper === 'OPEN') return 'badge-info';
    return 'badge-muted';
}

function formatStatusLabel(status) {
    const upper = String(status || 'Completed').toUpperCase();
    if (upper === 'AUTO_SUBMITTED') return 'Auto-submitted';
    if (upper === 'SUBMITTED') return 'Submitted';
    if (upper === 'IN_PROGRESS') return 'In Progress';
    return upper.charAt(0) + upper.slice(1).toLowerCase();
}

function renderBannerNextViva(vivas) {
    const el = document.getElementById('banner-next-viva');
    if (!el) return;

    const scheduled = (vivas || [])
        .filter(v => v.status === 'OPEN' || v.status === 'UPCOMING')
        .sort((a, b) => {
            if (a.status === 'OPEN' && b.status !== 'OPEN') return -1;
            if (b.status === 'OPEN' && a.status !== 'OPEN') return 1;
            const at = a.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            const bt = b.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            return at - bt;
        });

    if (!scheduled.length) {
        el.textContent = 'No vivas scheduled';
        return;
    }

    const next = scheduled[0];
    if (next.status === 'OPEN') {
        const due = next.endTime ? ` · Closes ${formatDateTime(next.endTime)}` : '';
        el.textContent = `Next: ${next.title} (Open now${due})`;
    } else {
        const starts = next.startTime ? formatDateTime(next.startTime) : 'Upcoming';
        el.textContent = `Next viva: ${next.title} · ${starts}`;
    }
}

function renderUpcomingVivas(vivas) {
    const container = document.getElementById('upcoming-vivas-container');
    if (!container) return;

    const items = (vivas || [])
        .filter(v => v.status === 'OPEN' || v.status === 'UPCOMING')
        .sort((a, b) => {
            if (a.status === 'OPEN' && b.status !== 'OPEN') return -1;
            if (b.status === 'OPEN' && a.status !== 'OPEN') return 1;
            const at = a.startTime ? new Date(a.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            const bt = b.startTime ? new Date(b.startTime).getTime() : Number.MAX_SAFE_INTEGER;
            return at - bt;
        })
        .slice(0, 4);

    if (!items.length) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 28px 16px;">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="calendar-off"></i>
                </span>
                <h3>No upcoming vivas</h3>
                <p>New scheduled tests from your teachers will appear here.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    container.innerHTML = `
        <div class="upcoming-list">
            ${items.map(v => {
                const isOpen = v.status === 'OPEN';
                const dateLabel = isOpen
                    ? (v.endTime ? `Open until ${formatDateTime(v.endTime)}` : 'Open now')
                    : (v.startTime ? formatDateTime(v.startTime) : 'Scheduled');
                const actionLabel = v.attemptStatus === 'IN_PROGRESS' ? 'Resume' : 'Start';
                return `
                    <div class="upcoming-item">
                        <div class="upcoming-item-info">
                            <div class="upcoming-item-title">${escapeHtml(v.title)}</div>
                            <div class="upcoming-item-meta">
                                <span>
                                    <i data-lucide="book-open" aria-hidden="true"></i>
                                    ${escapeHtml(v.subject || v.subjectCode || 'General')}
                                </span>
                                <span>
                                    <i data-lucide="calendar" aria-hidden="true"></i>
                                    ${escapeHtml(dateLabel)}
                                </span>
                            </div>
                        </div>
                        ${isOpen
                            ? `<a href="viva.html?vivaId=${encodeURIComponent(v.id)}" class="btn btn-primary btn-sm">
                                <i data-lucide="play" aria-hidden="true"></i>
                                <span>${actionLabel}</span>
                               </a>`
                            : `<span class="badge badge-info">Upcoming</span>`
                        }
                    </div>
                `;
            }).join('')}
        </div>
    `;
    refreshIcons();
}

function renderScoreTrendChart(attempts) {
    const container = document.getElementById('score-trend-container');
    if (!container) return;

    if (scoreChartInstance) {
        scoreChartInstance.destroy();
        scoreChartInstance = null;
    }

    const sorted = (attempts || [])
        .filter(a => a.submittedAt && Number.isFinite(Number(a.percentage)))
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());

    cachedChartAttempts = sorted;

    if (sorted.length < 2) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 28px 16px;">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="line-chart"></i>
                </span>
                <h3>Not enough data yet</h3>
                <p>Complete at least 2 tests to see your score trend chart over time.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    if (typeof window.Chart !== 'function') {
        container.innerHTML = `
            <div class="empty-state" style="padding: 28px 16px;">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="line-chart"></i>
                </span>
                <h3>Chart unavailable</h3>
                <p>Unable to load the charting library. Your scores are still listed below.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    container.innerHTML = '<div class="chart-container"><canvas id="score-trend-chart" aria-label="Score trend line chart" role="img"></canvas></div>';
    const canvas = document.getElementById('score-trend-chart');
    if (!canvas) return;

    const css = getComputedStyle(document.documentElement);
    const isDark = getTheme() === 'dark';
    const primaryColor = css.getPropertyValue('--primary').trim() || 'rgb(79, 70, 229)';
    const surfaceColor = css.getPropertyValue('--bg-surface').trim() || 'rgb(255, 255, 255)';
    const tickColor = css.getPropertyValue('--text-muted').trim() || 'rgb(100, 116, 139)';
    const tooltipBg = css.getPropertyValue('--bg-subtle').trim() || 'rgb(15, 23, 42)';
    const tooltipTitle = css.getPropertyValue('--text-primary').trim() || 'rgb(15, 23, 42)';
    const tooltipBody = css.getPropertyValue('--text-secondary').trim() || 'rgb(71, 85, 105)';
    const fillColor = isDark ? 'rgba(129, 140, 248, 0.16)' : 'rgba(79, 70, 229, 0.10)';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.06)';

    const labels = sorted.map(a => formatShortDate(a.submittedAt));
    const values = sorted.map(a => Number(Number(a.percentage).toFixed(1)));
    const titles = sorted.map(a => a.vivaTitle || 'Viva');

    scoreChartInstance = new window.Chart(canvas, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Score (%)',
                data: values,
                borderColor: primaryColor,
                backgroundColor: fillColor,
                fill: true,
                tension: 0.32,
                borderWidth: 2.5,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: primaryColor,
                pointBorderColor: surfaceColor,
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: tooltipBg,
                    titleColor: tooltipTitle,
                    bodyColor: tooltipBody,
                    borderColor: gridColor,
                    borderWidth: 1,
                    padding: 10,
                    cornerRadius: 8,
                    callbacks: {
                        title: (items) => {
                            const idx = items[0]?.dataIndex ?? 0;
                            return titles[idx];
                        },
                        label: (item) => `Score: ${Number(item.raw).toFixed(1)}%`
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: tickColor, font: { family: 'Inter, sans-serif', size: 12 } }
                },
                y: {
                    min: 0,
                    max: 100,
                    grid: { color: gridColor },
                    ticks: {
                        color: tickColor,
                        font: { family: 'Inter, sans-serif', size: 12 },
                        callback: (val) => `${val}%`
                    }
                }
            }
        }
    });
}

function renderRecentTests(recentTests) {
    const container = document.getElementById('recent-tests-container');
    if (!container) return;

    if (!recentTests || !recentTests.length) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="empty-state-icon" aria-hidden="true">
                    <i data-lucide="file-text"></i>
                </span>
                <h3>No tests completed yet</h3>
                <p>Once you submit a viva examination, your scores and reports will appear here.</p>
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
                        <th>Test Name</th>
                        <th>Date</th>
                        <th>Score</th>
                        <th>Status</th>
                        <th style="text-align:right;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    ${recentTests.map(test => {
                        const pct = Number.isFinite(Number(test.percentage))
                            ? `${Number(test.percentage).toFixed(1)}%`
                            : '—';
                        return `
                            <tr>
                                <td>
                                    <div class="table-primary-text">${escapeHtml(test.vivaTitle)}</div>
                                    ${test.subjectName ? `<div class="table-subtext">${escapeHtml(test.subjectName)}</div>` : ''}
                                </td>
                                <td>${escapeHtml(formatDateTime(test.submittedAt))}</td>
                                <td>
                                    <span class="table-primary-text">${escapeHtml(pct)}</span>
                                    <span class="table-subtext"> (${escapeHtml(test.score)} pts)</span>
                                </td>
                                <td>
                                    <span class="badge ${statusBadgeClass(test.status)}">
                                        ${escapeHtml(formatStatusLabel(test.status))}
                                    </span>
                                </td>
                                <td style="text-align:right;">
                                    <a href="results.html?attemptId=${encodeURIComponent(test.id)}" class="btn btn-outline btn-sm">
                                        <span>View Report</span>
                                    </a>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
    refreshIcons();
}

async function loadDashboard() {
    hideErrorCard();
    setStatSkeletons();
    setSectionSkeletons();

    const [dashRes, vivasRes, resultsRes] = await Promise.all([
        apiRequest('/student/dashboard'),
        apiRequest('/student/vivas'),
        apiRequest('/student/results')
    ]);

    if (!dashRes.success || !dashRes.data) {
        const msg = dashRes.message || 'Failed to load dashboard data.';
        showErrorCard(msg);
        showToast('error', msg);
        document.getElementById('total-tests').textContent = '—';
        document.getElementById('completed-tests').textContent = '—';
        document.getElementById('upcoming-tests').textContent = '—';
        document.getElementById('avg-score').textContent = '—';
        renderUpcomingVivas([]);
        renderScoreTrendChart([]);
        renderRecentTests([]);
        return;
    }

    const d = dashRes.data;
    const completedCount = Number(d.completed ?? 0);

    document.getElementById('total-tests').textContent = d.totalTests ?? 0;
    document.getElementById('completed-tests').textContent = completedCount;
    document.getElementById('upcoming-tests').textContent = d.upcoming ?? 0;
    document.getElementById('avg-score').textContent = completedCount > 0
        ? `${Number(d.avgScore || 0).toFixed(1)}%`
        : '—';

    const vivasList = vivasRes.success && Array.isArray(vivasRes.data) ? vivasRes.data : [];
    renderBannerNextViva(vivasList);
    renderUpcomingVivas(vivasList);

    const chartSource = resultsRes.success && Array.isArray(resultsRes.data) && resultsRes.data.length
        ? resultsRes.data
        : (d.recentTests || []);
    renderScoreTrendChart(chartSource);

    renderRecentTests(d.recentTests || []);
}

window.addEventListener('vivax:themechange', () => {
    if (cachedChartAttempts.length >= 2) {
        renderScoreTrendChart(cachedChartAttempts);
    }
});

document.addEventListener('DOMContentLoaded', async () => {
    const profile = await requireRole('STUDENT');
    if (!profile) return;

    initAppShell('STUDENT', 'dashboard', profile, 'Dashboard');

    const nameEl = document.getElementById('user-name-banner');
    if (nameEl) {
        nameEl.textContent = getGreeting(profile.fullName);
    }

    await loadDashboard();
});
