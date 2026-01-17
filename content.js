// ============================================
// CONTENT SCRIPT - Runs on Moneycontrol pages
// ============================================

console.log('Moneycontrol Stock Scanner Extension loaded');

// ============================================
// DEBUG API - Exposed for browser automation
// ============================================
// Usage from browser automation:
// window.MONEYCONTROL_SCANNER.scan()
// window.MONEYCONTROL_SCANNER.getResults()
// window.MONEYCONTROL_SCANNER.getStatus()

window.MONEYCONTROL_SCANNER = {
  // Scan current page and return results
  scan: function() {
    try {
      var stocks = window.SCANNER_ENGINE.extractStocks();
      var results = window.SCANNER_ENGINE.applyFilters(stocks);
      var scannerType = window.SCANNER_ENGINE.detectScanner();

      // Store in local storage for side panel
      chrome.storage.local.get(['scanData'], function(data) {
        var scanData = data.scanData || {
          profitGrowth: null,
          salesGrowth: null,
          tripleDhamaka: null,
          increasingNPM: null
        };
        scanData[scannerType] = results;
        chrome.storage.local.set({
          scanData: scanData,
          lastScanTime: new Date().toISOString()
        });
      });

      return {
        success: true,
        scannerType: scannerType,
        results: results,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  },

  // Get latest scan results from storage
  getResults: function(callback) {
    chrome.storage.local.get(['scanData'], function(data) {
      callback(data.scanData || null);
    });
  },

  // Get current scanner type and status
  getStatus: function() {
    return {
      url: window.location.href,
      scannerType: window.SCANNER_ENGINE.detectScanner(),
      canScan: window.SCANNER_ENGINE.detectScanner() !== null
    };
  },

  // Clear all scan data
  clearData: function(callback) {
    chrome.storage.local.clear(function() {
      if (callback) callback();
    });
  },

  // Extract raw stocks without filtering
  extractStocks: function() {
    return window.SCANNER_ENGINE.extractStocks();
  },

  // Get scanner configuration
  getConfig: function() {
    return window.SCANNER_ENGINE.config;
  }
};

// Listen for messages from popup/sidepanel
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'scanPage') {
    try {
      var result = window.MONEYCONTROL_SCANNER.scan();
      sendResponse(result);
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }
    return true;
  }

  if (request.action === 'getPageInfo') {
    sendResponse({
      url: window.location.href,
      scanner: window.SCANNER_ENGINE.detectScanner()
    });
  }
});

// Auto-scan on page load (optional - disabled by default)
// Uncomment to enable:
// window.addEventListener('load', function() {
//   setTimeout(function() {
//     if (window.MONEYCONTROL_SCANNER.getStatus().canScan) {
//       console.log('Auto-scanning page...');
//       window.MONEYCONTROL_SCANNER.scan();
//     }
//   }, 1000);
// });
