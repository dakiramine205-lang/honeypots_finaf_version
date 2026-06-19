import os
import ipaddress
import logging
from datetime import datetime, timedelta

from flask import Flask, render_template, request, jsonify, redirect, url_for, session
from flask_wtf.csrf import CSRFProtect, generate_csrf
from sqlalchemy import func
from functools import wraps

from models import db, LoginAttempt

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'honeypot-soc-secret-change-in-prod')
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///database.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['WTF_CSRF_ENABLED'] = True
app.config['WTF_CSRF_CHECK_DEFAULT'] = False
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_PERMANENT'] = False

ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')

db.init_app(app)
csrf = CSRFProtect(app)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - HONEYPOT - %(levelname)s - %(message)s'
)

LOCALHOST_IPS = {'127.0.0.1', '::1', 'localhost'}

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('admin_logged_in'):
            return redirect(url_for('admin_login'))
        return f(*args, **kwargs)
    return decorated


def api_login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('admin_logged_in'):
            return jsonify({'error': 'Authentication required', 'redirect': url_for('admin_login')}), 401
        return f(*args, **kwargs)
    return decorated


def exclude_local(query):
    return query.filter(~LoginAttempt.ip_address.in_(LOCALHOST_IPS))


def exclude_admin_creds(query):
    return query.filter(
        ~((LoginAttempt.username == ADMIN_USERNAME) & (LoginAttempt.password == ADMIN_PASSWORD))
    )


def detect_browser(ua, sec_ch_ua=None):
    ua_lower = (ua or '').lower()

    if 'firefox/' in ua_lower:
        if 'tor' in ua_lower:
            return 'Tor Browser'
        return 'Firefox'

    if 'edg/' in ua_lower:
        return 'Edge'

    if 'opr/' in ua_lower:
        return 'Opera'

    if 'safari/' in ua_lower and 'chrome/' not in ua_lower:
        return 'Safari'

    if sec_ch_ua and 'brave' in sec_ch_ua.lower():
        return 'Brave'
    if 'brave' in ua_lower:
        return 'Brave'

    if 'chrome/' in ua_lower:
        if sec_ch_ua:
            s = sec_ch_ua.lower()
            if 'google chrome' in s and 'brave' not in s:
                return 'Chrome'
        return 'Chromium-based Browser'

    if 'chromium' in ua_lower:
        return 'Chromium'

    if sec_ch_ua and 'chromium' in sec_ch_ua.lower():
        return 'Chromium-based Browser'

    return 'Unknown'


def detect_os(ua):
    ua = (ua or '').lower()
    if 'windows nt 11' in ua: return 'Windows 11'
    if 'windows nt 10' in ua: return 'Windows 10'
    if 'windows nt 6.3' in ua: return 'Windows 8.1'
    if 'windows nt 6.1' in ua: return 'Windows 7'
    if 'windows' in ua: return 'Windows'
    if 'mac os x' in ua or 'macintosh' in ua: return 'macOS'
    if 'android' in ua: return 'Android'
    if 'iphone' in ua or 'ipad' in ua or 'ios' in ua: return 'iOS'
    if 'linux' in ua: return 'Linux'
    return 'Unknown'


def classify_ip(ip):
    try:
        addr = ipaddress.ip_address(ip)
        if addr.is_loopback:
            return 'Localhost', 'Local Machine'
        if addr.is_private:
            return 'Local Network', None
    except ValueError:
        pass
    return None, None


@app.route('/debug-browser')
def debug_browser():
    headers = dict(request.headers)
    ua = request.headers.get('User-Agent', '')
    sec = request.headers.get('Sec-CH-UA')
    detected = detect_browser(ua, sec)
    return jsonify({
        'user_agent': ua,
        'sec_ch_ua': sec,
        'sec_ch_ua_mobile': request.headers.get('Sec-CH-UA-Mobile'),
        'sec_ch_ua_platform': request.headers.get('Sec-CH-UA-Platform'),
        'detected_browser': detected,
        'all_headers': {k: v for k, v in sorted(headers.items())}
    })


@app.route('/debug-headers')
def debug_headers():
    ua = request.headers.get('User-Agent', '')
    sec_ch_ua = request.headers.get('Sec-CH-UA')
    sec_ch_ua_full = request.headers.get('Sec-CH-UA-Full-Version-List')
    sec_ch_ua_mobile = request.headers.get('Sec-CH-UA-Mobile')
    sec_ch_ua_platform = request.headers.get('Sec-CH-UA-Platform')
    scheme = request.headers.get('X-Forwarded-Proto', 'http')
    detected = detect_browser(ua, sec_ch_ua)
    return jsonify({
        'access_url': request.url,
        'remote_addr': request.remote_addr,
        'scheme': scheme,
        'User-Agent': ua,
        'Sec-CH-UA': sec_ch_ua,
        'Sec-CH-UA-Full-Version-List': sec_ch_ua_full,
        'Sec-CH-UA-Mobile': sec_ch_ua_mobile,
        'Sec-CH-UA-Platform': sec_ch_ua_platform,
        'detected_browser': detected,
        'explanation': (
            'Sec-CH-UA headers are only sent by browsers over secure contexts (HTTPS) or localhost. '
            'Plain HTTP to a non-localhost IP suppresses all Client Hints. '
            'Without Sec-CH-UA, Brave\'s User-Agent is identical to Chrome\'s, '
            'so detection falls back to "Chromium-based Browser".'
        ),
        'raw_headers': {k: v for k, v in sorted(request.headers.items())}
    })


@app.route('/')
def index():
    return redirect(url_for('honeypot_login'))


@app.route('/login', methods=['GET', 'POST'])
@csrf.exempt
def honeypot_login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '').strip()
        ip_address = request.remote_addr or '0.0.0.0'
        user_agent_str = request.headers.get('User-Agent', '')

        browser = detect_browser(user_agent_str, request.headers.get('Sec-CH-UA'))
        os_name = detect_os(user_agent_str)
        country, city = classify_ip(ip_address)

        count = LoginAttempt.query.filter(
            LoginAttempt.ip_address == ip_address
        ).count()

        attempt = LoginAttempt(
            username=username,
            password=password,
            ip_address=ip_address,
            user_agent=user_agent_str,
            browser=browser,
            os=os_name,
            country=country,
            city=city,
            attempt_number=count + 1,
            timestamp=datetime.utcnow()
        )
        db.session.add(attempt)
        db.session.commit()

        app.logger.info(
            'HONEYPOT | User: %s | IP: %s | Browser: %s | OS: %s | Attempt #%d',
            username, ip_address, browser, os_name, count + 1
        )

        return jsonify({'message': 'Invalid credentials'}), 401

    return render_template('honeypot_login.html')


@app.route('/admin-login', methods=['GET', 'POST'])
def admin_login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '').strip()

        if username == ADMIN_USERNAME and password == ADMIN_PASSWORD:
            session['admin_logged_in'] = True
            session['admin_username'] = username
            app.logger.info('AUTH SUCCESS | Admin: %s | IP: %s', username, request.remote_addr)
            return jsonify({'success': True, 'redirect': url_for('dashboard')})

        app.logger.warning('AUTH FAIL | User: %s | IP: %s', username, request.remote_addr)
        return jsonify({'message': 'Invalid administrator credentials'}), 401

    return render_template('login.html')


@app.route('/logout')
def logout():
    admin_user = session.get('admin_username', 'unknown')
    app.logger.info('AUTH LOGOUT | Admin: %s', admin_user)
    session.clear()
    return redirect(url_for('admin_login'))


@app.route('/dashboard')
@login_required
def dashboard():
    return render_template('dashboard.html')


@app.route('/logs')
@login_required
def logs_page():
    return render_template('logs.html')


@app.route('/about')
@login_required
def about():
    return render_template('about.html')


@app.route('/reports')
@login_required
def reports():
    return render_template('reports.html')


@app.route('/settings')
@login_required
def settings():
    return render_template('settings.html')


@app.route('/api/stats')
@api_login_required
def api_stats():
    now = datetime.utcnow()
    show_local = request.args.get('show_localhost', '').lower() == 'true'

    def filt(query):
        query = exclude_admin_creds(query)
        if not show_local:
            query = exclude_local(query)
        return query

    total = filt(LoginAttempt.query).count()

    today_count = filt(db.session.query(func.count(LoginAttempt.id)).filter(
        func.date(LoginAttempt.timestamp) == func.date('now')
    )).scalar() or 0

    unique_ips = filt(
        db.session.query(LoginAttempt.ip_address).distinct()
    ).count()
    countries_count = filt(
        db.session.query(LoginAttempt.country).distinct()
    ).count()
    seven_days_ago = now - timedelta(days=7)
    active_sessions = filt(
        db.session.query(LoginAttempt.ip_address)
    ).filter(
        LoginAttempt.timestamp >= seven_days_ago
    ).distinct().count()

    usernames = filt(LoginAttempt.query.with_entities(LoginAttempt.username)).all()
    suspicious_set = {'admin', 'root', 'administrator', 'test', 'user', 'guest', 'info', 'support', 'manager', 'server', 'admin123', 'admin1', 'root123', 'superadmin', 'system', 'oracle', 'postgres', 'sa'}
    suspicious_logins = sum(1 for (u,) in usernames if u.lower().strip() in suspicious_set)

    prev_total = filt(LoginAttempt.query.filter(
        LoginAttempt.timestamp < (now - timedelta(days=7))
    )).count() or 1

    last = filt(LoginAttempt.query).order_by(LoginAttempt.timestamp.desc()).first()
    last_activity = last.timestamp.strftime('%Y-%m-%d %H:%M:%S') if last else 'Aucune'

    hour_rows = filt(
        db.session.query(
            func.strftime('%H', LoginAttempt.timestamp).label('hour'),
            func.count(LoginAttempt.id).label('count')
        ).group_by(
            func.strftime('%H', LoginAttempt.timestamp)
        ).order_by(
            func.strftime('%H', LoginAttempt.timestamp)
        )
    ).all()
    hour_map = {r.hour: r.count for r in hour_rows}
    hours_data = []
    for h in range(24):
        hr = f'{h:02d}'
        hours_data.append({'hour': f'{hr}:00', 'count': hour_map.get(hr, 0)})

    days_data = []
    for d in range(6, -1, -1):
        day = now.date() - timedelta(days=d)
        count = filt(LoginAttempt.query.filter(
            func.date(LoginAttempt.timestamp) == day
        )).count()
        days_data.append({'day': day.strftime('%a %d'), 'count': count})

    sparklines = _get_sparklines(show_local)

    top_ips = filt(
        db.session.query(
            LoginAttempt.ip_address,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.ip_address)
    ).order_by(func.count(LoginAttempt.id).desc()
    ).limit(10).all()
    top_ips_data = [{'ip': ip, 'count': c} for ip, c in top_ips]

    top_users = filt(
        db.session.query(
            LoginAttempt.username,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.username)
    ).order_by(func.count(LoginAttempt.id).desc()
    ).limit(10).all()
    top_users_data = [{'username': u or '(empty)', 'count': c} for u, c in top_users]

    browsers = filt(
        db.session.query(
            LoginAttempt.browser,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.browser
        ).order_by(func.count(LoginAttempt.id).desc())
    ).all()
    browser_data = [{'name': b or 'Unknown', 'count': c} for b, c in browsers]

    oses = filt(
        db.session.query(
            LoginAttempt.os,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.os
        ).order_by(func.count(LoginAttempt.id).desc())
    ).all()
    os_data = [{'name': o or 'Unknown', 'count': c} for o, c in oses]

    countries = filt(
        db.session.query(
            LoginAttempt.country,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.country)
    ).order_by(func.count(LoginAttempt.id).desc()).all()
    countries_data = [{'country': c or 'Unknown', 'count': n} for c, n in countries]

    return jsonify({
        'total': total,
        'unique_ips': unique_ips,
        'today_attempts': today_count,
        'countries_count': countries_count,
        'suspicious_logins': suspicious_logins,
        'active_sessions': active_sessions,
        'total_evolution': round((total - prev_total) / prev_total * 100, 1) if prev_total else 0,
        'last_activity': last_activity,
        'hours_data': hours_data,
        'days_data': days_data,
        'sparklines': sparklines,
        'top_ips': top_ips_data,
        'top_usernames': top_users_data,
        'browser_data': browser_data,
        'os_data': os_data,
        'countries_data': countries_data
    })


@app.route('/api/security-summary')
@api_login_required
def api_security_summary():
    show_local = request.args.get('show_localhost', '').lower() == 'true'

    def filt(query):
        query = exclude_admin_creds(query)
        if not show_local:
            query = exclude_local(query)
        return query

    last = filt(LoginAttempt.query).order_by(LoginAttempt.timestamp.desc()).first()
    last_attack_data = None
    if last:
        last_attack_data = {
            'ip': last.ip_address,
            'username': last.username,
            'browser': last.browser or 'Unknown',
            'country': last.country or 'Unknown',
            'os': last.os or 'Unknown',
            'timestamp': last.timestamp.strftime('%Y-%m-%d %H:%M:%S') if last.timestamp else None
        }

    attacker = filt(
        db.session.query(
            LoginAttempt.ip_address,
            func.count(LoginAttempt.id).label('count'),
            func.max(LoginAttempt.timestamp).label('last_seen')
        ).group_by(LoginAttempt.ip_address)
    ).order_by(func.count(LoginAttempt.id).desc()).first()

    most_active_data = None
    if attacker:
        c = attacker.count
        level = 'Critical' if c >= 20 else 'High' if c >= 10 else 'Medium' if c >= 5 else 'Low'
        last_record = LoginAttempt.query.filter_by(ip_address=attacker.ip_address).order_by(LoginAttempt.timestamp.desc()).first()
        attacker_country = last_record.country if last_record and last_record.country else 'Unknown'
        most_active_data = {
            'ip': attacker.ip_address,
            'count': attacker.count,
            'country': attacker_country,
            'last_seen': attacker.last_seen.strftime('%Y-%m-%d %H:%M:%S') if attacker.last_seen else None,
            'threat_level': level
        }

    ip_counts = filt(
        db.session.query(
            LoginAttempt.ip_address,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.ip_address)
    ).all()
    low = sum(1 for _, c in ip_counts if 1 <= c <= 4)
    medium = sum(1 for _, c in ip_counts if 5 <= c <= 9)
    high = sum(1 for _, c in ip_counts if 10 <= c <= 19)
    critical = sum(1 for _, c in ip_counts if c >= 20)

    top_user = filt(
        db.session.query(
            LoginAttempt.username,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.username)
    ).order_by(func.count(LoginAttempt.id).desc()).first()

    top_ip = filt(
        db.session.query(
            LoginAttempt.ip_address,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.ip_address)
    ).order_by(func.count(LoginAttempt.id).desc()).first()

    top_browser = filt(
        db.session.query(
            LoginAttempt.browser,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.browser)
    ).order_by(func.count(LoginAttempt.id).desc()).first()

    top_os = filt(
        db.session.query(
            LoginAttempt.os,
            func.count(LoginAttempt.id).label('count')
        ).group_by(LoginAttempt.os)
    ).order_by(func.count(LoginAttempt.id).desc()).first()

    today_count = filt(db.session.query(func.count(LoginAttempt.id)).filter(
        func.date(LoginAttempt.timestamp) == func.date('now')
    )).scalar() or 0

    countries_count = filt(
        db.session.query(LoginAttempt.country).distinct()
    ).count()

    recent_total = filt(LoginAttempt.query.filter(
        LoginAttempt.timestamp >= (datetime.utcnow() - timedelta(hours=1))
    )).count()

    return jsonify({
        'last_attack': last_attack_data,
        'most_active_attacker': most_active_data,
        'threat_levels': [
            {'level': 'Low Risk', 'count': low, 'color': '#10B981'},
            {'level': 'Medium Risk', 'count': medium, 'color': '#F59E0B'},
            {'level': 'High Risk', 'count': high, 'color': '#EF4444'},
            {'level': 'Critical Risk', 'count': critical, 'color': '#7F1D1D'}
        ],
        'insights': {
            'targeted_username': top_user[0] if top_user else 'N/A',
            'active_ip': top_ip[0] if top_ip else 'N/A',
            'top_browser': top_browser[0] if top_browser else 'N/A',
            'top_os': top_os[0] if top_os else 'N/A',
            'countries_count': countries_count,
            'today_attacks': today_count,
            'recent_1h': recent_total
        },
        'system_status': {
            'db_size': 'Active',
            'uptime': 'Online',
            'last_update': datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S'),
            'total_records': filt(LoginAttempt.query).count(),
            'unique_attackers': filt(db.session.query(LoginAttempt.ip_address).distinct()).count()
        }
    })


def _get_sparklines(show_local=False):
    now = datetime.utcnow()
    points = []
    for i in range(23, -1, -1):
        h = now - timedelta(hours=i)
        q = LoginAttempt.query.filter(
            LoginAttempt.timestamp >= h,
            LoginAttempt.timestamp < (h + timedelta(hours=1))
        )
        q = exclude_admin_creds(q)
        if not show_local:
            q = exclude_local(q)
        points.append(q.count())
    return points


@app.route('/api/trends')
@api_login_required
def api_trends():
    now = datetime.utcnow()
    data = []
    for d in range(29, -1, -1):
        day = now.date() - timedelta(days=d)
        count = exclude_admin_creds(LoginAttempt.query.filter(
            func.date(LoginAttempt.timestamp) == day
        )).count()
        data.append({'date': day.strftime('%d %b'), 'count': count})
    return jsonify(data)


@app.route('/api/logs')
@csrf.exempt
@api_login_required
def api_logs():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 15, type=int)
    search = request.args.get('search', '').strip()
    sort_by = request.args.get('sort_by', 'timestamp')
    sort_order = request.args.get('sort_order', 'desc')

    per_page = min(per_page, 100)

    valid_columns = {
        'id', 'username', 'ip_address', 'browser',
        'os', 'country', 'city', 'region', 'timestamp', 'attempt_number'
    }
    if sort_by not in valid_columns:
        sort_by = 'timestamp'

    query = LoginAttempt.query
    query = exclude_admin_creds(query)

    if search:
        like = f'%{search}%'
        query = query.filter(
            LoginAttempt.username.ilike(like) |
            LoginAttempt.ip_address.ilike(like) |
            LoginAttempt.browser.ilike(like) |
            LoginAttempt.os.ilike(like) |
            LoginAttempt.country.ilike(like) |
            LoginAttempt.city.ilike(like) |
            LoginAttempt.region.ilike(like)
        )

    sort_col = getattr(LoginAttempt, sort_by, LoginAttempt.timestamp)
    query = query.order_by(sort_col.asc() if sort_order == 'asc' else sort_col.desc())

    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    return jsonify({
        'logs': [a.to_dict() for a in pagination.items],
        'total': pagination.total,
        'pages': pagination.pages,
        'current_page': page,
        'per_page': per_page
    })


@app.route('/api/export/csv')
@csrf.exempt
@api_login_required
def api_export_csv():
    import csv
    import io

    search = request.args.get('search', '').strip()
    query = LoginAttempt.query
    query = exclude_admin_creds(query)

    if search:
        like = f'%{search}%'
        query = query.filter(
            LoginAttempt.username.ilike(like) |
            LoginAttempt.ip_address.ilike(like) |
            LoginAttempt.browser.ilike(like) |
            LoginAttempt.os.ilike(like) |
            LoginAttempt.country.ilike(like) |
            LoginAttempt.city.ilike(like) |
            LoginAttempt.region.ilike(like)
        )
    query = query.order_by(LoginAttempt.timestamp.desc())

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Date', 'Username', 'Password', 'IP Address', 'Browser', 'OS', 'Country', 'City', 'Region', 'Attempt #'])
    for a in query.all():
        writer.writerow([
            a.timestamp.strftime('%Y-%m-%d %H:%M:%S') if a.timestamp else '',
            a.username, a.password, a.ip_address,
            a.browser or 'Unknown', a.os or 'Unknown',
            a.country or 'Unknown', a.city or '', a.region or '',
            a.attempt_number
        ])

    response = app.response_class(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': 'attachment;filename=honeypot_logs.csv'}
    )
    return response


@app.route('/api/csrf-token')
def csrf_token():
    return jsonify({'csrf_token': generate_csrf()})


@app.route('/api/delete-all', methods=['POST'])
@csrf.exempt
@api_login_required
def api_delete_all():
    try:
        total = LoginAttempt.query.count()
        admin_user = request.form.get('username', request.headers.get('X-Admin-User', 'unknown'))

        LoginAttempt.query.delete()
        db.session.commit()

        app.logger.info(
            'AUDIT | Admin: %s | Action: Delete All Data | Records removed: %d | Timestamp: %s',
            admin_user, total, datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
        )

        return jsonify({'success': True, 'message': 'All data deleted successfully', 'removed': total})
    except Exception as e:
        db.session.rollback()
        app.logger.error('DELETE ALL FAILED: %s', str(e))
        return jsonify({'success': False, 'message': str(e)}), 500


@app.route('/api/clean-test-data', methods=['POST'])
@csrf.exempt
@api_login_required
def api_clean_test_data():
    try:
        admin_user = request.form.get('username', request.headers.get('X-Admin-User', 'unknown'))
        localhost = LoginAttempt.query.filter(
            LoginAttempt.ip_address.in_(LOCALHOST_IPS)
        ).delete(synchronize_session=False)
        admin_records = LoginAttempt.query.filter(
            LoginAttempt.username == 'admin',
            LoginAttempt.password == 'admin123'
        ).delete(synchronize_session=False)
        db.session.commit()
        total = localhost + admin_records
        app.logger.info(
            'AUDIT | Admin: %s | Action: Clean Test Data | Localhost: %d | Admin records: %d | Timestamp: %s',
            admin_user, localhost, admin_records, datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')
        )
        return jsonify({'success': True, 'message': f'Removed {total} test records', 'removed': total})
    except Exception as e:
        db.session.rollback()
        app.logger.error('CLEAN TEST DATA FAILED: %s', str(e))
        return jsonify({'success': False, 'message': str(e)}), 500


@app.after_request
def add_security_headers(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    return response


@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Page non trouvée'}), 404


@app.errorhandler(500)
def server_error(e):
    app.logger.error('Server error: %s', str(e))
    return jsonify({'error': 'Erreur interne du serveur'}), 500


@app.context_processor
def inject_now():
    return {'now': datetime.utcnow()}


if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        from sqlalchemy import inspect
        inspector = inspect(db.engine)
        cols = [c['name'] for c in inspector.get_columns('login_attempts')]
        if 'city' not in cols:
            db.session.execute('ALTER TABLE login_attempts ADD COLUMN city VARCHAR(100)')
        if 'region' not in cols:
            db.session.execute('ALTER TABLE login_attempts ADD COLUMN region VARCHAR(100)')
        db.session.commit()
        app.logger.info('Database initialized successfully')
    app.run(debug=True, host='0.0.0.0', port=5000)
