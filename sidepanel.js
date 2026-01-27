// ============================================
// SIDE PANEL SCRIPT - Main Controller
// ============================================
// Orchestrates scanning, manages tabs, coordinates modules

// ============================================
// GLOBAL STATE
// ============================================

// Global window.scanData - accessed by all modules
window.scanData = {
  profitGrowth: null,
  salesGrowth: null,
  tripleDhamaka: null,
  increasingNPM: null
};

// ============================================
// INITIALIZATION
// ============================================

document.addEventListener('DOMContentLoaded', function() {
  loadStoredData();
  setupEventListeners();
  checkCurrentPage();
  setupTabNavigation();
  PORTFOLIO_UI.loadPortfolio();
  checkStorageFolderStatus();

  // Auto-restore folder permission if previously set (no user action needed)
  STOCK_STORAGE.autoRestorePermission().then(function(handle) {
    if (handle) {
      console.log('[INIT] ✅ Folder access auto-restored');
      document.getElementById('storageFolderStatus').textContent = 'Connected';
      document.getElementById('storageFolderStatus').style.color = 'var(--success)';
    }
  });
});

// Load data from storage
function loadStoredData() {
  chrome.storage.local.get(['scanData', 'lastScanTime'], function(result) {
    if (result.scanData) {
      window.scanData = result.scanData;
      SCANNER_UI.updateUI();
    }
  });
}

// Setup event listeners
function setupEventListeners() {
  document.getElementById('scanCurrent').addEventListener('click', scanCurrentPage);
  document.getElementById('scanAll').addEventListener('click', scanAllPages);
  document.getElementById('exportBtn').addEventListener('click', EXPORT_HANDLER.exportToCSV);
  document.getElementById('clearBtn').addEventListener('click', clearAllData);
  document.getElementById('cacheStatsBtn').addEventListener('click', showCacheStats);
  document.getElementById('setFolderBtn').addEventListener('click', STOCK_STORAGE.setStorageFolder);

  // Stock details tab listeners
  document.getElementById('loadCacheBtn').addEventListener('click', STOCK_STORAGE.loadStockCacheFromStorage);
  document.getElementById('setFolderInDetailsBtn').addEventListener('click', STOCK_STORAGE.setStorageFolder);
  document.getElementById('stockSearchInput').addEventListener('input', STOCK_UI.searchStocks);
  document.getElementById('closeDetailBtn').addEventListener('click', STOCK_UI.closeStockDetail);

  // Portfolio tab listeners
  PORTFOLIO_UI.setupEventHandlers();

}

// ============================================
// SCANNING
// ============================================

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

  // Request permission for storage before scan (user gesture)
  STOCK_STORAGE.requestPermission().then(function() {
    chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
      chrome.tabs.sendMessage(tabs[0].id, {action: 'scanPage'}, function(response) {
        scanBtn.disabled = false;
        scanBtn.innerHTML = '<span class="btn-icon">⟳</span><span class="btn-label">Scan Current Page</span>';

        if (chrome.runtime.lastError) {
          console.error('Scan error:', chrome.runtime.lastError.message);
          return;
        }

        if (response && response.success) {
          window.scanData[response.scannerType] = response.results;
          saveData();
          SCANNER_UI.updateUI();

          // Fetch details for stocks that pass initial filters
          STOCK_FETCHER.fetchDetailsForFilteredStocks(response.results);

          // Show notification for elite stocks
          if (response.results.tier3.length > 0) {
            showNotification(
              response.results.tier3.length + ' elite stock(s) found',
              response.results.tier3.map(s => s.name).slice(0, 3).join(', ')
            );
          }

          // Auto-save JSON
          const dateStr = new Date().toISOString().split('T')[0];
          STOCK_STORAGE.saveScanDataToFile(dateStr);
          STOCK_STORAGE.saveStockCacheToFile(dateStr);
        }
      });
    });
  }).catch(function(err) {
    console.log('[SCAN] Permission request failed or no folder set:', err.message);
    scanBtn.disabled = false;
    scanBtn.innerHTML = '<span class="btn-icon">⟳</span><span class="btn-label">Scan Current Page</span>';
  });
}

// Scan all pages
function scanAllPages() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('[SCAN_ALL] 🚀 scanAllPages() CALLED');
  console.log('═══════════════════════════════════════════════════════════');

  const scanAllBtn = document.getElementById('scanAll');
  scanAllBtn.disabled = true;
  scanAllBtn.innerHTML = '<span class="btn-icon">⋯</span><span class="btn-label">Scanning...</span>';

  console.log('[SCAN_ALL] 🔐 Requesting storage permission...');
  // Request permission for storage before scan (user gesture)
  STOCK_STORAGE.requestPermission().then(function() {
    console.log('[SCAN_ALL] ✅ Permission request completed, starting scan...');
    const scannerURLs = [
      'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-profit-growth-higher-than-/CID9-SID519/',
      'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-sales-growth-higher-than-/CID9-SID520/',
      'https://www.moneycontrol.com/stock-scanner/fundamental/mc-curated-scans/triple-dhamaka/CID1-SID434/',
      'https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/increasing-net-profit-margins/CID9-SID521/'
    ];

    let completed = 0;
    let allScannedData = {};

    scannerURLs.forEach(function(url, index) {
      setTimeout(function() {
        chrome.tabs.create({url: url, active: false}, function(tab) {
          setTimeout(function() {
            chrome.tabs.sendMessage(tab.id, {action: 'scanPage'}, function(response) {
              completed++;

              if (response && response.success) {
                window.scanData[response.scannerType] = response.results;
                allScannedData[response.scannerType] = response.results;
                saveData();
                SCANNER_UI.updateUI();
              }

              if (completed === scannerURLs.length) {
                console.log('[SCAN_ALL] All scanners complete. Applying multi-scanner fusion...');
                // Apply multi-scanner fusion
                SCANNER_UI.applyMultiScannerFusion(allScannedData);

                // Fetch details for Tier 2+ stocks and apply composite scoring
                console.log('[SCAN_ALL] Starting detail fetching for qualified stocks...');
                fetchDetailsForAllScanners(allScannedData, function() {
                  scanAllBtn.disabled = false;
                  scanAllBtn.innerHTML = '<span class="btn-icon">≡</span><span class="btn-label">Scan All</span>';
                  console.log('[SCAN_ALL] Complete: Details fetched and composite scores applied');

                  // Auto-save JSON to configured folder
                  const dateStr = new Date().toISOString().split('T')[0];
                  STOCK_STORAGE.saveScanDataToFile(dateStr);
                  STOCK_STORAGE.saveStockCacheToFile(dateStr);
                });
              }
            });
          }, 3000);
        });
      }, index * 500);
    });
  }).catch(function(err) {
    console.log('[SCAN_ALL] ❌ Permission request failed or no folder set:', err ? err.message : 'unknown error');
    scanAllBtn.disabled = false;
    scanAllBtn.innerHTML = '<span class="btn-icon">≡</span><span class="btn-label">Scan All</span>';
  });
}

// Fetch details for all Tier 2+ stocks across all scanners (PROGRESSIVE BATCHING)
function fetchDetailsForAllScanners(allScannedData, callback) {
  // Collect all Tier 2+ stocks from all scanners
  var allCandidates = [];
  var stockMap = {};

  for (var scanner in allScannedData) {
    var data = allScannedData[scanner];
    if (!data) continue;

    // Combine Tier 2 and Tier 3 stocks
    var candidates = data.tier2.concat(data.tier3);
    candidates.forEach(function(stock) {
      var key = stock.name.toLowerCase().replace(/\s+/g, '');
      if (!stockMap[key]) {
        stockMap[key] = stock;
        allCandidates.push(stock);
      } else {
        // Update existing stock with additional scanner info
        if (stockMap[key].scanners) {
          stock.scanners.forEach(function(s) {
            if (stockMap[key].scanners.indexOf(s) === -1) {
              stockMap[key].scanners.push(s);
            }
          });
        }
      }
    });
  }

  console.log('[PROGRESSIVE_SCAN] Found ' + allCandidates.length + ' unique Tier 2+ stocks across all scanners');

  if (allCandidates.length === 0) {
    console.log('[PROGRESSIVE_SCAN] No candidates for detail fetching');
    if (callback) callback();
    return;
  }

  // Use progressive batching - get next batch only
  window.STOCK_CACHE.getNextBatch(allCandidates, function(batch) {
    if (batch.length === 0) {
      console.log('[PROGRESSIVE_SCAN] All stocks already cached or fetched');
      // Load all cached data and apply composite scoring
      loadCachedDataForAll(allCandidates, allScannedData, callback);
      return;
    }

    console.log('[PROGRESSIVE_SCAN] Fetching details for batch of ' + batch.length + ' stocks');
    STOCK_FETCHER.fetchBatch(batch, allScannedData, callback);
  });
}

// Load cached data for all candidates
function loadCachedDataForAll(candidates, allScannedData, callback) {
  console.log('[PROGRESSIVE_SCAN] Loading cached data for ' + candidates.length + ' stocks');

  var loaded = 0;
  candidates.forEach(function(stock) {
    window.STOCK_CACHE.get(stock.name, function(cached) {
      if (cached) {
        Object.assign(stock, cached.data);
      }
      loaded++;

      if (loaded === candidates.length) {
        console.log('[PROGRESSIVE_SCAN] All cached data loaded');
        SCANNER_UI.applyCompositeScoringToAll(allScannedData);
        saveData();
        SCANNER_UI.updateUI();
        if (callback) callback();
      }
    });
  });
}

// ============================================
// DATA MANAGEMENT
// ============================================

function saveData() {
  chrome.storage.local.set({
    scanData: window.scanData,
    lastScanTime: new Date().toISOString()
  });
}

function clearAllData() {
  window.scanData = {
    profitGrowth: null,
    salesGrowth: null,
    tripleDhamaka: null,
    increasingNPM: null
  };

  chrome.storage.local.clear();
  SCANNER_UI.updateUI();

  // Reset scanner UI
  document.querySelectorAll('.scanner-item').forEach(function(item) {
    item.classList.remove('scanned');
    item.querySelector('.scanner-count').textContent = '—';
  });
}

// Show cache statistics
function showCacheStats() {
  if (window.STOCK_CACHE) {
    window.STOCK_CACHE.getStats(function(stats) {
      window.STOCK_CACHE.getQueueStats(function(queueStats) {
        console.log('=== CACHE STATS ===');
        console.log('Total cached:', stats.totalCached);
        console.log('Current entries:', stats.currentEntries);
        console.log('Active (not expired):', stats.activeEntries);
        console.log('Expired:', stats.expiredEntries);
        console.log('Last fetch:', stats.lastFetch ? new Date(stats.lastFetch).toLocaleString() : 'Never');
        console.log('Cache version:', stats.version);
        console.log('=== QUEUE STATS ===');
        console.log('Completed:', queueStats.completed);
        console.log('In progress:', queueStats.inProgress);
        console.log('Pending:', queueStats.pending);
        console.log('Batch size:', queueStats.batchSize);

        // Show notification with queue progress
        var progressText = queueStats.completed > 0 ?
          'Progress: ' + queueStats.completed + ' fetched' : '';

        showNotification(
          'Cache: ' + stats.activeEntries + ' active | ' + progressText,
          'Batch: ' + queueStats.batchSize + ' | Last: ' + (stats.lastFetch ? new Date(stats.lastFetch).toLocaleDateString() : 'Never')
        );
      });
    });
  } else {
    showNotification('Cache not available', 'Stock cache module not loaded');
  }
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
// STORAGE FOLDER STATUS CHECK (On Load)
// ============================================
function checkStorageFolderStatus() {
  STOCK_STORAGE.getDirectoryHandle().then(function(dirHandle) {
    if (dirHandle) {
      document.getElementById('storageFolderStatus').textContent = 'Configured';
      document.getElementById('storageFolderStatus').style.color = 'var(--success)';
    } else {
      document.getElementById('storageFolderStatus').textContent = 'Not set';
      document.getElementById('storageFolderStatus').style.color = 'var(--text-tertiary)';
    }
  }).catch(function() {
    document.getElementById('storageFolderStatus').textContent = 'Not set';
    document.getElementById('storageFolderStatus').style.color = 'var(--text-tertiary)';
  });
}
