// ============================================
// STOCK FETCHER - Batch Fetching with Caching
// ============================================
// Handles progressive batch fetching of stock details

var STOCK_FETCHER = (function() {

  // ============================================
  // Batch Fetch for "Scan All"
  // ============================================

  function fetchBatch(batch, allScannedData, callback) {
    var processed = 0;
    var index = 0;
    var fetchedStocks = [];
    var failedStocks = [];
    var skippedStocks = [];
    var dirHandle = STOCK_STORAGE.getSessionHandle();
    var useFileCache = !!dirHandle;

    console.log('[FETCHER] Starting fetch for batch of ' + batch.length + ' stocks');
    console.log('[FETCHER] File-based cache:', useFileCache ? 'enabled' : 'disabled (using chrome.storage)');

    function processNext() {
      if (index >= batch.length) {
        console.log('[FETCHER] Batch complete.');
        console.log('[FETCHER] Fetched:', fetchedStocks.length);
        console.log('[FETCHER] Skipped (already cached):', skippedStocks.length);
        console.log('[FETCHER] Failed/Timeout:', failedStocks.length);

        // Mark ALL processed stocks (fetched + skipped + failed) as completed
        var allProcessedStocks = fetchedStocks.concat(skippedStocks, failedStocks);

        if (allProcessedStocks.length > 0) {
          console.log('[FETCHER] Marking ' + allProcessedStocks.length + ' stocks as completed');

          // Mark batch as completed
          window.STOCK_CACHE.markBatchCompleted(allProcessedStocks, function() {
            console.log('[FETCHER] Mark completed done');

            // Apply composite scoring and update UI
            SCANNER_UI.applyCompositeScoringToAll(allScannedData);
            SCANNER_UI.saveData();
            SCANNER_UI.updateUI();

            // Auto-save after each batch
            STOCK_STORAGE.saveScanDataToFile(new Date().toISOString().split('T')[0]);
            STOCK_STORAGE.saveStockCacheToFile(new Date().toISOString().split('T')[0]);

            // Show notification with progress
            window.STOCK_CACHE.getQueueStats(function(stats) {
              console.log('[FETCHER] Progress: ' + stats.completed + ' completed');
            });

            if (callback) callback();
          });
        } else {
          console.log('[FETCHER] No stocks to mark as completed');
          if (callback) callback();
        }
        return;
      }

      var stock = batch[index++];
      console.log('[FETCHER] (' + (index) + '/' + batch.length + ') Processing:', stock.name);

      if (useFileCache) {
        // Check if stock file already exists
        STOCK_STORAGE.stockFileExists(stock.name).then(function(exists) {
          if (exists) {
            console.log('[FETCHER] ✓ File exists, skipping:', stock.name);
            // Load from file and merge into stock
            STOCK_STORAGE.loadStockFromFile(stock.name).then(function(stockData) {
              if (stockData) {
                Object.assign(stock, stockData);
                console.log('[FETCHER] ✓ Loaded from file:', stock.name);
                skippedStocks.push(stock);
                processed++;
                processNext();
              } else {
                console.log('[FETCHER] ✗ Failed to load from file:', stock.name);
                failedStocks.push(stock);
                processed++;
                processNext();
              }
            }).catch(function() {
              console.log('[FETCHER] ✗ Error loading file:', stock.name);
              failedStocks.push(stock);
              processed++;
              processNext();
            });
          } else {
            // File doesn't exist, need to fetch from web
            fetchFromWeb();
          }
        }).catch(function(err) {
          console.error('[FETCHER] Error checking file for:', stock.name, err);
          // Continue with fetch if check fails
          fetchFromWeb();
        });
      } else {
        // No file handle - use chrome.storage cache
        window.STOCK_CACHE.exists(stock.name, function(exists) {
          if (exists) {
            console.log('[FETCHER] ✓ In chrome.storage, skipping:', stock.name);
            window.STOCK_CACHE.get(stock.name, function(cached) {
              if (cached && cached.data) {
                Object.assign(stock, cached.data);
                skippedStocks.push(stock);
              }
              processed++;
              processNext();
            });
          } else {
            fetchFromWeb();
          }
        });
      }

      function fetchFromWeb() {
        console.log('[FETCHER] Fetching from web:', stock.name);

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
                console.log('[FETCHER] Tab closed for:', stock.name);
                closeAndContinue();
                return;
              }

              if (tabInfo.status === 'complete') {
                clearInterval(checkInterval);

                // Try to extract details using ENHANCED_EXTRACTOR (uses PRO_EXTRACTOR internally)
                chrome.tabs.sendMessage(tabId, {action: 'extractStockDetails'}, function(detailResponse) {
                  if (detailResponse && detailResponse.success) {
                    console.log('[FETCHER] ✓ Extracted details for:', stock.name);
                    // Merge details into stock object
                    Object.assign(stock, detailResponse.details);
                    // Cache to chrome.storage
                    window.STOCK_CACHE.set(stock.name, detailResponse.details, null, function() {
                      console.log('[FETCHER] ✓ Cached to chrome.storage:', stock.name);
                      fetchedStocks.push(stock);

                      // Save to individual file if directory handle available
                      if (useFileCache) {
                        STOCK_STORAGE.saveStockToFile(stock.name, detailResponse.details).then(function() {
                          console.log('[FETCHER] ✓ Saved to file:', stock.name);
                        }).catch(function(err) {
                          console.error('[FETCHER] ✗ Failed to save file:', err.name);
                        }).finally(function() {
                          closeAndContinue();
                        });
                      } else {
                        closeAndContinue();
                      }
                    });
                  } else {
                    console.log('[FETCHER] ✗ Failed to extract:', stock.name);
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
              console.log('[FETCHER] ⏱ Timeout for:', stock.name);
              failedStocks.push(stock);
              closeAndContinue();
            }
          }, 15000);
        });
      }
    }

    processNext();
  }

  // ============================================
  // Fetch for "Scan Current Page"
  // ============================================

  function fetchDetailsForFilteredStocks(scanResults) {
    // Only fetch details for stocks that pass Tier 1 (have potential)
    var candidates = scanResults.tier2.concat(scanResults.tier3);

    if (candidates.length === 0) {
      console.log('[FETCHER] No candidates for detail fetching');
      return;
    }

    console.log('[FETCHER] Fetching details for ' + candidates.length + ' stocks...');

    // Check if we have directory handle for file-based caching
    var dirHandle = STOCK_STORAGE.getSessionHandle();
    var useFileCache = !!dirHandle;

    if (useFileCache) {
      console.log('[FETCHER] Using file-based caching');
    } else {
      console.log('[FETCHER] Using chrome.storage caching');
    }

    // Process candidates one at a time to avoid overwhelming
    var processed = 0;
    var index = 0;
    var fetched = 0;
    var skipped = 0;

    function processNext() {
      if (index >= candidates.length) {
        console.log('[FETCHER] Completed fetching details. Fetched:', fetched, 'Skipped:', skipped);
        // Apply composite scoring to all fetched stocks
        if (window.SCANNER_ENGINE) {
          candidates.forEach(function(stock) {
            if (window.SCANNER_ENGINE.calculateCompositeScore) {
              window.SCANNER_ENGINE.calculateCompositeScore(stock);
            }
          });
        }
        SCANNER_UI.saveData();
        SCANNER_UI.updateUI();
        return;
      }

      var stock = candidates[index++];

      if (useFileCache) {
        // Check if file exists
        STOCK_STORAGE.stockFileExists(stock.name).then(function(exists) {
          if (exists) {
            console.log('[FETCHER] File exists, loading:', stock.name);
            skipped++;
            STOCK_STORAGE.loadStockFromFile(stock.name).then(function(stockData) {
              if (stockData) {
                Object.assign(stock, stockData);
                processed++;
                processNext();
              } else {
                // File load failed, fetch from web
                fetchFromWeb();
              }
            }).catch(function() {
              fetchFromWeb();
            });
          } else {
            fetchFromWeb();
          }
        }).catch(function() {
          // Check failed, fetch from web
          fetchFromWeb();
        });
      } else {
        // No file handle, use chrome.storage
        window.STOCK_CACHE.exists(stock.name, function(exists) {
          if (exists) {
            console.log('[FETCHER] Using cached data for:', stock.name);
            skipped++;
            window.STOCK_CACHE.get(stock.name, function(cached) {
              Object.assign(stock, cached.data);
              processed++;
              processNext();
            });
          } else {
            fetchFromWeb();
          }
        });
      }

      function fetchFromWeb() {
        console.log('[FETCHER] Fetching from web:', stock.name);

        // Open stock page in background tab
        chrome.tabs.create({ url: stock.url, active: false }, function(tab) {
          var tabId = tab.id;
          var tabClosed = false;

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
                closeAndContinue();
                return;
              }

              if (tabInfo.status === 'complete') {
                clearInterval(checkInterval);

                // Try to extract details
                chrome.tabs.sendMessage(tabId, {action: 'extractStockDetails'}, function(detailResponse) {
                  if (detailResponse && detailResponse.success) {
                    console.log('[FETCHER] ✓ Extracted:', stock.name);
                    Object.assign(stock, detailResponse.details);
                    fetched++;

                    // Cache to chrome.storage
                    window.STOCK_CACHE.set(stock.name, detailResponse.details, null, function() {
                      console.log('[FETCHER] Cached:', stock.name);
                    });

                    // Save to individual file if directory handle available
                    if (useFileCache) {
                      STOCK_STORAGE.saveStockToFile(stock.name, detailResponse.details).then(function() {
                        closeAndContinue();
                      }).catch(function() {
                        closeAndContinue();
                      });
                    } else {
                      closeAndContinue();
                    }
                  } else {
                    console.log('[FETCHER] ✗ Failed:', stock.name);
                    closeAndContinue();
                  }
                });
              }
            });
          }, 500);

          // Timeout
          setTimeout(function() {
            clearInterval(checkInterval);
            if (!tabClosed) {
              console.log('[FETCHER] ⏱ Timeout:', stock.name);
              closeAndContinue();
            }
          }, 10000);
        });
      }
    }

    processNext();
  }

  // ============================================
  // Public API
  // ============================================

  return {
    fetchBatch: fetchBatch,
    fetchDetailsForFilteredStocks: fetchDetailsForFilteredStocks
  };

})();
