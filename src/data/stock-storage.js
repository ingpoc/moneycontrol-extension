// ============================================
// STOCK STORAGE - File System Operations
// ============================================
// Handles individual stock JSON files and folder operations

var STOCK_STORAGE = (function() {
  var DB_NAME = 'StockScannerDB';
  var DB_VERSION = 1;
  var STORE_NAME = 'settings';

  // Session directory handle (valid during current session with permission)
  var sessionDirHandle = null;

  // Default storage path hint for user
  var DEFAULT_STORAGE_PATH = '/Users/gurusharan/Documents/Stocks';

  // ============================================
  // Helper Functions
  // ============================================

  function showNotification(title, message) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: title,
      message: message
    });
  }

  // ============================================
  // IndexedDB Operations
  // ============================================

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

  // ============================================
  // Folder Management
  // ============================================

  function setStorageFolder() {
    if (!window.showDirectoryPicker) {
      showNotification('Not Supported', 'File System Access API not available. Use Chrome/Edge 86+');
      return Promise.reject(new Error('Not supported'));
    }

    showNotification('Select Folder', 'Choose: ' + DEFAULT_STORAGE_PATH);

    var startIn = 'documents';
    return window.showDirectoryPicker({ startIn: startIn }).then(function(handle) {
      return saveDirectoryHandle(handle);
    }).then(function() {
      sessionDirHandle = null; // Reset session handle
      showNotification('Folder Set', 'Storage configured. Click "Load Storage" to view stocks.');
      updateFolderStatus('Set');
    }).catch(function(err) {
      if (err.name !== 'AbortError') {
        console.error('Folder selection error:', err);
        showNotification('Error', 'Failed to set folder: ' + err.message);
      }
      throw err;
    });
  }

  function requestPermission() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('[STORAGE] 🔐 requestPermission called');
    return getDirectoryHandle().then(function(dirHandle) {
      if (!dirHandle) {
        console.log('[STORAGE] ⚠️ No folder configured yet - user needs to select folder once');
        console.log('[STORAGE] 💡 Click "Set Folder" and select Documents/Stocks');
        sessionDirHandle = null;
        // Show notification to guide user
        showNotification('Setup Required', 'Click "Set Folder" and select Documents/Stocks (one-time setup)');
        return Promise.resolve();
      }

      console.log('[STORAGE] 📂 Found saved folder handle, checking permission...');
      return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
        console.log('[STORAGE] 🔍 Current permission:', permission);
        if (permission === 'granted') {
          sessionDirHandle = dirHandle;
          console.log('[STORAGE] ✅ Permission already granted, sessionDirHandle SET');
          console.log('═══════════════════════════════════════════════════════════');
          return dirHandle;
        }

        console.log('[STORAGE] 🙋 Requesting permission from user (click Allow in popup)...');
        return dirHandle.requestPermission({ mode: 'readwrite' }).then(function(newPermission) {
          console.log('[STORAGE] 🔍 New permission:', newPermission);
          if (newPermission === 'granted') {
            sessionDirHandle = dirHandle;
            console.log('[STORAGE] ✅ Permission GRANTED, sessionDirHandle SET');
            showNotification('Folder Access Granted', 'Stock files will be saved to your Documents/Stocks folder');
          } else {
            console.log('[STORAGE] ❌ Permission DENIED, sessionDirHandle NOT set');
            sessionDirHandle = null;
          }
          console.log('═══════════════════════════════════════════════════════════');
          return dirHandle;
        });
      });
    }).catch(function(err) {
      console.log('[STORAGE] ❌ Error in requestPermission:', err.name, err.message);
      sessionDirHandle = null;
      console.log('═══════════════════════════════════════════════════════════');
    });
  }

  // Auto-initialize: Try to restore permission on load (called from sidepanel)
  function autoRestorePermission() {
    console.log('[STORAGE] 🔄 Auto-restore permission check...');
    return getDirectoryHandle().then(function(dirHandle) {
      if (!dirHandle) {
        console.log('[STORAGE] 📁 No folder saved yet - waiting for user to set folder');
        return null;
      }

      return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
        if (permission === 'granted') {
          sessionDirHandle = dirHandle;
          console.log('[STORAGE] ✅ Auto-restored folder access');
          return dirHandle;
        }
        console.log('[STORAGE] 🔒 Folder saved but permission needed - will request on next action');
        return null;
      });
    }).catch(function(err) {
      console.log('[STORAGE] ⚠️ Auto-restore failed:', err.message);
      return null;
    });
  }

  function getSessionHandle() {
    return sessionDirHandle;
  }

  function updateFolderStatus(status) {
    var el = document.getElementById('storageFolderStatus');
    if (el) {
      el.textContent = status;
      if (status === 'Set' || status === 'Connected') {
        el.style.color = 'var(--success)';
      } else if (status === 'Error') {
        el.style.color = 'var(--danger)';
      } else {
        el.style.color = 'var(--text-tertiary)';
      }
    }
  }

  // ============================================
  // Individual Stock File Operations
  // ============================================

  function saveStockToFile(stockName, stockData) {
    console.log('───────────────────────────────────────────────────────────');
    console.log('[STORAGE_FILE] 📥 saveStockToFile called');
    console.log('[STORAGE_FILE] 📥 Input stockName:', stockName);
    console.log('[STORAGE_FILE] 📥 sessionDirHandle:', sessionDirHandle ? 'EXISTS' : 'NULL');

    if (!sessionDirHandle) {
      console.error('[STORAGE_FILE] ❌ REJECTED: No directory handle!');
      return Promise.reject(new Error('No directory handle'));
    }

    // Use stock_symbol from data if stockName is empty
    if (!stockName || stockName === '' || stockName === 'undefined' || stockName === 'null') {
      console.log('[STORAGE_FILE] ⚠️ Empty stockName, looking for fallback...');
      if (stockData && stockData.stock_symbol) {
        stockName = stockData.stock_symbol;
        console.log('[STORAGE_FILE] 📝 Using stock_symbol:', stockName);
      } else if (stockData && stockData.company_info && stockData.company_info.name) {
        stockName = stockData.company_info.name;
        console.log('[STORAGE_FILE] 📝 Using company_info.name:', stockName);
      } else {
        stockName = 'unknown_' + Date.now();
        console.log('[STORAGE_FILE] 📝 Using fallback name:', stockName);
      }
    }

    // Sanitize stock name for filename
    var safeName = stockName.replace(/[^a-zA-Z0-9]/g, '_');
    var fileName = safeName + '.json';
    console.log('[STORAGE_FILE] 📄 Filename:', fileName);

    // Don't create files with empty names
    if (!safeName || safeName === '' || safeName === '_') {
      console.error('[STORAGE_FILE] ❌ Invalid file name, skipping save');
      return Promise.reject(new Error('Invalid file name'));
    }

    console.log('[STORAGE_FILE] 📂 Getting file handle for:', fileName);
    return sessionDirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
      console.log('[STORAGE_FILE] ✓ Got file handle, creating writable...');
      return fileHandle.createWritable();
    }).then(function(writable) {
      console.log('[STORAGE_FILE] ✓ Got writable, preparing data in eternal format...');

      // Save directly in eternal.json format (not wrapped)
      // Convert keys to numbered format like the sample
      var eternalData = {
        stock_symbol: stockData.stock_symbol || stockName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(),
        analysis_date: stockData.analysis_date || new Date().toISOString().split('T')[0],
        data_source: stockData.data_source || 'Moneycontrol',
        company_info: stockData.company_info || {},
        current_price_info: stockData.current_price_info || {},
        key_metrics: stockData.key_metrics || {},
        '1_fundamental_analysis': stockData.fundamental_analysis || {},
        '2_valuation_metrics': stockData.valuation_metrics || {},
        '3_growth_potential': stockData.growth_potential || {},
        '4_risk_metrics': stockData.risk_metrics || {},
        '5_market_conditions': stockData.market_conditions || {},
        '6_qualitative_factors': stockData.qualitative_factors || {},
        analysis_summary_and_recommendation: stockData.analysis_summary_and_recommendation || {},
        metadata: stockData.metadata || {
          scraped_date: new Date().toISOString(),
          data_source: 'Moneycontrol.com',
          stock_url: stockData.url || '',
          analysis_type: 'Comprehensive Fundamental & Valuation Analysis',
          disclaimer: 'This analysis is for informational purposes only. Not investment advice.'
        }
      };

      var jsonStr = JSON.stringify(eternalData, null, 2);
      console.log('[STORAGE_FILE] 📝 Data size:', jsonStr.length, 'bytes');

      return writable.write(jsonStr).then(function() {
        console.log('[STORAGE_FILE] ✓ Write complete, closing...');
        return writable.close();
      });
    }).then(function() {
      console.log('[STORAGE_FILE] ✅ SAVED SUCCESSFULLY:', fileName);
      console.log('───────────────────────────────────────────────────────────');
    }).catch(function(err) {
      console.error('[STORAGE_FILE] ❌ ERROR saving', fileName);
      console.error('[STORAGE_FILE] ❌ Error name:', err.name);
      console.error('[STORAGE_FILE] ❌ Error message:', err.message);
      console.log('───────────────────────────────────────────────────────────');
      throw err;
    });
  }

  function stockFileExists(stockName) {
    if (!sessionDirHandle) {
      return Promise.resolve(false);
    }

    var safeName = stockName.replace(/[^a-zA-Z0-9]/g, '_');
    var fileName = safeName + '.json';

    return sessionDirHandle.getFileHandle(fileName).then(function() {
      return true;
    }).catch(function() {
      return false;
    });
  }

  // ============================================
  // JSON File Management (used by Portfolio BUY Opportunities)
  // ============================================

  function stockJSONExists(stockName) {
    return stockFileExists(stockName);
  }

  function getStockJSONAge(stockName) {
    if (!sessionDirHandle) {
      return Promise.resolve(999); // Return high age if no handle
    }

    var safeName = stockName.replace(/[^a-zA-Z0-9]/g, '_');
    var fileName = safeName + '.json';

    return sessionDirHandle.getFileHandle(fileName).then(function(fileHandle) {
      return fileHandle.getFile();
    }).then(function(file) {
      return file.text();
    }).then(function(text) {
      var data = JSON.parse(text);
      var timestamp = data.timestamp || (data.metadata && data.metadata.scraped_date) || null;

      if (!timestamp) {
        return 999; // Unknown age, treat as stale
      }

      var fileDate = new Date(timestamp);
      var now = new Date();
      var diffMs = now - fileDate;
      var diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      return diffDays;
    }).catch(function(err) {
      console.log('[STORAGE] Error getting JSON age for', stockName, ':', err.message);
      return 999; // Error = treat as stale
    });
  }

  function getStockJSON(stockName) {
    return loadStockFromFile(stockName);
  }

  function listAllStockJSONs() {
    if (!sessionDirHandle) {
      return Promise.resolve([]);
    }

    return listStockFiles().then(function(files) {
      var loadPromises = files.map(function(handle) {
        return handle.getFile().then(function(file) {
          return file.text();
        }).then(function(text) {
          var data = JSON.parse(text);
          return data.data || data;
        }).catch(function() {
          return null;
        });
      });

      return Promise.all(loadPromises);
    }).then(function(results) {
      return results.filter(function(r) { return r !== null; });
    });
  }

  function getStockJSONCount() {
    if (!sessionDirHandle) {
      return Promise.resolve(0);
    }

    return listStockFiles().then(function(files) {
      return files.length;
    });
  }

  function loadStockFromFile(stockName) {
    if (!sessionDirHandle) {
      return Promise.reject(new Error('No directory handle'));
    }

    var safeName = stockName.replace(/[^a-zA-Z0-9]/g, '_');
    var fileName = safeName + '.json';

    return sessionDirHandle.getFileHandle(fileName).then(function(fileHandle) {
      return fileHandle.getFile();
    }).then(function(file) {
      return file.text();
    }).then(function(text) {
      return JSON.parse(text);
    }).then(function(parsed) {
      return parsed.data;
    }).catch(function(err) {
      console.error('[STORAGE_FILE] Error loading', fileName, ':', err.name);
      return null;
    });
  }

  function listStockFiles() {
    if (!sessionDirHandle) {
      return Promise.reject(new Error('No directory handle'));
    }

    var stockFiles = [];
    return (async function() {
      for await (var handle of sessionDirHandle.values()) {
        if (handle.kind === 'file' && handle.name.endsWith('.json') && !handle.name.startsWith('stock-cache-')) {
          stockFiles.push(handle);
        }
      }
      return stockFiles;
    })();
  }

  // ============================================
  // Combined Cache File Operations
  // ============================================

  function saveScanDataToFile(dateStr) {
    if (!sessionDirHandle) return;

    var fileName = 'scan-results-' + dateStr + '.json';

    sessionDirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
      return fileHandle.createWritable();
    }).then(function(writable) {
      var data = {
        timestamp: new Date().toISOString(),
        scanData: window.scanData,
        summary: getScanSummary()
      };

      return writable.write(JSON.stringify(data, null, 2)).then(function() {
        return writable.close();
      });
    }).then(function() {
      console.log('[STORAGE] Scan data saved to', fileName);
    }).catch(function(err) {
      console.error('[STORAGE] Error saving scan data:', err.name, err.message);
    });
  }

  function saveStockCacheToFile(dateStr) {
    if (!sessionDirHandle) return;

    var fileName = 'stock-cache-' + dateStr + '.json';

    window.STOCK_CACHE.getAll(function(cached) {
      sessionDirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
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
        console.log('[STORAGE] Stock cache saved to', fileName);
      }).catch(function(err) {
        console.error('[STORAGE] Error saving cache:', err.name, err.message);
      });
    });
  }

  function getScanSummary() {
    var summary = {
      totalStocks: 0,
      tier1: 0,
      tier2: 0,
      elite: 0
    };

    for (var scanner in window.scanData) {
      if (window.scanData[scanner]) {
        summary.totalStocks += window.scanData[scanner].all.length;
        summary.tier1 += window.scanData[scanner].tier1.length;
        summary.tier2 += window.scanData[scanner].tier2.length;
        summary.elite += window.scanData[scanner].tier3.length;
      }
    }

    return summary;
  }

  // ============================================
  // Load Stock Cache from Storage
  // ============================================

  function loadStockCacheFromStorage() {
    console.log('[STORAGE] Load button clicked - loading individual stock JSON files');

    getDirectoryHandle().then(function(dirHandle) {
      if (!dirHandle) {
        showNotification('Folder Not Set', 'Click "Set Storage Folder" first, then select: ' + DEFAULT_STORAGE_PATH);
        return Promise.reject(new Error('No folder configured'));
      }

      console.log('[STORAGE] Directory handle found, requesting permission...');

      return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
        if (permission !== 'granted') {
          console.log('[STORAGE] Permission not granted, requesting...');
          return dirHandle.requestPermission({ mode: 'readwrite' }).then(function(newPermission) {
            if (newPermission !== 'granted') {
              throw new Error('Permission denied. Please allow access to the folder.');
            }
            sessionDirHandle = dirHandle;
            return dirHandle;
          });
        }
        console.log('[STORAGE] Permission already granted');
        sessionDirHandle = dirHandle;
        return dirHandle;
      });
    }).then(async function(validHandle) {
      updateFolderStatus('Connected');

      // Collect individual stock JSON files (not cache files)
      var stockFiles = [];
      try {
        for await (var handle of validHandle.values()) {
          // Load individual stock JSON files (not cache files, not eternal analysis files)
          if (handle.kind === 'file' && handle.name.endsWith('.json') &&
              !handle.name.startsWith('stock-cache-') &&
              !handle.name.startsWith('scan-results-') &&
              !handle.name.startsWith('eternal_ltd_')) {
            stockFiles.push(handle);
          }
        }
      } catch (iterErr) {
        console.error('[STORAGE] Error iterating directory:', iterErr);
        throw new Error('Could not read folder contents: ' + iterErr.message);
      }

      if (stockFiles.length === 0) {
        document.getElementById('stocksLoadedCount').textContent = '0';
        showNotification('No Stock Files', 'No individual stock JSON files found. Run a scan first.');
        return;
      }

      console.log('[STORAGE] Found', stockFiles.length, 'individual stock files');

      // Load all individual stock JSONs
      var loadedStocks = {};
      for (var i = 0; i < stockFiles.length; i++) {
        try {
          var file = await stockFiles[i].getFile();
          var text = await file.text();
          var data = JSON.parse(text);

          // Handle both formats: { name, data: {...} } and eternal format
          var stockName = data.name || data.data?.name || stockFiles[i].name.replace('.json', '');
          var stockData = data.data || data;

          loadedStocks[stockName.toLowerCase()] = {
            name: stockName,
            data: stockData,
            cached: { timestamp: data.timestamp || Date.now() }
          };
        } catch (fileErr) {
          console.error('[STORAGE] Error loading file', stockFiles[i].name, ':', fileErr);
        }
      }

      var count = Object.keys(loadedStocks).length;
      console.log('[STORAGE] Loaded', count, 'stocks from individual files');
      document.getElementById('stocksLoadedCount').textContent = count;

      // Set cache in STOCK_UI module
      STOCK_UI.setLoadedStockCache(loadedStocks);

      showNotification('Loaded Successfully', count + ' stocks loaded from individual files');

      // Show all stocks
      document.getElementById('stockSearchInput').value = '';
      STOCK_UI.searchStocks();

    }).catch(function(err) {
      console.error('[STORAGE] Error:', err);
      updateFolderStatus('Error');

      var errorMsg = err.message || err.toString();
      if (errorMsg.includes('permission') || errorMsg.includes('Permission')) {
        showNotification('Permission Error', 'Please allow folder access when prompted.');
      } else if (errorMsg.includes('No folder configured')) {
        showNotification('Setup Required', 'Click "Set Storage Folder" first and select: ' + DEFAULT_STORAGE_PATH);
      } else {
        showNotification('Error', errorMsg);
      }
    });
  }

  // ============================================
  // Public API
  // ============================================

  return {
    setStorageFolder: setStorageFolder,
    requestPermission: requestPermission,
    autoRestorePermission: autoRestorePermission,
    getSessionHandle: getSessionHandle,
    getDirectoryHandle: getDirectoryHandle,
    saveStockToFile: saveStockToFile,
    stockFileExists: stockFileExists,
    loadStockFromFile: loadStockFromFile,
    listStockFiles: listStockFiles,
    saveScanDataToFile: saveScanDataToFile,
    saveStockCacheToFile: saveStockCacheToFile,
    loadStockCacheFromStorage: loadStockCacheFromStorage,
    // JSON file management (used by Portfolio BUY Opportunities)
    stockJSONExists: stockJSONExists,
    getStockJSONAge: getStockJSONAge,
    getStockJSON: getStockJSON,
    listAllStockJSONs: listAllStockJSONs,
    getStockJSONCount: getStockJSONCount
  };

})();
