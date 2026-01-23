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

// Stock details storage
let loadedStockCache = {};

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
  document.getElementById('cacheStatsBtn').addEventListener('click', showCacheStats);
  document.getElementById('setFolderBtn').addEventListener('click', setStorageFolder);

  // Stock details tab listeners
  document.getElementById('loadCacheBtn').addEventListener('click', loadStockCacheFromStorage);
  document.getElementById('stockSearchInput').addEventListener('input', searchStocks);
  document.getElementById('closeDetailBtn').addEventListener('click', closeStockDetail);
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

// Scan current page (Phase 2: Enhanced with detail fetching)
function scanCurrentPage() {
  const scanBtn = document.getElementById('scanCurrent');
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';

  // Request permission for storage before scan (user gesture)
  requestStoragePermission().then(function() {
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

          // Phase 2: Fetch details for stocks that pass initial filters
          fetchDetailsForFilteredStocks(response.results);

          // Show notification for elite stocks
          if (response.results.tier3.length > 0) {
            showNotification(
              response.results.tier3.length + ' elite stock(s) found',
              response.results.tier3.map(s => s.name).slice(0, 3).join(', ')
            );
          }

          // Auto-save JSON
          setTimeout(autoSaveJSON, 1000);
        }
      });
    });
  }).catch(function(err) {
    console.log('[SCAN] Permission request failed or no folder set:', err.message);
    scanBtn.disabled = false;
    scanBtn.innerHTML = '<span class="btn-icon">⟳</span><span class="btn-label">Scan Current Page</span>';
  });
}

// Phase 3: Fetch detailed metrics for filtered stocks with composite scoring
function fetchDetailsForFilteredStocks(scanResults) {
  // Only fetch details for stocks that pass Tier 1 (have potential)
  var candidates = scanResults.tier2.concat(scanResults.tier3);

  if (candidates.length === 0) {
    console.log('[DETAIL_FETCHER] No candidates for detail fetching');
    return;
  }

  console.log('[DETAIL_FETCHER] Fetching details for ' + candidates.length + ' stocks...');

  // Process candidates one at a time to avoid overwhelming
  var processed = 0;
  var index = 0;

  function processNext() {
    if (index >= candidates.length) {
      console.log('[DETAIL_FETCHER] Completed fetching details. Applying composite scoring...');
      // Apply composite scoring to all fetched stocks
      if (window.SCANNER_ENGINE) {
        candidates.forEach(function(stock) {
          if (window.SCANNER_ENGINE.calculateCompositeScore) {
            window.SCANNER_ENGINE.calculateCompositeScore(stock);
          }
        });
      }
      saveData();
      updateUI();
      return;
    }

    var stock = candidates[index++];

    // Check cache first
    window.STOCK_CACHE.exists(stock.name, function(exists) {
      if (exists) {
        console.log('[DETAIL_FETCHER] Using cached data for:', stock.name);
        // Update stock with cached data
        window.STOCK_CACHE.get(stock.name, function(cached) {
          // Merge cached data into stock
          Object.assign(stock, cached.data);
          processed++;
          processNext();
        });
      } else {
        // Need to fetch details
        console.log('[DETAIL_FETCHER] Fetching details for:', stock.name);

        // Open stock page in background tab
        chrome.tabs.create({ url: stock.url, active: false }, function(tab) {
          var tabId = tab.id;

          // Wait for page load and extract details
          var checkInterval = setInterval(function() {
            chrome.tabs.get(tabId, function(tabInfo) {
              if (!tabInfo) {
                clearInterval(checkInterval);
                processed++;
                processNext();
                return;
              }

              if (tabInfo.status === 'complete') {
                clearInterval(checkInterval);

                // Try to extract details
                chrome.tabs.sendMessage(tabId, {action: 'extractStockDetails'}, function(detailResponse) {
                  // Close the tab
                  chrome.tabs.remove(tabId);

                  if (detailResponse && detailResponse.success) {
                    // Merge details into stock object
                    Object.assign(stock, detailResponse.details);
                    // Cache the details
                    window.STOCK_CACHE.set(stock.name, detailResponse.details, null, function() {
                      console.log('[DETAIL_FETCHER] Cached details for:', stock.name);
                    });
                  }

                  processed++;
                  processNext();
                });
              }
            });
          }, 500);

          // Timeout
          setTimeout(function() {
            clearInterval(checkInterval);
            chrome.tabs.remove(tabId);
            processed++;
            processNext();
          }, 10000);
        });
      }
    });
  }

  processNext();
}

// Scan all pages (Phase 3: Industrial-grade with detail fetching and composite scoring)
function scanAllPages() {
  const scanAllBtn = document.getElementById('scanAll');
  scanAllBtn.disabled = true;
  scanAllBtn.innerHTML = '<span class="btn-icon">⋯</span><span class="btn-label">Scanning...</span>';

  // Request permission for storage before scan (user gesture)
  requestStoragePermission().then(function() {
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
                scanData[response.scannerType] = response.results;
                allScannedData[response.scannerType] = response.results;
                saveData();
                updateUI();
              }

              if (completed === scannerURLs.length) {
                console.log('[SCAN_ALL] All scanners complete. Applying multi-scanner fusion...');
                // Phase 2: Apply multi-scanner fusion
                applyMultiScannerFusion(allScannedData);

                // Phase 3: Fetch details for Tier 2+ stocks and apply composite scoring
                console.log('[SCAN_ALL] Starting detail fetching for qualified stocks...');
                fetchDetailsForAllScanners(allScannedData, function() {
                  scanAllBtn.disabled = false;
                  scanAllBtn.innerHTML = '<span class="btn-icon">≡</span><span class="btn-label">Scan All</span>';
                  console.log('[SCAN_ALL] Complete: Details fetched and composite scores applied');

                  // Auto-save JSON to configured folder
                  autoSaveJSON();
                });
              }
            });
          }, 3000);
        });
      }, index * 500);
    });
  }).catch(function(err) {
    console.log('[SCAN_ALL] Permission request failed or no folder set:', err.message);
    scanAllBtn.disabled = false;
    scanAllBtn.innerHTML = '<span class="btn-icon">≡</span><span class="btn-label">Scan All</span>';
  });
}

// Phase 3: Fetch details for all Tier 2+ stocks across all scanners (PROGRESSIVE BATCHING)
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
    fetchBatch(batch, allScannedData, callback);
  });
}

// Fetch a batch of stocks
function fetchBatch(batch, allScannedData, callback) {
  var processed = 0;
  var index = 0;
  var fetchedStocks = [];
  var failedStocks = [];

  console.log('[PROGRESSIVE_SCAN] Starting fetch for batch of ' + batch.length + ' stocks');

  function processNext() {
    if (index >= batch.length) {
      console.log('[PROGRESSIVE_SCAN] Batch complete.');
      console.log('[PROGRESSIVE_SCAN] Successfully fetched: ' + fetchedStocks.length);
      console.log('[PROGRESSIVE_SCAN] Failed/Timeout: ' + failedStocks.length);

      // Mark ALL batch stocks as completed (even failed ones, so we skip them next time)
      var allBatchStocks = fetchedStocks.concat(failedStocks);

      if (allBatchStocks.length > 0) {
        console.log('[PROGRESSIVE_SCAN] Marking ' + allBatchStocks.length + ' stocks as completed');

        // Mark batch as completed
        window.STOCK_CACHE.markBatchCompleted(allBatchStocks, function() {
          console.log('[PROGRESSIVE_SCAN] Mark completed done');

          // Apply composite scoring and update UI
          applyCompositeScoringToAll(allScannedData);
          saveData();
          updateUI();

          // Auto-save after each batch
          autoSaveJSON();

          // Show notification with progress
          window.STOCK_CACHE.getQueueStats(function(stats) {
            console.log('[PROGRESSIVE_SCAN] Progress: ' + stats.completed + ' completed');
          });

          if (callback) callback();
        });
      } else {
        console.log('[PROGRESSIVE_SCAN] No stocks to mark as completed');
        if (callback) callback();
      }
      return;
    }

    var stock = batch[index++];
    console.log('[PROGRESSIVE_SCAN] (' + (index) + '/' + batch.length + ') Fetching:', stock.name);

    // Open stock page in background tab
    chrome.tabs.create({ url: stock.url, active: false }, function(tab) {
      var tabId = tab.id;
      var tabClosed = false;

      // Function to close tab and continue
      function closeAndContinue() {
        if (!tabClosed) {
          tabClosed = true;
          chrome.tabs.remove(tabId);
          processed++;
          processNext();
        }
      }

      // Wait for page load and extract details
      var checkInterval = setInterval(function() {
        chrome.tabs.get(tabId, function(tabInfo) {
          if (!tabInfo) {
            clearInterval(checkInterval);
            failedStocks.push(stock);
            console.log('[PROGRESSIVE_SCAN] Tab closed for:', stock.name);
            closeAndContinue();
            return;
          }

          if (tabInfo.status === 'complete') {
            clearInterval(checkInterval);

            // Try to extract details using PRO_EXTRACTOR
            chrome.tabs.sendMessage(tabId, {action: 'extractStockDetails'}, function(detailResponse) {
              if (detailResponse && detailResponse.success) {
                console.log('[PROGRESSIVE_SCAN] ✓ Extracted details for:', stock.name);
                // Merge details into stock object
                Object.assign(stock, detailResponse.details);
                // Cache the details
                window.STOCK_CACHE.set(stock.name, detailResponse.details, null, function() {
                  console.log('[PROGRESSIVE_SCAN] ✓ Cached:', stock.name);
                  fetchedStocks.push(stock);
                  closeAndContinue();
                });
              } else {
                console.log('[PROGRESSIVE_SCAN] ✗ Failed to extract:', stock.name);
                failedStocks.push(stock);
                closeAndContinue();
              }
            });
          }
        });
      }, 500);

      // Timeout after 15 seconds
      setTimeout(function() {
        clearInterval(checkInterval);
        if (!tabClosed) {
          console.log('[PROGRESSIVE_SCAN] ⏱ Timeout for:', stock.name);
          failedStocks.push(stock);
          closeAndContinue();
        }
      }, 15000);
    });
  }

  processNext();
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
        applyCompositeScoringToAll(allScannedData);
        saveData();
        updateUI();
        if (callback) callback();
      }
    });
  });
}

// Phase 3: Apply composite scoring to all scanner results
function applyCompositeScoringToAll(allScannedData) {
  console.log('[SCAN_ALL] Applying composite scoring and re-filtering with full data...');

  for (var scanner in allScannedData) {
    var data = allScannedData[scanner];
    if (!data || !window.SCANNER_ENGINE) continue;

    // Phase 3: Re-filter with full data (now has ROE from detail fetching)
    // This will properly separate Tier 2 (with ROE >= 15%) and Elite
    var filtered = window.SCANNER_ENGINE.applyFilters(data.all, false);

    // Update the scanner data with new filters
    data.tier1 = filtered.tier1;
    data.tier2 = filtered.tier2;
    data.tier3 = filtered.tier3;
  }

  console.log('[SCAN_ALL] Composite scoring and re-filtering complete');
}

// Phase 2: Multi-scanner fusion - update scanner counts for overlapping stocks
function applyMultiScannerFusion(allScannedData) {
  const stockMap = {};

  for (const scanner in allScannedData) {
    const data = allScannedData[scanner];
    if (!data) continue;

    data.all.forEach(function(stock) {
      const key = stock.name.toLowerCase().replace(/\s+/g, '');
      if (!stockMap[key]) {
        stockMap[key] = {
          name: stock.name,
          scanners: [],
          scannerCount: 0
        };
      }
      stockMap[key].scannerCount++;
      stockMap[key].scanners.push(scanner);
    });
  }

  // Update all scanner data with fusion information
  for (const scanner in scanData) {
    if (scanData[scanner] && scanData[scanner].all) {
      scanData[scanner].all.forEach(function(stock) {
        const key = stock.name.toLowerCase().replace(/\s+/g, '');
        if (stockMap[key]) {
          stock.scannerCount = stockMap[key].scannerCount;
          stock.scanners = stockMap[key].scanners;
        }
      });
    }
  }

  saveData();
  updateUI();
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

// Update elite stocks list (Phase 1 & 2: Enhanced with composite score and risk flags)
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

    // Phase 2: Composite score display
    const compositeScore = stock.compositeScore || 0;
    const scoreClass = compositeScore >= 85 ? 'excellent' : compositeScore >= 75 ? 'good' : 'fair';

    // Phase 2: Risk flags display
    let riskFlagsHtml = '';
    if (stock.riskFlags && stock.riskFlags.length > 0) {
      riskFlagsHtml = '<div class="risk-flags">';
      stock.riskFlags.forEach(function(flag) {
        const severityClass = flag.severity === 'HIGH' ? 'risk-high' : 'risk-medium';
        riskFlagsHtml += '<span class="risk-flag ' + severityClass + '">' + flag.type + '</span>';
      });
      riskFlagsHtml += '</div>';
    }

    // Multi-scanner indicator
    const scannerBadge = stock.scannerCount >= 2 ?
      '<span class="scanner-badge">×' + stock.scannerCount + '</span>' : '';

    item.innerHTML = `
      <div class="stock-header">
        <div class="stock-name">${stock.name}</div>
        <div class="composite-score ${scoreClass}">${compositeScore}</div>
        ${scannerBadge}
      </div>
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
        <div class="stock-metric">
          <span class="stock-metric-label">R</span>
          <span class="stock-metric-value">${stock.roe.toFixed(1)}%</span>
        </div>
      </div>
      ${riskFlagsHtml}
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

// Export to CSV (Phase 1 & 2: Enhanced format with all metrics)
function exportToCSV() {
  // Phase 2: Enhanced CSV with composite scores, risk flags, and all metrics
  let csv = 'Tier,Company,Composite,Profit%,Sales%,NPM%,ROE%,PE,PEG,PB,D/E,Scanners,RiskFlags,URL\n';

  // Collect all unique stocks with their highest composite score
  const stockMap = {};

  for (let scanner in scanData) {
    if (scanData[scanner]) {
      scanData[scanner].tier3.forEach(function(s) {
        const key = s.name.toLowerCase().replace(/\s+/g, '');
        if (!stockMap[key] || (stockMap[key].compositeScore || 0) < (s.compositeScore || 0)) {
          stockMap[key] = s;
        }
      });

      const tier2Only = scanData[scanner].tier2.filter(function(s) {
        return (s.compositeScore || 0) < 75;
      });

      tier2Only.forEach(function(s) {
        const key = s.name.toLowerCase().replace(/\s+/g, '');
        if (!stockMap[key] || (stockMap[key].compositeScore || 0) < (s.compositeScore || 0)) {
          stockMap[key] = s;
        }
      });
    }
  }

  // Convert to array and sort by composite score
  const allStocks = Object.values(stockMap).sort(function(a, b) {
    return (b.compositeScore || 0) - (a.compositeScore || 0);
  });

  // Generate CSV rows
  allStocks.forEach(function(s) {
    const tier = (s.compositeScore || 0) >= 75 ? 'Elite' : 'Quality';
    const composite = s.compositeScore || 0;
    const riskFlags = s.riskFlags ? s.riskFlags.map(function(f) { return f.type; }).join(';') : '';
    const scanners = s.scanners ? s.scanners.join('+') : (s.scannedFrom || '');
    const peg = s.peg ? s.peg.toFixed(2) : 'N/A';
    const pb = s.pb || 'N/A';
    const deRatio = s.deRatio || 'N/A';
    const roe = s.roe || 0;

    csv += `${tier},${s.name},${composite},${s.profitGrowth},${s.salesGrowth},${s.npm},${roe},${s.pe},${peg},${pb},${deRatio},${scanners},"${riskFlags}",${s.url}\n`;
  });

  const blob = new Blob([csv], {type: 'text/csv'});
  const url = URL.createObjectURL(blob);
  const today = new Date().toISOString().split('T')[0];

  // Create download link and click it (works in all contexts)
  const a = document.createElement('a');
  a.href = url;
  a.download = `moneycontrol-scan-enhanced-${today}.csv`;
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

  // Use Promise-based approach for proper async handling
  var cacheChecks = [];

  portfolioData.forEach(function(holding) {
    const stockData = findStockInScannerResults(holding.instrument);

    if (stockData) {
      // Found in scanner results
      results.analyzed++;
      const recommendation = generateRecommendation(holding, stockData);
      results.recommendations.push(recommendation);
      recommendations.push(recommendation);

      if (stockData.tier === 'elite') results.elite++;
      if (stockData.tier === 'tier2') results.tier2++;
    } else {
      // Stock not in scanner results - check cache asynchronously
      cacheChecks.push(new Promise(function(resolve) {
        window.STOCK_CACHE.exists(holding.instrument, function(exists) {
          if (exists) {
            window.STOCK_CACHE.get(holding.instrument, function(cached) {
              // Found in cache - analyze with cached data
              results.analyzed++;
              const recommendation = generateRecommendationFromCache(holding, cached.data);
              results.recommendations.push(recommendation);
              recommendations.push(recommendation);

              if (recommendation.tier === 'elite') results.elite++;
              if (recommendation.tier === 'tier2') results.tier2++;

              resolve();
            });
          } else {
            // Not in cache - still show as NOT SCANNED but don't exclude
            recommendations.push({
              instrument: holding.instrument,
              quantity: holding.quantity,
              currentValue: holding.curValue,
              pnl: holding.pnl,
              tier: 'unclassified',
              action: 'NOT SCANNED',
              reason: 'Stock not found in scanner results or cache. May not meet current criteria.',
              metrics: null,
              compositeScore: 0,
              riskFlags: []
            });
            resolve();
          }
        });
      }));
    }
  });

  // Wait for all cache checks to complete, then save and render
  Promise.all(cacheChecks).then(function() {
    savePortfolio();
    renderRecommendations(recommendations);
  });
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
  // Phase 2: Enhanced recommendation based on composite score
  const composite = stockData.compositeScore || 0;
  const profit = stockData.profitGrowth;
  const sales = stockData.salesGrowth;
  const npm = stockData.npm;
  const roe = stockData.roe;
  const riskFlags = stockData.riskFlags || [];

  let tier, action, reason;

  // Phase 2: Composite score based recommendations
  if (composite >= 85) {
    tier = 'elite';
    action = 'HOLD';
    reason = 'Exceptional fundamentals across all dimensions (Score: ' + composite + '/100)';
  } else if (composite >= 75) {
    tier = 'elite';
    action = 'HOLD';
    reason = 'Strong multi-dimensional fundamentals (Score: ' + composite + '/100)';
  } else if (composite >= 60) {
    tier = 'tier2';
    action = 'HOLD';
    reason = 'Good fundamentals, maintain position (Score: ' + composite + '/100)';
  } else if (composite >= 45) {
    tier = 'tier1';
    action = 'REVIEW';
    reason = 'Moderate score, review risk flags (Score: ' + composite + '/100)';
  } else {
    tier = 'unclassified';
    action = riskFlags.length > 0 ? 'SELL' : 'REVIEW';
    reason = 'Low composite score (' + composite + '/100)' +
             (riskFlags.length > 0 ? '. Risk: ' + riskFlags.map(f => f.type).join(', ') : '');
  }

  // Phase 2: Override action based on risk flags
  const highRiskFlags = riskFlags.filter(function(f) { return f.severity === 'HIGH'; });
  if (highRiskFlags.length > 0 && action === 'HOLD') {
    action = 'REVIEW';
    reason += '. HIGH RISK FLAGS: ' + highRiskFlags.map(f => f.type).join(', ');
  }

  return {
    instrument: holding.instrument,
    quantity: holding.quantity,
    currentValue: holding.curValue,
    pnl: holding.pnl,
    tier: tier,
    action: action,
    reason: reason,
    compositeScore: composite,
    metrics: { profit: profit, sales: sales, npm: npm, roe: roe },
    riskFlags: riskFlags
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

    // Phase 2: Composite score badge
    const composite = rec.compositeScore || 0;
    const scoreClass = composite >= 75 ? 'score-excellent' : composite >= 60 ? 'score-good' : 'score-fair';
    const compositeBadge = composite > 0 ?
      `<span class="composite-badge ${scoreClass}">${composite}/100</span>` : '';

    // Phase 2: Risk flags display
    let riskFlagsHtml = '';
    if (rec.riskFlags && rec.riskFlags.length > 0) {
      riskFlagsHtml = '<div class="risk-flags">';
      rec.riskFlags.forEach(function(flag) {
        const severityClass = flag.severity === 'HIGH' ? 'risk-high' : 'risk-medium';
        riskFlagsHtml += '<span class="risk-flag ' + severityClass + '">' + flag.type + '</span>';
      });
      riskFlagsHtml += '</div>';
    }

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
          <div class="recommendation-metric">
            <span>R:</span>
            <span>${rec.metrics.roe.toFixed(1)}%</span>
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
      ${riskFlagsHtml}
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
        <span>${tierBadge} ${compositeBadge}</span>
        <span style="font-size: 11px; color: var(--text-secondary);">Qty: ${rec.quantity} | P&L: <span class="${pnlClass}">${pnlSign}₹${rec.pnl.toLocaleString('en-IN')}</span></span>
      </div>
    `;

    container.appendChild(item);
  });
}

// ============================================
// FILE SYSTEM STORAGE - Persistent JSON dump
// ============================================

var DB_NAME = 'StockScannerDB';
var DB_VERSION = 1;
var STORE_NAME = 'settings';

// Session directory handle (valid during current session with permission)
var sessionDirHandle = null;

// Open IndexedDB for storing directory handle
function openDB() {
  return new Promise(function(resolve, reject) {
    var request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = function() { reject(request.error); };
    request.onsuccess = function() { resolve(request.result); };
    request.onupgradeneeded = function(e) {
      var db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

// Save directory handle to IndexedDB
function saveDirectoryHandle(handle) {
  return openDB().then(function(db) {
    return new Promise(function(resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readwrite');
      var store = tx.objectStore(STORE_NAME);
      store.put(handle, 'storageFolder');
      tx.oncomplete = function() { resolve(); };
      tx.onerror = function() { reject(tx.error); };
    });
  });
}

// Get directory handle from IndexedDB
function getDirectoryHandle() {
  return openDB().then(function(db) {
    return new Promise(function(resolve, reject) {
      var tx = db.transaction(STORE_NAME, 'readonly');
      var store = tx.objectStore(STORE_NAME);
      var request = store.get('storageFolder');
      request.onsuccess = function() { resolve(request.result); };
      request.onerror = function() { reject(request.error); };
    });
  });
}

// Set storage folder (user triggered)
function setStorageFolder() {
  if (!window.showDirectoryPicker) {
    showNotification('Not Supported', 'File System Access API not available. Use Chrome/Edge 86+');
    return;
  }

  window.showDirectoryPicker().then(function(handle) {
    return saveDirectoryHandle(handle);
  }).then(function() {
    sessionDirHandle = null; // Reset session handle
    showNotification('Folder Set', 'Click Scan to grant permission & save');
    document.getElementById('storageFolderStatus').textContent = 'Set';
  }).catch(function(err) {
    if (err.name !== 'AbortError') {
      console.error('Folder selection error:', err);
      showNotification('Error', 'Failed to set folder: ' + err.message);
    }
  });
}

// Auto-save JSON to configured folder
function autoSaveJSON() {
  // Use session handle if available (already has permission from user gesture)
  if (sessionDirHandle) {
    var now = new Date();
    var dateStr = now.toISOString().split('T')[0];

    saveScanDataToFile(sessionDirHandle, dateStr);
    saveStockCacheToFile(sessionDirHandle, dateStr);
    return;
  }

  console.log('[AUTO_SAVE] No session handle - permission not requested during scan');
}

// Request storage permission (must be called during user gesture)
function requestStoragePermission() {
  return getDirectoryHandle().then(function(dirHandle) {
    if (!dirHandle) {
      console.log('[PERMISSION] No folder configured');
      return Promise.resolve(); // No error, just skip saving
    }

    // Check if we have permission
    return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
      if (permission === 'granted') {
        sessionDirHandle = dirHandle;
        console.log('[PERMISSION] Already granted');
        return;
      }

      // Request permission (only works during user gesture)
      console.log('[PERMISSION] Requesting permission...');
      return dirHandle.requestPermission({ mode: 'readwrite' }).then(function(newPermission) {
        if (newPermission === 'granted') {
          sessionDirHandle = dirHandle;
          console.log('[PERMISSION] Granted');
        } else {
          console.log('[PERMISSION] Denied');
        }
      });
    });
  }).catch(function(err) {
    console.log('[PERMISSION] Error:', err.name, err.message);
    // Don't throw - allow scan to continue without saving
  });
}

// Save scan data to JSON file
function saveScanDataToFile(dirHandle, dateStr) {
  var fileName = 'scan-results-' + dateStr + '.json';

  dirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
    return fileHandle.createWritable();
  }).then(function(writable) {
    var data = {
      timestamp: new Date().toISOString(),
      scanData: scanData,
      summary: {
        totalStocks: 0,
        tier1: 0,
        tier2: 0,
        elite: 0
      }
    };

    for (var scanner in scanData) {
      if (scanData[scanner]) {
        data.summary.totalStocks += scanData[scanner].all.length;
        data.summary.tier1 += scanData[scanner].tier1.length;
        data.summary.tier2 += scanData[scanner].tier2.length;
        data.summary.elite += scanData[scanner].tier3.length;
      }
    }

    return writable.write(JSON.stringify(data, null, 2)).then(function() {
      return writable.close();
    });
  }).then(function() {
    console.log('[AUTO_SAVE] Scan data saved to', fileName);
  }).catch(function(err) {
    console.error('[AUTO_SAVE] Error saving scan data:', err.name, err.message);
  });
}

// Save stock cache to JSON file
function saveStockCacheToFile(dirHandle, dateStr) {
  var fileName = 'stock-cache-' + dateStr + '.json';

  window.STOCK_CACHE.getAll(function(cached) {
    dirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
      return fileHandle.createWritable();
    }).then(function(writable) {
      var data = {
        timestamp: new Date().toISOString(),
        totalCached: Object.keys(cached).length,
        stocks: cached
      };

      return writable.write(JSON.stringify(data, null, 2)).then(function() {
        return writable.close();
      });
    }).then(function() {
      console.log('[AUTO_SAVE] Stock cache saved to', fileName);
    }).catch(function(err) {
      console.error('[AUTO_SAVE] Error saving cache:', err.name, err.message);
    });
  });
}

// ============================================
// STOCK DETAILS TAB - Load and view stored stocks
// ============================================

// Load stock cache JSON from storage folder
function loadStockCacheFromStorage() {
  getDirectoryHandle().then(function(dirHandle) {
    if (!dirHandle) {
      showNotification('No Folder', 'Please set storage folder first');
      return;
    }

    // This is a user gesture (button click), so we can request permission
    return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
      if (permission !== 'granted') {
        console.log('[STOCK_DETAILS] Requesting permission...');
        return dirHandle.requestPermission({ mode: 'readwrite' }).then(function(newPermission) {
          if (newPermission !== 'granted') {
            throw new Error('Permission denied');
          }
          sessionDirHandle = dirHandle; // Store for later use
          return dirHandle;
        });
      }
      sessionDirHandle = dirHandle;
      return dirHandle;
    }).then(function(validHandle) {
      document.getElementById('storageFolderStatus').textContent = 'Set';

      return validHandle.values().then(function(handles) {
        var cacheFiles = [];
        for (var handle of handles) {
          if (handle.kind === 'file' && handle.name.indexOf('stock-cache-') === 0) {
            cacheFiles.push(handle);
          }
        }

        if (cacheFiles.length === 0) {
          document.getElementById('stocksLoadedCount').textContent = '0';
          showNotification('No Cache', 'No stock cache files found');
          return;
        }

        cacheFiles.sort(function(a, b) {
          return b.name.localeCompare(a.name);
        });

        var latestFile = cacheFiles[0];
        console.log('[STOCK_DETAILS] Loading:', latestFile.name);

        return latestFile.getFile().then(function(file) {
          return file.text();
        }).then(function(text) {
          try {
            var data = JSON.parse(text);
            loadedStockCache = data.stocks || {};
            var count = Object.keys(loadedStockCache).length;

            document.getElementById('stocksLoadedCount').textContent = count;
            showNotification('Loaded', count + ' stocks');

            var searchValue = document.getElementById('stockSearchInput').value;
            if (searchValue.trim()) {
              searchStocks();
            }

          } catch (e) {
            console.error('[STOCK_DETAILS] Parse error:', e);
            showNotification('Error', 'Failed to parse cache file');
          }
        });
      });
    });
  }).catch(function(err) {
    console.error('[STOCK_DETAILS] Error:', err);
    showNotification('Error', err.name + ': ' + err.message);
  });
}

// Search stocks in loaded cache
function searchStocks() {
  var query = document.getElementById('stockSearchInput').value.toLowerCase().trim();
  var resultsContainer = document.getElementById('stockSearchResults');

  if (!query) {
    resultsContainer.innerHTML = '<div class="empty">Enter stock name to search</div>';
    return;
  }

  if (Object.keys(loadedStockCache).length === 0) {
    resultsContainer.innerHTML = '<div class="empty">Click "Load Storage" first</div>';
    return;
  }

  var results = [];
  for (var key in loadedStockCache) {
    var stock = loadedStockCache[key];
    if (stock.data) {
      var name = stock.data.name || stock.symbol || key;
      if (name.toLowerCase().indexOf(query) > -1) {
        results.push({ key: key, name: name, data: stock.data, cached: stock });
      }
    }
  }

  if (results.length === 0) {
    resultsContainer.innerHTML = '<div class="empty">No stocks found</div>';
    return;
  }

  // Sort by relevance (name starts with query first)
  results.sort(function(a, b) {
    var aStarts = a.name.toLowerCase().indexOf(query) === 0;
    var bStarts = b.name.toLowerCase().indexOf(query) === 0;
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    return a.name.localeCompare(b.name);
  });

  // Limit to 50 results
  results = results.slice(0, 50);

  resultsContainer.innerHTML = '';
  results.forEach(function(result) {
    var item = document.createElement('div');
    item.className = 'search-result-item';

    var meta = 'Cached: ' + new Date(result.cached.timestamp).toLocaleDateString();
    if (result.data.compositeScore) {
      meta += ' | Score: ' + result.data.compositeScore;
    }

    item.innerHTML = `
      <div class="result-name">${result.name}</div>
      <div class="result-meta">${meta}</div>
    `;

    item.addEventListener('click', function() {
      showStockDetail(result);
    });

    resultsContainer.appendChild(item);
  });
}

// Show detailed view of a stock
function showStockDetail(result) {
  var detailView = document.getElementById('stockDetailView');
  var stockNameEl = document.getElementById('detailStockName');
  var detailContent = document.getElementById('detailContent');

  stockNameEl.textContent = result.name;
  detailView.removeAttribute('hidden');

  var data = result.data;
  var html = '';

  // Core Metrics
  html += '<div class="detail-section">';
  html += '<div class="detail-section-title">Growth Metrics</div>';
  html += '<div class="detail-metrics-grid">';
  html += createMetricRow('Profit Growth', data.profitGrowth, '%');
  html += createMetricRow('Sales Growth', data.salesGrowth, '%');
  html += createMetricRow('NPM', data.npm, '%');
  html += createMetricRow('ROE', data.roe, '%', data.roe >= 15);
  html += '</div></div>';

  // Valuation
  html += '<div class="detail-section">';
  html += '<div class="detail-section-title">Valuation</div>';
  html += '<div class="detail-metrics-grid">';
  html += createMetricRow('PE', data.pe, '');
  html += createMetricRow('P/B', data.pb, '');
  html += createMetricRow('PEG', data.peg ? data.peg.toFixed(2) : 'N/A', '');
  html += createMetricRow('D/E', data.deRatio, '');
  html += '</div></div>';

  // Composite Score
  if (data.compositeScore !== undefined) {
    var scoreClass = data.compositeScore >= 75 ? 'highlight' : data.compositeScore >= 60 ? 'warning' : '';
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Quality Score</div>';
    html += '<div class="detail-metric">';
    html += '<span class="detail-metric-label">Composite Score</span>';
    html += '<span class="detail-metric-value ' + scoreClass + '">' + data.compositeScore + '/100</span>';
    html += '</div>';

    if (data.scores) {
      html += '<div style="margin-top: 8px;">';
      html += createMetricRow('Growth', data.scores.growth, '/40');
      html += createMetricRow('Quality', data.scores.quality, '/30');
      html += createMetricRow('Valuation', data.scores.valuation, '/20');
      html += createMetricRow('Technical', data.scores.technical, '/10');
      html += '</div>';
    }
    html += '</div>';
  }

  // Risk Flags
  if (data.riskFlags && data.riskFlags.length > 0) {
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Risk Flags</div>';
    data.riskFlags.forEach(function(flag) {
      var flagClass = flag.severity === 'HIGH' ? 'danger' : 'warning';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">' + flag.type + '</span>';
      html += '<span class="detail-metric-value ' + flagClass + '">' + flag.message + '</span>';
      html += '</div>';
    });
    html += '</div>';
  }

  // Scanner Info
  if (data.scanners && data.scanners.length > 0) {
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Scanner Presence</div>';
    html += '<div class="detail-metric">';
    html += '<span class="detail-metric-label">Scanners</span>';
    html += '<span class="detail-metric-value">' + data.scanners.join(', ') + '</span>';
    html += '</div>';
    html += '</div>';
  }

  // URL
  if (data.url) {
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Source</div>';
    html += '<a href="' + data.url + '" target="_blank" class="detail-url">' + data.url + '</a>';
    html += '</div>';
  }

  // Cache Timestamp
  html += '<div class="detail-section">';
  html += '<div class="detail-section-title">Cache Info</div>';
  html += '<div class="detail-metric">';
  html += '<span class="detail-metric-label">Cached</span>';
  html += '<span class="detail-metric-value">' + new Date(result.cached.timestamp).toLocaleString() + '</span>';
  html += '</div>';
  html += '</div>';

  detailContent.innerHTML = html;

  // Scroll detail view into view
  detailView.scrollIntoView({ behavior: 'smooth' });
}

// Helper to create metric row
function createMetricRow(label, value, suffix, highlight) {
  var valueStr = value !== undefined && value !== null ? value.toFixed(1) + suffix : 'N/A';
  var valueClass = '';
  if (highlight === true) valueClass = 'highlight';
  if (highlight === false) valueClass = 'warning';

  return `
    <div class="detail-metric">
      <span class="detail-metric-label">${label}</span>
      <span class="detail-metric-value ${valueClass}">${valueStr}</span>
    </div>
  `;
}

// Close stock detail view
function closeStockDetail() {
  document.getElementById('stockDetailView').setAttribute('hidden', '');
}
