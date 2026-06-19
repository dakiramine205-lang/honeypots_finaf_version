Chart.defaults.color = '#9aa0a6';
Chart.defaults.borderColor = 'rgba(255,255,255,0.04)';
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.animation.duration = 800;
Chart.defaults.animation.easing = 'easeOutQuart';
Chart.defaults.responsive = true;
Chart.defaults.maintainAspectRatio = true;

var chartInstances = {};

function destroyChart(id) {
    if (chartInstances[id]) {
        chartInstances[id].destroy();
        delete chartInstances[id];
    }
}

function createChart(id, config) {
    destroyChart(id);
    var canvas = document.getElementById(id);
    if (!canvas) return null;
    chartInstances[id] = new Chart(canvas.getContext('2d'), config);
    return chartInstances[id];
}

var COLORS = {
    cyan: '#00bcd4',
    green: '#00c853',
    orange: '#ff9100',
    violet: '#7c4dff',
    red: '#ff1744',
    muted: '#5f6368'
};

function makeGradient(ctx, color, height) {
    var g = ctx.createLinearGradient(0, 0, 0, height || 200);
    g.addColorStop(0, color + '33');
    g.addColorStop(1, color + '00');
    return g;
}

function tooltipOpts() {
    return {
        backgroundColor: 'rgba(11,14,20,0.92)',
        titleColor: '#e8eaed',
        bodyColor: '#9aa0a6',
        borderColor: 'rgba(255,255,255,0.08)',
        borderWidth: 1,
        cornerRadius: 6,
        padding: 8,
        titleFont: { size: 11, weight: '600' },
        bodyFont: { size: 11 }
    };
}

function scaleOpts(isX, extra) {
    var o = {
        grid: { color: 'rgba(255,255,255,0.03)' },
        ticks: { font: { size: 9 }, color: '#5f6368', maxTicksLimit: isX ? 8 : 6 }
    };
    if (!isX) o.beginAtZero = true;
    if (extra) Object.assign(o, extra);
    return o;
}

function renderAttackTimeline(data) {
    var colors = data.map(function(d) {
        return d.count > 0 ? COLORS.cyan : 'rgba(255,255,255,0.04)';
    });
    createChart('attackTimelineChart', {
        type: 'bar',
        data: {
            labels: data.map(function(d) { return d.day; }),
            datasets: [{
                label: 'Attacks',
                data: data.map(function(d) { return d.count; }),
                backgroundColor: colors,
                borderColor: colors.map(function() { return COLORS.cyan; }),
                borderWidth: 1,
                borderRadius: 3,
                borderSkipped: false,
                hoverBackgroundColor: COLORS.cyan + '66'
            }]
        },
        options: {
            plugins: { legend: { display: false }, tooltip: tooltipOpts() },
            scales: { x: scaleOpts(true), y: scaleOpts(false, { ticks: { precision: 0 } }) },
            interaction: { intersect: false, mode: 'index' }
        }
    });
}

function renderHourlyChart(data) {
    var canvas = document.getElementById('hourlyChart');
    var noData = document.getElementById('noHourlyData');
    if (noData) noData.style.display = 'none';
    if (!canvas) return;
    if (!data || data.length === 0 || data.every(function(d) { return d.count === 0; })) {
        destroyChart('hourlyChart');
        if (noData) noData.style.display = 'block';
        return;
    }
    createChart('hourlyChart', {
        type: 'line',
        data: {
            labels: data.map(function(d) { return d.hour; }),
            datasets: [{
                label: 'Attempts',
                data: data.map(function(d) { return d.count; }),
                borderColor: COLORS.violet,
                backgroundColor: function(ctx) { return makeGradient(ctx.chart.ctx, COLORS.violet, 160); },
                fill: true,
                tension: 0.35,
                pointRadius: 2,
                pointBackgroundColor: COLORS.violet,
                pointBorderColor: COLORS.violet,
                pointHoverRadius: 5,
                borderWidth: 2
            }]
        },
        options: {
            plugins: { legend: { display: false }, tooltip: tooltipOpts() },
            scales: { x: scaleOpts(true, { ticks: { maxTicksLimit: 8 } }), y: scaleOpts(false, { ticks: { precision: 0 } }) },
            interaction: { intersect: false, mode: 'index' }
        }
    });
}

function renderTopCountries(data) {
    var canvas = document.getElementById('topCountriesChart');
    var noData = document.getElementById('noCountriesData');
    if (noData) noData.style.display = 'none';
    if (!canvas) return;
    if (!data || data.length === 0) {
        destroyChart('topCountriesChart');
        if (noData) noData.style.display = 'block';
        return;
    }
    var colors = ['rgba(0,188,212,0.8)','rgba(0,188,212,0.7)','rgba(0,188,212,0.6)','rgba(0,188,212,0.5)','rgba(0,188,212,0.4)','rgba(0,188,212,0.35)','rgba(0,188,212,0.3)','rgba(0,188,212,0.25)','rgba(0,188,212,0.2)','rgba(0,188,212,0.15)'];
    createChart('topCountriesChart', {
        type: 'bar',
        data: {
            labels: data.map(function(d) { return d.country; }),
            datasets: [{
                label: 'Attacks',
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(_, i) { return colors[i % colors.length]; }),
                borderColor: COLORS.cyan,
                borderWidth: 1,
                borderRadius: 3,
                borderSkipped: false,
                hoverBackgroundColor: 'rgba(0,188,212,0.9)'
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: tooltipOpts() },
            scales: { x: scaleOpts(false, { ticks: { precision: 0 } }), y: scaleOpts(true, { grid: { display: false } }) },
            interaction: { intersect: false, mode: 'index' }
        }
    });
}

function renderTopUsernames(data) {
    var colors = ['rgba(255,23,68,0.8)','rgba(255,23,68,0.7)','rgba(255,23,68,0.6)','rgba(255,23,68,0.5)','rgba(255,23,68,0.4)','rgba(255,23,68,0.35)','rgba(255,23,68,0.3)','rgba(255,23,68,0.25)','rgba(255,23,68,0.2)','rgba(255,23,68,0.15)'];
    createChart('topUsernamesChart', {
        type: 'bar',
        data: {
            labels: data.map(function(d) { return d.username; }),
            datasets: [{
                label: 'Attempts',
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(_, i) { return colors[i % colors.length]; }),
                borderColor: COLORS.red,
                borderWidth: 1,
                borderRadius: 3,
                borderSkipped: false,
                hoverBackgroundColor: 'rgba(255,23,68,0.9)'
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: tooltipOpts() },
            scales: { x: scaleOpts(false, { ticks: { precision: 0 } }), y: scaleOpts(true, { grid: { display: false } }) },
            interaction: { intersect: false, mode: 'index' }
        }
    });
}

function renderOsChart(data) {
    var colors = ['#00c853', '#00bcd4', '#ff9100', '#7c4dff', '#ff1744', '#5f6368'];
    createChart('osChart', {
        type: 'doughnut',
        data: {
            labels: data.map(function(d) { return d.name; }),
            datasets: [{
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(_, i) { return colors[i % colors.length]; }),
                borderColor: '#131821',
                borderWidth: 2,
                hoverOffset: 6
            }]
        },
        options: {
            cutout: '72%',
            plugins: {
                legend: { position: 'right', labels: { padding: 8, usePointStyle: true, pointStyle: 'circle', font: { size: 10 }, color: '#9aa0a6' } },
                tooltip: tooltipOpts()
            }
        }
    });
}

function renderBrowserChart(data) {
    var colors = ['#00bcd4', '#ff9100', '#00c853', '#7c4dff', '#ff1744', '#5f6368'];
    createChart('browserChart', {
        type: 'doughnut',
        data: {
            labels: data.map(function(d) { return d.name; }),
            datasets: [{
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(_, i) { return colors[i % colors.length]; }),
                borderColor: '#131821',
                borderWidth: 2,
                hoverOffset: 6
            }]
        },
        options: {
            cutout: '72%',
            plugins: {
                legend: { position: 'right', labels: { padding: 8, usePointStyle: true, pointStyle: 'circle', font: { size: 10 }, color: '#9aa0a6' } },
                tooltip: tooltipOpts()
            }
        }
    });
}

function renderTopIps(data) {
    var colors = ['rgba(0,188,212,0.8)','rgba(0,188,212,0.7)','rgba(0,188,212,0.6)','rgba(0,188,212,0.5)','rgba(0,188,212,0.4)','rgba(0,188,212,0.35)','rgba(0,188,212,0.3)','rgba(0,188,212,0.25)','rgba(0,188,212,0.2)','rgba(0,188,212,0.15)'];
    createChart('topIpsChart', {
        type: 'bar',
        data: {
            labels: data.map(function(d) { return d.ip; }),
            datasets: [{
                label: 'Attempts',
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(_, i) { return colors[i % colors.length]; }),
                borderColor: COLORS.cyan,
                borderWidth: 1,
                borderRadius: 3,
                borderSkipped: false,
                hoverBackgroundColor: 'rgba(0,188,212,0.9)'
            }]
        },
        options: {
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: tooltipOpts() },
            scales: { x: scaleOpts(false, { ticks: { precision: 0 } }), y: scaleOpts(true, { grid: { display: false } }) },
            interaction: { intersect: false, mode: 'index' }
        }
    });
}

function renderThreatLevelChart(data) {
    var canvas = document.getElementById('threatLevelChart');
    var noData = document.getElementById('noThreatData');
    if (noData) noData.style.display = 'none';
    if (!canvas) return;
    if (!data || data.length === 0 || data.every(function(d) { return d.count === 0; })) {
        destroyChart('threatLevelChart');
        if (noData) noData.style.display = 'block';
        return;
    }
    createChart('threatLevelChart', {
        type: 'doughnut',
        data: {
            labels: data.map(function(d) { return d.level; }),
            datasets: [{
                data: data.map(function(d) { return d.count; }),
                backgroundColor: data.map(function(d) { return d.color; }),
                borderColor: '#131821',
                borderWidth: 2,
                hoverOffset: 8
            }]
        },
        options: {
            cutout: '68%',
            plugins: {
                legend: { position: 'bottom', labels: { padding: 10, usePointStyle: true, pointStyle: 'circle', font: { size: 10 }, color: '#9aa0a6' } },
                tooltip: Object.assign(tooltipOpts(), {
                    callbacks: {
                        label: function(ctx) {
                            var total = ctx.dataset.data.reduce(function(a, b) { return a + b; }, 0);
                            var pct = total > 0 ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                            return ctx.label + ': ' + ctx.parsed + ' IPs (' + pct + '%)';
                        }
                    }
                })
            }
        }
    });
}

function renderSecurityInsights(data) {
    var el = document.getElementById('securityInsightsContent');
    if (!el) return;
    if (!data) {
        el.innerHTML = '<div class="info-placeholder"><i class="bi bi-hourglass-split"></i> Loading...</div>';
        return;
    }
    el.innerHTML =
        '<div class="insights-grid">' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-person"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Most Targeted</span>' +
                    '<span class="insight-value">' + escapeHtml(data.targeted_username) + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-router"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Active IP</span>' +
                    '<span class="insight-value mono">' + escapeHtml(data.active_ip) + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-browser-chrome"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Top Browser</span>' +
                    '<span class="insight-value">' + escapeHtml(data.top_browser) + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-pc-display"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Top OS</span>' +
                    '<span class="insight-value">' + escapeHtml(data.top_os) + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-globe2"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Countries</span>' +
                    '<span class="insight-value">' + data.countries_count.toLocaleString() + '</span>' +
                '</div>' +
            '</div>' +
            '<div class="insight-item">' +
                '<div class="insight-icon"><i class="bi bi-activity"></i></div>' +
                '<div class="insight-info">' +
                    '<span class="insight-label">Today</span>' +
                    '<span class="insight-value">' + data.today_attacks.toLocaleString() + '</span>' +
                '</div>' +
            '</div>' +
        '</div>';
}

function renderSystemStatus(data) {
    var el = document.getElementById('systemStatusContent');
    if (!el) return;
    if (!data) {
        el.innerHTML = '<div class="info-placeholder"><i class="bi bi-hourglass-split"></i> Loading...</div>';
        return;
    }
    el.innerHTML =
        '<div class="status-grid">' +
            '<div class="status-item">' +
                '<div class="status-left"><span class="status-indicator online"></span><span class="status-label">Database</span></div>' +
                '<span class="status-value">' + escapeHtml(data.db_size) + '</span>' +
            '</div>' +
            '<div class="status-item">' +
                '<div class="status-left"><span class="status-indicator online"></span><span class="status-label">API Status</span></div>' +
                '<span class="status-value">' + escapeHtml(data.uptime) + '</span>' +
            '</div>' +
            '<div class="status-item">' +
                '<div class="status-left"><span class="status-indicator' + (data.total_records > 0 ? ' online' : ' warning') + '"></span><span class="status-label">Total Records</span></div>' +
                '<span class="status-value mono">' + data.total_records.toLocaleString() + '</span>' +
            '</div>' +
            '<div class="status-item">' +
                '<div class="status-left"><span class="status-indicator online"></span><span class="status-label">Unique Attackers</span></div>' +
                '<span class="status-value mono">' + data.unique_attackers.toLocaleString() + '</span>' +
            '</div>' +
            '<div class="status-item">' +
                '<div class="status-left"><span class="status-indicator online"></span><span class="status-label">Last Updated</span></div>' +
                '<span class="status-value mono" style="font-size:11px;">' + formatTimestamp(data.last_update) + '</span>' +
            '</div>' +
        '</div>';
}

var _lastAttackId = 0;

function checkNewAttacks(logs) {
    if (!logs || logs.length === 0) return;
    var maxId = 0, newest;
    logs.forEach(function(log) {
        if (log.id > maxId) { maxId = log.id; newest = log; }
    });
    if (_lastAttackId === 0) { _lastAttackId = maxId; return; }
    if (maxId > _lastAttackId) {
        _lastAttackId = maxId;
        if (newest) {
            var msg = 'New Attack Detected\nUsername: ' + (newest.username || 'Unknown') + '\nIP: ' + (newest.ip_address || 'Unknown');
            showToast(msg, 'danger');
        }
    }
}

function renderSparkline(canvasId, data, color) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!data || data.length < 2) return;
    var max = Math.max(1, Math.max.apply(null, data));
    var min = Math.min.apply(null, data);
    var range = max - min || 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    var step = w / (data.length - 1);
    data.forEach(function(val, i) {
        var x = i * step, y = h - ((val - min) / range) * (h - 4) - 2;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    var r = parseInt(color.slice(1,3), 16), g = parseInt(color.slice(3,5), 16), b = parseInt(color.slice(5,7), 16);
    ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.08)';
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
}
