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
    return getDirectoryHandle().then(function(dirHandle) {
      if (!dirHandle) {
        console.log('[STORAGE] No folder configured');
        sessionDirHandle = null;
        return Promise.resolve();
      }

      return dirHandle.queryPermission({ mode: 'readwrite' }).then(function(permission) {
        if (permission === 'granted') {
          sessionDirHandle = dirHandle;
          console.log('[STORAGE] Permission already granted, sessionDirHandle set');
          return dirHandle;
        }

        console.log('[STORAGE] Requesting permission...');
        return dirHandle.requestPermission({ mode: 'readwrite' }).then(function(newPermission) {
          if (newPermission === 'granted') {
            sessionDirHandle = dirHandle;
            console.log('[STORAGE] Permission granted, sessionDirHandle set');
          } else {
            console.log('[STORAGE] Permission denied, sessionDirHandle not set');
            sessionDirHandle = null;
          }
          return dirHandle;
        });
      });
    }).catch(function(err) {
      console.log('[STORAGE] Error:', err.name, err.message);
      sessionDirHandle = null;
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
    if (!sessionDirHandle) {
      return Promise.reject(new Error('No directory handle'));
    }

    // Sanitize stock name for filename
    var safeName = stockName.replace(/[^a-zA-Z0-9]/g, '_');
    var fileName = safeName + '.json';

    return sessionDirHandle.getFileHandle(fileName, { create: true }).then(function(fileHandle) {
      return fileHandle.createWritable();
    }).then(function(writable) {
      var data = {
        name: stockName,
        data: stockData,
        timestamp: new Date().toISOString(),
        version: '3.0'
      };

      return writable.write(JSON.stringify(data, null, 2)).then(function() {
        return writable.close();
      });
    }).then(function() {
      console.log('[STORAGE_FILE] Saved:', fileName);
    }).catch(function(err) {
      console.error('[STORAGE_FILE] Error saving', fileName, ':', err.name);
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
    getSessionHandle: getSessionHandle,
    getDirectoryHandle: getDirectoryHandle,
    saveStockToFile: saveStockToFile,
    stockFileExists: stockFileExists,
    loadStockFromFile: loadStockFromFile,
    listStockFiles: listStockFiles,
    saveScanDataToFile: saveScanDataToFile,
    saveStockCacheToFile: saveStockCacheToFile,
    loadStockCacheFromStorage: loadStockCacheFromStorage
  };

})();
