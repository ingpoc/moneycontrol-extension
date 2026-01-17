// ============================================
// POPUP SCRIPT - Main UI logic
// ============================================

let scanData = {
  profitGrowth: null,
  salesGrowth: null,
  tripleDhamaka: null,
  increasingNPM: null
};

// Initialize popup
document.addEventListener('DOMContentLoaded', function() {
  loadStoredData();
  setupEventListeners();
  checkCurrentPage();
});

// Load data from storage
function loadStoredData() {
  chrome.storage.local.get(['scanData', 'lastScanTime'], function(result) {
    if (result.scanData) {
      scanData = result.scanData;
      updateUI();
    }
    if (result.lastScanTime) {
      document.getElementById('lastScanTime').textContent =
        new Date(result.lastScanTime).toLocaleString();
    }
  });
}

// Setup event listeners
function setupEventListeners() {
  document.getElementById('scanCurrentPage').addEventListener('click', scanCurrentPage);
  document.getElementById('scanAllPages').addEventListener('click', scanAllPages);
  document.getElementById('exportCSV').addEventListener('click', exportToCSV);
  document.getElementById('viewHistory').addEventListener('click', viewHistory);
  document.getElementById('clearData').addEventListener('click', clearAllData);
}

// Check if current tab is on a scanner page
function checkCurrentPage() {
  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    if (tabs[0] && tabs[0].url && tabs[0].url.indexOf('moneycontrol.com/stock-scanner') > -1) {
      document.getElementById('statusText').textContent = 'Scanner page detected';
      document.getElementById('statusIndicator').style.background = '#4ade80';
    } else {
      document.getElementById('statusText').textContent = 'Navigate to scanner page';
      document.getElementById('statusIndicator').style.background = '#f59e0b';
    }
  });
}

// Scan current page
function scanCurrentPage() {
  updateStatus('Scanning...', '#3b82f6');

  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    chrome.tabs.sendMessage(tabs[0].id, {action: 'scanPage'}, function(response) {
      if (chrome.runtime.lastError) {
        updateStatus('Error: ' + chrome.runtime.lastError.message, '#ef4444');
        return;
      }

      if (response && response.success) {
        scanData[response.scannerType] = response.results;
        saveData();
        updateUI();
        updateStatus('Scan complete!', '#10b981');

        // Show notification for elite stocks
        if (response.results.tier3.length > 0) {
          showNotification('Elite stocks found!',
            response.results.tier3.length + ' elite candidates discovered');
        }
      } else {
        updateStatus('Scan failed', '#ef4444');
      }
    });
  });
}

// Scan all pages (opens in new tabs)
function scanAllPages() {
  const scannerURLs = [
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-profit-growth-higher-than-/CID9-SID519/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-sales-growth-higher-than-/CID9-SID520/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/mc-curated-scans/triple-dhamaka/CID1-SID434/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/increasing-net-profit-margins/CID9-SID521/'
  ];

  updateStatus('Opening scanner pages...', '#3b82f6');

  scannerURLs.forEach(function(url, index) {
    setTimeout(function() {
      chrome.tabs.create({url: url, active: false}, function(tab) {
        // Wait for page to load, then scan
        setTimeout(function() {
          chrome.tabs.sendMessage(tab.id, {action: 'scanPage'}, function(response) {
            if (response && response.success) {
              scanData[response.scannerType] = response.results;
              saveData();
              updateUI();
            }
          });
        }, 3000); // Wait 3 seconds for page load
      });
    }, index * 1000); // Stagger tab opening
  });

  updateStatus('Scanning all pages...', '#3b82f6');
}

// Update UI with scan data
function updateUI() {
  let totalStocks = 0;
  let tier1Total = 0;
  let tier2Total = 0;
  let tier3Total = 0;
  let allEliteStocks = [];

  // Update scanner badges
  for (let scanner in scanData) {
    if (scanData[scanner]) {
      let badge = document.getElementById('badge-' + scanner);
      badge.textContent = scanData[scanner].all.length + ' stocks';
      badge.classList.add('scanned');

      totalStocks += scanData[scanner].all.length;
      tier1Total += scanData[scanner].tier1.length;
      tier2Total += scanData[scanner].tier2.length;
      tier3Total += scanData[scanner].tier3.length;

      allEliteStocks = allEliteStocks.concat(scanData[scanner].tier3);
    }
  }

  // Update stats
  document.getElementById('totalStocks').textContent = totalStocks;
  document.getElementById('tier1Count').textContent = tier1Total;
  document.getElementById('tier2Count').textContent = tier2Total;
  document.getElementById('tier3Count').textContent = tier3Total;

  // Update elite list
  updateEliteList(allEliteStocks);

  // Update overlaps
  updateOverlapList();
}

// Update elite stocks list
function updateEliteList(eliteStocks) {
  let eliteList = document.getElementById('eliteList');

  if (eliteStocks.length === 0) {
    eliteList.innerHTML = '<div class="empty-state">No elite candidates yet.</div>';
    return;
  }

  eliteList.innerHTML = '';
  eliteStocks.forEach(function(stock) {
    let item = document.createElement('div');
    item.className = 'elite-item';
    item.innerHTML = `
      <div class="elite-name">${stock.name}</div>
      <div class="elite-stats">
        <div class="elite-stat">
          <span class="elite-stat-label">Profit</span>
          <span class="elite-stat-value">${stock.profitGrowth.toFixed(1)}%</span>
        </div>
        <div class="elite-stat">
          <span class="elite-stat-label">Sales</span>
          <span class="elite-stat-value">${stock.salesGrowth.toFixed(1)}%</span>
        </div>
        <div class="elite-stat">
          <span class="elite-stat-label">NPM</span>
          <span class="elite-stat-value">${stock.npm.toFixed(1)}%</span>
        </div>
      </div>
    `;
    eliteList.appendChild(item);
  });
}

// Update overlap list
function updateOverlapList() {
  let overlapList = document.getElementById('overlapList');
  let stockMap = {};

  // Collect all stocks
  for (let scanner in scanData) {
    if (scanData[scanner]) {
      scanData[scanner].all.forEach(function(stock) {
        if (!stockMap[stock.name]) {
          stockMap[stock.name] = {
            name: stock.name,
            scanners: [],
            data: stock
          };
        }
        if (stockMap[stock.name].scanners.indexOf(scanner) === -1) {
          stockMap[stock.name].scanners.push(scanner);
        }
      });
    }
  }

  // Find overlaps (in 2+ scanners)
  let overlaps = [];
  for (let name in stockMap) {
    if (stockMap[name].scanners.length >= 2) {
      overlaps.push(stockMap[name]);
    }
  }

  if (overlaps.length === 0) {
    overlapList.innerHTML = '<div class="empty-state">No overlapping stocks found.</div>';
    return;
  }

  overlaps.sort((a, b) => b.scanners.length - a.scanners.length);

  overlapList.innerHTML = '';
  overlaps.slice(0, 5).forEach(function(item) {
    let div = document.createElement('div');
    div.className = 'overlap-item';
    div.innerHTML = `
      <div class="overlap-name">${item.name}</div>
      <div class="overlap-scanners">Found in: ${item.scanners.join(', ')}</div>
    `;
    overlapList.appendChild(div);
  });
}

// Export to CSV
function exportToCSV() {
  let csv = 'Tier,Company,Profit%,Sales%,NPM%,PE,BV,Scanner,URL\n';

  for (let scanner in scanData) {
    if (scanData[scanner]) {
      scanData[scanner].tier3.forEach(function(s) {
        csv += `Elite,${s.name},${s.profitGrowth},${s.salesGrowth},${s.npm},${s.pe},${s.bv},${scanner},${s.url}\n`;
      });
    }
  }

  // Download
  let blob = new Blob([csv], {type: 'text/csv'});
  let url = URL.createObjectURL(blob);
  let today = new Date().toISOString().split('T')[0];

  chrome.downloads.download({
    url: url,
    filename: `moneycontrol-scan-${today}.csv`,
    saveAs: true
  });

  updateStatus('CSV exported!', '#10b981');
}

// View history
function viewHistory() {
  chrome.tabs.create({url: chrome.runtime.getURL('history.html')});
}

// Clear all data
function clearAllData() {
  if (confirm('Clear all scan data? This cannot be undone.')) {
    scanData = {
      profitGrowth: null,
      salesGrowth: null,
      tripleDhamaka: null,
      increasingNPM: null
    };
    chrome.storage.local.clear();
    updateUI();
    updateStatus('Data cleared', '#f59e0b');
  }
}

// Save data to storage
function saveData() {
  chrome.storage.local.set({
    scanData: scanData,
    lastScanTime: new Date().toISOString()
  }, function() {
    document.getElementById('lastScanTime').textContent = new Date().toLocaleString();
  });
}

// Update status message
function updateStatus(text, color) {
  document.getElementById('statusText').textContent = text;
  document.getElementById('statusIndicator').style.background = color;
}

// Show notification
function showNotification(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: title,
    message: message
  });
}
