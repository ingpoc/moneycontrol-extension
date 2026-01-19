// ============================================
// SIDE PANEL SCRIPT
// ============================================

let scanData = {
  profitGrowth: null,
  salesGrowth: null,
  tripleDhamaka: null,
  increasingNPM: null
};

let portfolioData = [];
let recommendations = [];

// Initialize
document.addEventListener('DOMContentLoaded', function() {
  loadStoredData();
  setupEventListeners();
  checkCurrentPage();
  setupTabNavigation();
  loadPortfolio();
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

// ============================================
// TAB NAVIGATION
// ============================================

function setupTabNavigation() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');

  tabButtons.forEach(function(btn) {
    btn.addEventListener('click', function() {
      const targetTab = this.getAttribute('data-tab');

      // Update button states
      tabButtons.forEach(function(b) {
        b.setAttribute('aria-selected', 'false');
      });
      this.setAttribute('aria-selected', 'true');

      // Show/hide panels
      tabPanels.forEach(function(panel) {
        if (panel.id === targetTab + '-panel') {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', '');
        }
      });
    });
  });

  // Load saved tab state
  chrome.storage.local.get(['activeTab'], function(result) {
    if (result.activeTab) {
      const targetBtn = document.querySelector('.tab-btn[data-tab="' + result.activeTab + '"]');
      if (targetBtn) targetBtn.click();
    }
  });

  // Save tab state on switch
  tabButtons.forEach(function(btn) {
    btn.addEventListener('click', function() {
      chrome.storage.local.set({activeTab: this.getAttribute('data-tab')});
    });
  });
}

// ============================================
// PORTFOLIO MANAGEMENT
// ============================================

function loadPortfolio() {
  chrome.storage.local.get(['portfolioData', 'portfolioLastUpdated', 'recommendations'], function(result) {
    if (result.portfolioData) {
      portfolioData = result.portfolioData;
      recommendations = result.recommendations || [];
      renderHoldings();
      updatePortfolioStats();

      const hasData = portfolioData.length > 0;
      document.getElementById('analyzeBtn').disabled = !hasData;
      document.getElementById('clearPortfolioBtn').disabled = !hasData;

      if (recommendations.length > 0) {
        renderRecommendations(recommendations);
      }
    }
  });
}

function savePortfolio() {
  chrome.storage.local.set({
    portfolioData: portfolioData,
    portfolioLastUpdated: new Date().toISOString(),
    recommendations: recommendations
  });
}

// Setup portfolio event listeners
document.getElementById('uploadBtn').addEventListener('click', function() {
  document.getElementById('csvInput').click();
});

document.getElementById('csvInput').addEventListener('change', function(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(event) {
    const csv = event.target.result;
    parseHoldingsCSV(csv);
  };
  reader.readAsText(file);
});

document.getElementById('analyzeBtn').addEventListener('click', function() {
  analyzePortfolio();
});

document.getElementById('clearPortfolioBtn').addEventListener('click', function() {
  clearPortfolio();
});

function clearPortfolio() {
  portfolioData = [];
  recommendations = [];

  chrome.storage.local.remove(['portfolioData', 'portfolioLastUpdated', 'recommendations'], function() {
    renderHoldings();
    updatePortfolioStats();

    const recommendationsContainer = document.getElementById('recommendationsList');
    recommendationsContainer.innerHTML = '<div class="empty">Upload portfolio to see recommendations</div>';

    document.getElementById('analyzeBtn').disabled = true;
    document.getElementById('clearPortfolioBtn').disabled = true;
    document.getElementById('uploadStatus').textContent = '';
  });
}

function parseHoldingsCSV(csv) {
  const lines = csv.split('\n');
  const holdings = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Handle CSV with potential quoted fields
    const values = parseCSVLine(line);

    if (values.length < 5) continue;

    const holding = {
      instrument: values[0]?.trim().replace(/"/g, '') || '',
      quantity: parseFloat(values[1]) || 0,
      avgCost: parseFloat(values[2]) || 0,
      ltp: parseFloat(values[3]) || 0,
      invested: parseFloat(values[4]) || 0,
      curValue: parseFloat(values[5]) || 0,
      pnl: parseFloat(values[6]) || 0,
      netChange: parseFloat(values[7]) || 0,
      dayChange: parseFloat(values[8]) || 0
    };

    if (holding.quantity > 0 && holding.instrument) {
      holdings.push(holding);
    }
  }

  portfolioData = holdings;
  savePortfolio();
  renderHoldings();
  updatePortfolioStats();

  const statusEl = document.getElementById('uploadStatus');
  statusEl.textContent = holdings.length + ' holdings loaded';
  statusEl.style.color = 'var(--success)';

  document.getElementById('analyzeBtn').disabled = holdings.length === 0;
  document.getElementById('clearPortfolioBtn').disabled = holdings.length === 0;

  setTimeout(function() {
    statusEl.textContent = '';
  }, 3000);
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function renderHoldings() {
  const container = document.getElementById('holdingsList');

  if (portfolioData.length === 0) {
    container.innerHTML = '<div class="empty">No holdings loaded</div>';
    return;
  }

  container.innerHTML = '';
  portfolioData.forEach(function(holding) {
    const item = document.createElement('div');
    item.className = 'holding-item';

    const pnlClass = holding.pnl >= 0 ? 'positive' : 'negative';
    const pnlSign = holding.pnl >= 0 ? '+' : '';

    item.innerHTML = `
      <div class="holding-info">
        <div class="holding-name">${holding.instrument}</div>
        <div class="holding-metrics">
          <div class="holding-metric">
            <span>Qty:</span>
            <span>${holding.quantity}</span>
          </div>
          <div class="holding-metric">
            <span>Avg:</span>
            <span>₹${holding.avgCost.toFixed(2)}</span>
          </div>
          <div class="holding-metric">
            <span>LTP:</span>
            <span>₹${holding.ltp.toFixed(2)}</span>
          </div>
        </div>
      </div>
      <div class="holding-pnl ${pnlClass}">${pnlSign}₹${holding.pnl.toLocaleString('en-IN')}</div>
    `;
    container.appendChild(item);
  });
}

function updatePortfolioStats() {
  const totalHoldings = portfolioData.length;
  const totalValue = portfolioData.reduce(function(sum, h) { return sum + h.curValue; }, 0);
  const totalPnL = portfolioData.reduce(function(sum, h) { return sum + h.pnl; }, 0);

  document.getElementById('holdingsCount').textContent = totalHoldings;
  document.getElementById('portfolioValue').textContent = '₹' + totalValue.toLocaleString('en-IN', {maximumFractionDigits: 0});

  const pnlEl = document.getElementById('portfolioP&L');
  pnlEl.textContent = (totalPnL >= 0 ? '+' : '') + '₹' + totalPnL.toLocaleString('en-IN', {maximumFractionDigits: 0});
  pnlEl.style.color = totalPnL >= 0 ? 'var(--success)' : 'var(--danger)';
}

function analyzePortfolio() {
  const results = {
    totalHoldings: portfolioData.length,
    analyzed: 0,
    elite: 0,
    tier2: 0,
    recommendations: []
  };

  recommendations = [];

  portfolioData.forEach(function(holding) {
    const stockData = findStockInScannerResults(holding.instrument);

    if (stockData) {
      results.analyzed++;
      const recommendation = generateRecommendation(holding, stockData);
      results.recommendations.push(recommendation);
      recommendations.push(recommendation);

      if (stockData.tier === 'elite') results.elite++;
      if (stockData.tier === 'tier2') results.tier2++;
    } else {
      // Stock not in scanner results
      recommendations.push({
        instrument: holding.instrument,
        quantity: holding.quantity,
        currentValue: holding.curValue,
        pnl: holding.pnl,
        tier: 'unclassified',
        action: 'NOT SCANNED',
        reason: 'Stock not found in scanner results. Run scanner first.',
        metrics: null
      });
    }
  });

  savePortfolio();
  renderRecommendations(recommendations);
}

function findStockInScannerResults(instrument) {
  const searchName = instrument.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');

  for (const scanner in scanData) {
    if (scanData[scanner] && scanData[scanner].all) {
      const match = scanData[scanner].all.find(function(s) {
        const stockName = s.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
        return stockName === searchName || stockName.indexOf(searchName) > -1 || searchName.indexOf(stockName) > -1;
      });
      if (match) {
        // Determine tier
        let tier = 'unclassified';
        if (scanData[scanner].tier3.includes(match)) {
          tier = 'elite';
        } else if (scanData[scanner].tier2.includes(match)) {
          tier = 'tier2';
        } else if (scanData[scanner].tier1.includes(match)) {
          tier = 'tier1';
        }
        return {...match, tier: tier, source: scanner};
      }
    }
  }
  return null;
}

function generateRecommendation(holding, stockData) {
  const profit = stockData.profitGrowth;
  const sales = stockData.salesGrowth;
  const npm = stockData.npm;

  let tier, action, reason;

  if (profit >= 100 && sales >= 15 && npm >= 5) {
    tier = 'elite';
    action = 'HOLD';
    reason = 'Strong fundamentals across all metrics';
  } else if (profit >= 80 && sales >= 15 && npm >= 5) {
    tier = 'tier2';
    action = 'HOLD';
    reason = 'Good growth, maintain position';
  } else if (profit >= 80) {
    tier = 'tier1';
    action = 'REVIEW';
    reason = 'Profit growth strong, check other metrics';
  } else {
    tier = 'unclassified';
    action = 'SELL';
    reason = 'Below scanner thresholds';
  }

  return {
    instrument: holding.instrument,
    quantity: holding.quantity,
    currentValue: holding.curValue,
    pnl: holding.pnl,
    tier: tier,
    action: action,
    reason: reason,
    metrics: { profit: profit, sales: sales, npm: npm }
  };
}

function renderRecommendations(recs) {
  const container = document.getElementById('recommendationsList');

  if (recs.length === 0) {
    container.innerHTML = '<div class="empty">No recommendations yet. Analyze portfolio first.</div>';
    return;
  }

  container.innerHTML = '';
  recs.forEach(function(rec) {
    const item = document.createElement('div');

    let actionClass = '';
    if (rec.action === 'HOLD') actionClass = 'action-HOLD';
    else if (rec.action === 'REVIEW') actionClass = 'action-REVIEW';
    else if (rec.action === 'SELL') actionClass = 'action-SELL';
    else actionClass = 'action-SELL';

    item.className = 'recommendation-item ' + actionClass;

    let metricsHtml = '';
    let tierBadge = '';

    if (rec.metrics) {
      metricsHtml = `
        <div class="recommendation-metrics">
          <div class="recommendation-metric">
            <span>P:</span>
            <span>${rec.metrics.profit.toFixed(1)}%</span>
          </div>
          <div class="recommendation-metric">
            <span>S:</span>
            <span>${rec.metrics.sales.toFixed(1)}%</span>
          </div>
          <div class="recommendation-metric">
            <span>N:</span>
            <span>${rec.metrics.npm.toFixed(1)}%</span>
          </div>
        </div>
      `;

      if (rec.tier === 'elite') {
        tierBadge = '<span class="tier-badge elite">Elite</span>';
      } else if (rec.tier === 'tier2') {
        tierBadge = '<span class="tier-badge">Quality</span>';
      } else if (rec.tier === 'tier1') {
        tierBadge = '<span class="tier-badge">Tier 1</span>';
      }
    }

    const pnlClass = rec.pnl >= 0 ? 'positive' : 'negative';
    const pnlSign = rec.pnl >= 0 ? '+' : '';

    item.innerHTML = `
      <div class="recommendation-header">
        <span class="recommendation-name">${rec.instrument}</span>
        <span class="action-badge ${rec.action}">${rec.action}</span>
      </div>
      <div class="recommendation-reason">${rec.reason}</div>
      ${metricsHtml}
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
        <span>${tierBadge}</span>
        <span style="font-size: 11px; color: var(--text-secondary);">Qty: ${rec.quantity} | P&L: <span class="${pnlClass}">${pnlSign}₹${rec.pnl.toLocaleString('en-IN')}</span></span>
      </div>
    `;

    container.appendChild(item);
  });
}
