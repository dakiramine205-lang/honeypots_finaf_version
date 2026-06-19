document.addEventListener('DOMContentLoaded', function () {
    initSidebar();
    initClock();
    initSearchDebounce();
    setActiveNav();
    initDeleteModal();
});

function initSidebar() {
    var toggleBtn = document.getElementById('sidebarToggle');
    var sidebar = document.getElementById('sidebar');
    var content = document.getElementById('content');
    if (toggleBtn && sidebar) {
        toggleBtn.addEventListener('click', function () {
            if (window.innerWidth <= 992) {
                sidebar.classList.toggle('show');
            } else {
                sidebar.classList.toggle('hidden');
                if (content) content.classList.toggle('expanded');
            }
        });
    }
    document.addEventListener('click', function (e) {
        if (window.innerWidth <= 992 && sidebar && !sidebar.contains(e.target) && e.target !== toggleBtn) {
            sidebar.classList.remove('show');
        }
    });
}

function initClock() {
    var clockEl = document.getElementById('clock');
    if (!clockEl) return;
    function update() {
        var now = new Date();
        clockEl.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');
    }
    update();
    setInterval(update, 1000);
}

function initSearchDebounce() {
    var searchInput = document.getElementById('searchInput');
    if (!searchInput) return;
    var timer;
    searchInput.addEventListener('input', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
            var evt = new CustomEvent('search', { detail: { query: searchInput.value } });
            document.dispatchEvent(evt);
        }, 400);
    });
}

function setActiveNav() {
    var path = window.location.pathname;
    document.querySelectorAll('.nav-item').forEach(function (item) {
        var href = item.getAttribute('href');
        if (href && path.startsWith(href)) {
            item.classList.add('active');
        }
    });
}

function initDeleteModal() {
    var modal = document.getElementById('deleteModal');
    if (!modal) return;
    document.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.classList.remove('show');
            var input = document.getElementById('deleteConfirmInput');
            if (input) input.value = '';
            var btn = document.getElementById('confirmDeleteBtn');
            if (btn) { btn.disabled = true; btn.classList.remove('active'); }
        }
    });
}

window.generatePDF = function () {
    var btn = document.getElementById('pdfReportBtn');
    if (!btn) return;
    var orig = btn.innerHTML;
    btn.innerHTML = '<span class="loading-spinner"></span>';
    btn.disabled = true;
    var now = new Date();
    var filename = 'Security_Report_' + now.getFullYear() + '_' + String(now.getMonth()+1).padStart(2,'0') + '_' + String(now.getDate()).padStart(2,'0') + '.pdf';
    var content = document.getElementById('statsRow');
    if (!content) { btn.innerHTML = orig; btn.disabled = false; return; }
    var originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'visible';
    var clone = content.cloneNode(true);
    var wrapper = document.createElement('div');
    wrapper.style.cssText = 'position:absolute;top:-9999px;left:0;width:' + content.scrollWidth + 'px;padding:24px;background:#0b0e14;';
    wrapper.appendChild(clone);
    document.body.appendChild(wrapper);
    html2canvas(wrapper, { scale: 2, useCORS: true, logging: false, backgroundColor: '#0b0e14', width: content.scrollWidth, height: content.scrollHeight })
        .then(function (canvas) {
            document.body.removeChild(wrapper);
            document.body.style.overflow = originalOverflow;
            var imgData = canvas.toDataURL('image/png');
            var pdf = new jspdf.jsPDF('l', 'mm', 'a4');
            var pdfWidth = pdf.internal.pageSize.getWidth();
            var pdfHeight = (canvas.height * pdfWidth) / canvas.width;
            var pageHeight = pdf.internal.pageSize.getHeight();
            if (pdfHeight > pageHeight) { var ratio = pageHeight / pdfHeight; pdfWidth = pdfWidth * ratio; pdfHeight = pageHeight; }
            pdf.setFontSize(16); pdf.setTextColor('#00bcd4'); pdf.text('Honeypot SOC - Security Report', 14, 10);
            pdf.setFontSize(10); pdf.setTextColor('#9aa0a6'); pdf.text('Generated: ' + now.toISOString().slice(0,10), 14, 16);
            pdf.addImage(imgData, 'PNG', 14, 22, pdfWidth, Math.min(pdfHeight, pageHeight - 32));
            pdf.save(filename);
            btn.innerHTML = '<i class="bi bi-check-circle"></i> Done!';
            setTimeout(function () { btn.innerHTML = orig; btn.disabled = false; }, 2000);
        })
        .catch(function (err) {
            document.body.removeChild(wrapper);
            document.body.style.overflow = originalOverflow;
            btn.innerHTML = orig; btn.disabled = false;
            showToast('PDF failed: ' + err.message, 'danger');
        });
};

window.togglePresentationMode = function () {
    var active = document.body.classList.toggle('presentation-mode');
    localStorage.setItem('presentationMode', active ? 'true' : 'false');
    updatePresentBtn(active);
    showToast(active ? 'Presentation Mode activated' : 'Presentation Mode deactivated', 'info');
};

function updatePresentBtn(active) {
    var btn = document.getElementById('presentationToggle');
    if (!btn) return;
    if (active) {
        btn.innerHTML = '<i class="bi bi-easel-fill"></i><span class="nav-btn-label">Present</span>';
        btn.style.borderColor = 'var(--cyan)';
        btn.style.color = 'var(--cyan)';
    } else {
        btn.innerHTML = '<i class="bi bi-easel"></i><span class="nav-btn-label">Present</span>';
        btn.style.borderColor = '';
        btn.style.color = '';
    }
}

(function initPresentationMode() {
    if (localStorage.getItem('presentationMode') === 'true') {
        document.body.classList.add('presentation-mode');
        updatePresentBtn(true);
    }
})();

window.exportCSV = function (e) {
    e.preventDefault();
    var search = document.getElementById('searchInput') ? document.getElementById('searchInput').value : '';
    window.location.href = '/api/export/csv' + (search ? '?search=' + encodeURIComponent(search) : '');
};

window.formatTimestamp = function (ts) {
    if (!ts) return '-';
    var d = new Date(ts.replace(' ', 'T') + 'Z');
    if (isNaN(d.getTime())) return ts;
    return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + ' ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
};

window.truncate = function (str, len) {
    if (!str) return '-';
    return str.length > len ? str.substring(0, len) + '...' : str;
};

window.escapeHtml = function (text) {
    if (!text) return '';
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(text));
    return div.innerHTML;
};

window.getBrowserTag = function (browser) {
    var b = (browser || '').toLowerCase();
    if (b === 'brave') return '<span class="tag" style="background:rgba(255,145,0,0.12);color:#ff9100;">Brave</span>';
    if (b === 'edge') return '<span class="tag tag-violet">Edge</span>';
    if (b === 'chrome') return '<span class="tag tag-cyan">Chrome</span>';
    if (b === 'firefox') return '<span class="tag tag-orange">Firefox</span>';
    if (b === 'safari') return '<span class="tag tag-green">Safari</span>';
    if (b === 'opera') return '<span class="tag tag-red">Opera</span>';
    if (b === 'tor browser') return '<span class="tag" style="background:rgba(124,77,255,0.12);color:#7c4dff;">Tor Browser</span>';
    if (b === 'chromium') return '<span class="tag" style="background:rgba(95,99,104,0.12);color:#9aa0a6;">Chromium</span>';
    if (b.indexOf('chromium') > -1) return '<span class="tag" style="background:rgba(95,99,104,0.12);color:#9aa0a6;">Chromium-based</span>';
    return '<span class="tag" style="background:rgba(95,99,104,0.12);color:#9aa0a6;">' + escapeHtml(browser) + '</span>';
};

window.getOsTag = function (os) {
    var o = (os || '').toLowerCase();
    if (o.indexOf('windows') > -1) return '<span class="tag tag-cyan">Windows</span>';
    if (o.indexOf('linux') > -1) return '<span class="tag tag-orange">Linux</span>';
    if (o.indexOf('mac') > -1) return '<span class="tag" style="background:rgba(95,99,104,0.12);color:#9aa0a6;">macOS</span>';
    if (o.indexOf('android') > -1) return '<span class="tag tag-green">Android</span>';
    if (o.indexOf('ios') > -1 || o.indexOf('iphone') > -1) return '<span class="tag tag-green">iOS</span>';
    return '<span class="tag" style="background:rgba(95,99,104,0.12);color:#9aa0a6;">' + escapeHtml(os) + '</span>';
};

window.cleanTestData = function () {
    var btn = document.getElementById('cleanTestBtn');
    var orig = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="loading-spinner" style="width:14px;height:14px;border-width:2px;"></span> Cleaning...';
    }
    fetch('/api/clean-test-data', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json' }
    })
    .then(function(r) { if (r.status === 401) { window.location.href = '/admin-login'; throw new Error('Session expired'); } return r.json(); })
    .then(function(data) {
        if (data.success) {
            if (btn) btn.innerHTML = '<i class="bi bi-check-circle"></i> ' + data.message;
            showToast(data.message, 'success');
            setTimeout(function() { window.location.reload(); }, 1200);
        } else throw new Error(data.message);
    })
    .catch(function(err) {
        if (btn) { btn.disabled = false; btn.innerHTML = orig; }
        showToast('Clean failed: ' + err.message, 'danger');
    });
};

window.showToast = function (message, type) {
    type = type || 'danger';
    var container = document.getElementById('toastContainer');
    if (!container) return;
    var icons = { success: '\u2713', danger: '\u2717', warning: '\u26A0', info: '\u2139' };
    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type + ' fade-in';
    toast.innerHTML = '<span>' + (icons[type] || '\u2139') + '</span> ' + escapeHtml(message);
    container.appendChild(toast);
    setTimeout(function () { toast.style.opacity = '0'; setTimeout(function () { toast.remove(); }, 250); }, 3500);
};
