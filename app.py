import os
import re
from urllib.parse import urlparse
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)

# List of suspicious keywords frequently used in phishing attacks
SUSPICIOUS_KEYWORDS = [
    'login', 'verify', 'bank', 'secure', 'signin', 'update', 'paypal',
    'wallet', 'ebayisapi', 'webscr', 'account', 'support', 'free',
    'bonus', 'giftcard', 'claim', 'service', 'security', 'billing'
]

def is_ip_address(hostname):
    """Check if the hostname is an IP address (IPv4)."""
    # Simple regex for IPv4
    ip_pattern = r'^(\d{1,3}\.){3}\d{1,3}$'
    return bool(re.match(ip_pattern, hostname))

def validate_url_format(url):
    """Validate that the URL starts with http:// or https:// and has a basic domain format."""
    # Matches http:// or https:// followed by a valid domain character set and TLD
    url_pattern = r'^https?://[^\s/$.?#].[^\s]*$'
    return bool(re.match(url_pattern, url))

def analyze_url(url):
    """
    Analyzes a URL using rule-based heuristics and returns a detailed report
    with a calculated risk score.
    """
    if not validate_url_format(url):
        return {
            'valid': False,
            'error': 'Invalid URL format. Please ensure it starts with http:// or https://'
        }

    parsed = urlparse(url)
    hostname = parsed.hostname or ''
    path = parsed.path or ''
    query = parsed.query or ''
    
    # Heuristics checks
    has_at_symbol = '@' in url
    is_http = parsed.scheme == 'http'
    is_host_ip = is_ip_address(hostname)
    
    # Check for keywords in domain, path, or query
    found_keywords = [kw for kw in SUSPICIOUS_KEYWORDS if kw in url.lower()]
    
    # Check URL length
    is_long_url = len(url) > 75
    
    # Check subdomain count (excluding 'www')
    subdomains = [part for part in hostname.split('.') if part and part != 'www']
    has_many_subdomains = len(subdomains) > 3
    
    # Check for dashes/hyphens in the domain name
    has_dash_in_domain = '-' in hostname

    # Calculate Suspicion Score
    score = 0
    checks = []

    # 1. Protocol check
    if is_http:
        score += 25
        checks.append({
            'name': 'Insecure Protocol',
            'status': 'fail',
            'message': 'Uses insecure HTTP instead of HTTPS.',
            'severity': 'medium'
        })
    else:
        checks.append({
            'name': 'Secure Protocol',
            'status': 'pass',
            'message': 'Uses HTTPS protocol.',
            'severity': 'low'
        })

    # 2. At symbol check
    if has_at_symbol:
        score += 30
        checks.append({
            'name': '@ Symbol Presence',
            'status': 'fail',
            'message': 'Contains "@" symbol, which can be used to mask the actual domain.',
            'severity': 'high'
        })
    else:
        checks.append({
            'name': '@ Symbol Check',
            'status': 'pass',
            'message': 'No "@" symbol detected.',
            'severity': 'low'
        })

    # 3. IP address check
    if is_host_ip:
        score += 30
        checks.append({
            'name': 'IP Address Hostname',
            'status': 'fail',
            'message': f'Hostname is an IP address ({hostname}) rather than a domain name.',
            'severity': 'high'
        })
    else:
        checks.append({
            'name': 'Hostname Format',
            'status': 'pass',
            'message': 'Uses a standard domain name instead of a raw IP address.',
            'severity': 'low'
        })

    # 4. Keyword check
    if found_keywords:
        kw_penalty = min(15 * len(found_keywords), 45)
        score += kw_penalty
        checks.append({
            'name': 'Suspicious Keywords',
            'status': 'fail',
            'message': f"Contains phishing-related keywords: {', '.join(found_keywords)}",
            'severity': 'medium'
        })
    else:
        checks.append({
            'name': 'Keyword Safety',
            'status': 'pass',
            'message': 'No common phishing keywords found.',
            'severity': 'low'
        })

    # 5. URL length check
    if is_long_url:
        score += 15
        checks.append({
            'name': 'URL Length',
            'status': 'fail',
            'message': f'URL is excessively long ({len(url)} characters).',
            'severity': 'low'
        })
    else:
        checks.append({
            'name': 'URL Length',
            'status': 'pass',
            'message': f'URL length is within normal range ({len(url)} characters).',
            'severity': 'low'
        })

    # 6. Subdomain check
    if has_many_subdomains:
        score += 20
        checks.append({
            'name': 'Subdomain Abuse',
            'status': 'fail',
            'message': f'Excessive number of subdomains detected ({len(subdomains)} levels).',
            'severity': 'medium'
        })
    else:
        checks.append({
            'name': 'Subdomain Check',
            'status': 'pass',
            'message': 'Subdomain depth is within safe limits.',
            'severity': 'low'
        })

    # 7. Hyphen check
    if has_dash_in_domain:
        score += 15
        checks.append({
            'name': 'Hyphenated Domain',
            'status': 'fail',
            'message': 'Domain contains hyphens, often used to impersonate brand names.',
            'severity': 'low'
        })
    else:
        checks.append({
            'name': 'Domain Character Check',
            'status': 'pass',
            'message': 'No suspicious hyphens found in domain name.',
            'severity': 'low'
        })

    # Final score cap at 100
    score = min(score, 100)
    
    # Classify status based on score
    # Safe if score < 40 and no high severity failures
    high_severity_failures = any(c['status'] == 'fail' and c['severity'] == 'high' for c in checks)
    
    if score >= 40 or high_severity_failures:
        status = 'SUSPICIOUS'
    else:
        status = 'SAFE'

    return {
        'valid': True,
        'url': url,
        'hostname': hostname,
        'score': score,
        'status': status,
        'checks': checks
    }

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/check-url', methods=['POST'])
def check_url():
    data = request.get_json() or {}
    url = data.get('url', '').strip()
    
    if not url:
        return jsonify({'error': 'URL is required'}), 400
        
    # Prepend http:// if no protocol scheme is specified to assist validation
    if not url.startswith(('http://', 'https://')):
        url = 'http://' + url

    result = analyze_url(url)
    
    if not result['valid']:
        return jsonify({'error': result['error']}), 400
        
    return jsonify(result)

if __name__ == '__main__':
    # Bind to 0.0.0.0 and port 5000
    app.run(host='0.0.0.0', port=5000, debug=True)
