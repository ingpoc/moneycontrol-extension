// ============================================
// SIDE PANEL SCRIPT
// ============================================

let scanData = {
  profitGrowth: null,
  salesGrowth: null,
  tripleDhamaka: null,
  increasingNPM: null
};

// Initialize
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
  });
}

// Setup event listeners
function setupEventListeners() {
  document.getElementById('scanCurrent').addEventListener('click', scanCurrentPage);
  document.getElementById('scanAll').addEventListener('click', scanAllPages);
  document.getElementById('exportBtn').addEventListener('click', exportToCSV);
  document.getElementById('clearBtn').addEventListener('click', clearAllData);
}

// Check if current tab is on a scanner page
function checkCurrentPage() {
  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    if (tabs[0] && tabs[0].url) {
      const isScannerPage = tabs[0].url.indexOf('moneycontrol.com/stock-scanner') > -1;
      const scanBtn = document.getElementById('scanCurrent');

      if (isScannerPage) {
        document.getElementById('pageStatus').textContent = 'Scanner page';
        scanBtn.disabled = false;
      } else {
        document.getElementById('pageStatus').textContent = 'Not on scanner page';
        scanBtn.disabled = true;
      }
    }
  });
}

// Listen for tab updates to update page status
chrome.tabs.onActivated.addListener(function() {
  checkCurrentPage();
});

chrome.tabs.onUpdated.addListener(function(tabId, changeInfo) {
  if (changeInfo.status === 'complete') {
    checkCurrentPage();
  }
});

// Scan current page
function scanCurrentPage() {
  const scanBtn = document.getElementById('scanCurrent');
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';

  chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
    chrome.tabs.sendMessage(tabs[0].id, {action: 'scanPage'}, function(response) {
      scanBtn.disabled = false;
      scanBtn.innerHTML = '<span class="btn-icon">⟳</span><span class="btn-label">Scan Current Page</span>';

      if (chrome.runtime.lastError) {
        console.error('Scan error:', chrome.runtime.lastError.message);
        return;
      }

      if (response && response.success) {
        scanData[response.scannerType] = response.results;
        saveData();
        updateUI();

        // Show notification for elite stocks
        if (response.results.tier3.length > 0) {
          showNotification(
            response.results.tier3.length + ' elite stock(s) found',
            response.results.tier3.map(s => s.name).slice(0, 3).join(', ')
          );
        }
      }
    });
  });
}

// Scan all pages
function scanAllPages() {
  const scannerURLs = [
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-profit-growth-higher-than-/CID9-SID519/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-sales-growth-higher-than-/CID9-SID520/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/mc-curated-scans/triple-dhamaka/CID1-SID434/',
    'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/increasing-net-profit-margins/CID9-SID521/'
  ];

  const scanAllBtn = document.getElementById('scanAll');
  scanAllBtn.disabled = true;
  scanAllBtn.innerHTML = '<span class="btn-icon">⋯</span><span class="btn-label">Scanning...</span>';

  let completed = 0;

  scannerURLs.forEach(function(url, index) {
    setTimeout(function() {
      chrome.tabs.create({url: url, active: false}, function(tab) {
        setTimeout(function() {
          chrome.tabs.sendMessage(tab.id, {action: 'scanPage'}, function(response) {
            completed++;

            if (response && response.success) {
              scanData[response.scannerType] = response.results;
              saveData();
              updateUI();
            }

            if (completed === scannerURLs.length) {
              scanAllBtn.disabled = false;
              scanAllBtn.innerHTML = '<span class="btn-icon">≡</span><span class="btn-label">Scan All</span>';
            }
          });
        }, 3000);
      });
    }, index * 500);
  });
}

// Update UI with scan data
function updateUI() {
  let totalStocks = 0;
  let tier1Total = 0;
  let tier2Total = 0;
  let tier3Total = 0;
  let allEliteStocks = [];
  let scannedCount = 0;

  // Update scanner counts
  for (let scanner in scanData) {
    if (scanData[scanner]) {
      const countEl = document.getElementById('count-' + scanner);
      const itemEl = countEl.closest('.scanner-item');

      countEl.textContent = scanData[scanner].all.length;
      itemEl.classList.add('scanned');

      totalStocks += scanData[scanner].all.length;
      tier1Total += scanData[scanner].tier1.length;
      tier2Total += scanData[scanner].tier2.length;
      tier3Total += scanData[scanner].tier3.length;

      allEliteStocks = allEliteStocks.concat(scanData[scanner].tier3);
      scannedCount++;
    }
  }

  // Update stats
  document.getElementById('statTotal').textContent = totalStocks;
  document.getElementById('statTier1').textContent = tier1Total;
  document.getElementById('statTier2').textContent = tier2Total;
  document.getElementById('statElite').textContent = tier3Total;

  // Update elite count
  document.getElementById('eliteCount').textContent = allEliteStocks.length;

  // Update elite list
  updateEliteList(allEliteStocks);

  // Update overlaps
  updateOverlapList();

  // Enable/disable action buttons
  document.getElementById('exportBtn').disabled = totalStocks === 0;
  document.getElementById('clearBtn').disabled = totalStocks === 0;
}

// Update elite stocks list
function updateEliteList(eliteStocks) {
  const eliteList = document.getElementById('eliteList');

  if (eliteStocks.length === 0) {
    eliteList.innerHTML = '<div class="empty">No elite stocks yet</div>';
    return;
  }

  eliteList.innerHTML = '';
  eliteStocks.forEach(function(stock) {
    const item = document.createElement('div');
    item.className = 'stock-item';
    item.innerHTML = `
      <div class="stock-name">${stock.name}</div>
      <div class="stock-metrics">
        <div class="stock-metric">
          <span class="stock-metric-label">P</span>
          <span class="stock-metric-value">${stock.profitGrowth.toFixed(1)}%</span>
        </div>
        <div class="stock-metric">
          <span class="stock-metric-label">S</span>
          <span class="stock-metric-value">${stock.salesGrowth.toFixed(1)}%</span>
        </div>
        <div class="stock-metric">
          <span class="stock-metric-label">N</span>
          <span class="stock-metric-value">${stock.npm.toFixed(1)}%</span>
        </div>
      </div>
    `;
    eliteList.appendChild(item);
  });
}

// Update overlap list
function updateOverlapList() {
  const overlapList = document.getElementById('overlapList');
  const stockMap = {};

  // Collect all stocks
  for (let scanner in scanData) {
    if (scanData[scanner]) {
      scanData[scanner].all.forEach(function(stock) {
        if (!stockMap[stock.name]) {
          stockMap[stock.name] = {
            name: stock.name,
            scanners: []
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
    overlapList.innerHTML = '<div class="empty">No overlaps found</div>';
    return;
  }

  overlaps.sort((a, b) => b.scanners.length - a.scanners.length);

  const scannerNames = {
    profitGrowth: 'Profit',
    salesGrowth: 'Sales',
    tripleDhamaka: 'Triple',
    increasingNPM: 'NPM'
  };

  overlapList.innerHTML = '';
  overlaps.slice(0, 10).forEach(function(item) {
    const div = document.createElement('div');
    div.className = 'overlap-item';
    div.innerHTML = `
      <div class="overlap-name">${item.name}</div>
      <div class="overlap-scanners">${item.scanners.map(s => scannerNames[s]).join(' + ')}</div>
    `;
    overlapList.appendChild(div);
  });
}

// Export to CSV
function exportToCSV() {
  let csv = 'Tier,Company,Profit%,Sales%,NPM%,Scanner,URL\n';

  for (let scanner in scanData) {
    if (scanData[scanner]) {
      scanData[scanner].tier3.forEach(function(s) {
        csv += `Elite,${s.name},${s.profitGrowth},${s.salesGrowth},${s.npm},${scanner},${s.url}\n`;
      });

      const tier2Only = scanData[scanner].tier2.filter(function(s) {
        return s.profitGrowth < 100;
      });

      tier2Only.forEach(function(s) {
        csv += `Quality,${s.name},${s.profitGrowth},${s.salesGrowth},${s.npm},${scanner},${s.url}\n`;
      });
    }
  }

  const blob = new Blob([csv], {type: 'text/csv'});
  const url = URL.createObjectURL(blob);
  const today = new Date().toISOString().split('T')[0];

  // Create download link and click it (works in all contexts)
  const a = document.createElement('a');
  a.href = url;
  a.download = `moneycontrol-scan-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Clear all data
function clearAllData() {
  scanData = {
    profitGrowth: null,
    salesGrowth: null,
    tripleDhamaka: null,
    increasingNPM: null
  };

  chrome.storage.local.clear();
  updateUI();

  // Reset scanner UI
  document.querySelectorAll('.scanner-item').forEach(function(item) {
    item.classList.remove('scanned');
    item.querySelector('.scanner-count').textContent = '—';
  });
}

// Save data to storage
function saveData() {
  chrome.storage.local.set({
    scanData: scanData,
    lastScanTime: new Date().toISOString()
  });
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
