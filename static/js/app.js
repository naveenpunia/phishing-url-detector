/**
 * ShieldGate - Frontend application logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // Theme Management
    const themeToggleBtn = document.getElementById('theme-toggle');
    const htmlElement = document.documentElement;
    
    // Load persisted theme or default to system preference
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        htmlElement.setAttribute('data-theme', savedTheme);
    } else {
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        htmlElement.setAttribute('data-theme', systemPrefersDark ? 'dark' : 'light');
    }

    themeToggleBtn.addEventListener('click', () => {
        const currentTheme = htmlElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        htmlElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    });

    // Elements
    const scannerForm = document.getElementById('scanner-form');
    const urlInput = document.getElementById('url-input');
    const submitBtn = document.getElementById('submit-btn');
    const submitBtnText = submitBtn.querySelector('.btn-text');
    const submitBtnSpinner = submitBtn.querySelector('.loader-spinner');
    const validationMsg = document.getElementById('validation-msg');
    
    const scanningScreen = document.getElementById('scanning-screen');
    const resultPanel = document.getElementById('result-panel');
    
    const shieldSafe = document.getElementById('shield-safe');
    const shieldSuspicious = document.getElementById('shield-suspicious');
    const scoreVal = document.getElementById('score-val');
    const progressRingBar = document.querySelector('.progress-ring-bar');
    const checklistItems = document.getElementById('checklist-items');
    
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history');

    // Configure SVG Progress Ring
    const radius = progressRingBar.r.baseVal.value;
    const circumference = radius * 2 * Math.PI;
    progressRingBar.style.strokeDasharray = `${circumference} ${circumference}`;
    progressRingBar.style.strokeDashoffset = circumference;

    function setRiskScore(score) {
        scoreVal.textContent = score;
        
        // Color transition for the progress ring based on risk
        let strokeColor = 'var(--accent-blue)';
        if (score < 40) {
            strokeColor = 'var(--accent-green)';
        } else if (score < 70) {
            strokeColor = 'var(--accent-orange)';
        } else {
            strokeColor = 'var(--accent-red)';
        }
        progressRingBar.style.stroke = strokeColor;

        // Animate the stroke-dashoffset
        const offset = circumference - (score / 100) * circumference;
        progressRingBar.style.strokeDashoffset = offset;
    }

    // Client-side quick URL format check
    function validateClientSideUrl(url) {
        if (!url) return false;
        
        let testUrl = url;
        // Prepend protocol if missing to assist URL parser
        if (!testUrl.startsWith('http://') && !testUrl.startsWith('https://')) {
            testUrl = 'http://' + testUrl;
        }
        
        try {
            const parsed = new URL(testUrl);
            return parsed.hostname.length > 0 && parsed.hostname.includes('.');
        } catch (e) {
            return false;
        }
    }

    // History Functions
    function getHistory() {
        const history = localStorage.getItem('scan_history');
        return history ? JSON.parse(history) : [];
    }

    function saveHistory(history) {
        localStorage.setItem('scan_history', JSON.stringify(history));
    }

    function addToHistory(url, status, score) {
        let history = getHistory();
        // Remove duplicate if it already exists
        history = history.filter(item => item.url.toLowerCase() !== url.toLowerCase());
        
        history.unshift({
            url,
            status,
            score,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });
        
        // Limit history to 8 entries
        if (history.length > 8) {
            history.pop();
        }
        
        saveHistory(history);
        renderHistory();
    }

    function renderHistory() {
        const history = getHistory();
        if (history.length === 0) {
            historyList.innerHTML = `
                <div class="empty-history">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="36" height="36">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    <p>No recent scans. Check a URL to start history tracking.</p>
                </div>
            `;
            return;
        }

        historyList.innerHTML = history.map(item => `
            <div class="history-item" data-url="${item.url}">
                <div class="history-url-info">
                    <span class="history-url" title="${item.url}">${item.url}</span>
                    <span class="history-time">${item.timestamp}</span>
                </div>
                <span class="history-badge ${item.status.toLowerCase()}">${item.status}</span>
            </div>
        `).join('');

        // Add event listeners to history items
        document.querySelectorAll('.history-item').forEach(element => {
            element.addEventListener('click', () => {
                const url = element.getAttribute('data-url');
                urlInput.value = url;
                scannerForm.dispatchEvent(new Event('submit'));
            });
        });
    }

    clearHistoryBtn.addEventListener('click', () => {
        saveHistory([]);
        renderHistory();
    });

    // Form submission & Analysis Simulation
    scannerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        let url = urlInput.value.trim();
        validationMsg.classList.add('hidden');

        if (!validateClientSideUrl(url)) {
            validationMsg.textContent = 'Please enter a valid URL (e.g. example.com or https://example.com)';
            validationMsg.classList.remove('hidden');
            return;
        }

        // Disable input during scan
        submitBtn.disabled = true;
        urlInput.disabled = true;
        submitBtnText.classList.add('hidden');
        submitBtnSpinner.classList.remove('hidden');
        
        resultPanel.classList.add('hidden');
        scanningScreen.classList.remove('hidden');

        // Reset scanning steps
        const steps = ['step-1', 'step-2', 'step-3', 'step-4'];
        steps.forEach(id => {
            const el = document.getElementById(id);
            el.className = 'step-item pending';
        });

        // Run scanning animation simulation (visual polish)
        const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
        
        for (let i = 0; i < steps.length; i++) {
            const stepEl = document.getElementById(steps[i]);
            stepEl.className = 'step-item active';
            await delay(400); // Visual step delay
            stepEl.className = 'step-item done';
        }

        try {
            const response = await fetch('/api/check-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Server error occurred during scan.');
            }

            // Hide simulator, display result panel
            scanningScreen.classList.add('hidden');
            resultPanel.classList.remove('hidden');

            // Render status shield
            if (data.status === 'SAFE') {
                shieldSafe.classList.remove('hidden');
                shieldSuspicious.classList.add('hidden');
            } else {
                shieldSafe.classList.add('hidden');
                shieldSuspicious.classList.remove('hidden');
            }

            // Render score
            setRiskScore(data.score);

            // Render checklist breakdown
            checklistItems.innerHTML = data.checks.map(check => {
                const isPass = check.status === 'pass';
                const statusClass = isPass ? 'pass' : `fail severity-${check.severity}`;
                
                // SVG icon choice based on pass/fail
                const statusIcon = isPass 
                    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                         <polyline points="20 6 9 17 4 12"></polyline>
                       </svg>`
                    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                         <circle cx="12" cy="12" r="10"></circle>
                         <line x1="12" y1="8" x2="12" y2="12"></line>
                         <line x1="12" y1="16" x2="12.01" y2="16"></line>
                       </svg>`;

                return `
                    <div class="checklist-item ${statusClass}">
                        <div class="checklist-status">${statusIcon}</div>
                        <div class="checklist-info">
                            <h5>${check.name}</h5>
                            <p>${check.message}</p>
                        </div>
                    </div>
                `;
            }).join('');

            // Save to history list
            addToHistory(data.url, data.status, data.score);

        } catch (err) {
            scanningScreen.classList.add('hidden');
            validationMsg.textContent = err.message || 'Unable to reach the scanning server.';
            validationMsg.classList.remove('hidden');
        } finally {
            // Re-enable form inputs
            submitBtn.disabled = false;
            urlInput.disabled = false;
            submitBtnText.classList.remove('hidden');
            submitBtnSpinner.classList.add('hidden');
        }
    });

    // Initialize history
    renderHistory();
});
