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
  },

  // Get full state (everything side panel displays)
  getFullState: function(callback) {
    chrome.storage.local.get(['scanData'], function(data) {
      var scanData = data.scanData || {
        profitGrowth: null,
        salesGrowth: null,
        tripleDhamaka: null,
        increasingNPM: null
      };

      // Calculate totals
      var totalStocks = 0;
      var tier1Total = 0;
      var tier2Total = 0;
      var tier3Total = 0;
      var allEliteStocks = [];
      var stockMap = {};

      for (var scanner in scanData) {
        if (scanData[scanner]) {
          totalStocks += scanData[scanner].all.length;
          tier1Total += scanData[scanner].tier1.length;
          tier2Total += scanData[scanner].tier2.length;
          tier3Total += scanData[scanner].tier3.length;
          allEliteStocks = allEliteStocks.concat(scanData[scanner].tier3);

          // Build overlap map
          scanData[scanner].all.forEach(function(stock) {
            if (!stockMap[stock.name]) {
              stockMap[stock.name] = { name: stock.name, scanners: [], data: stock };
            }
            if (stockMap[stock.name].scanners.indexOf(scanner) === -1) {
              stockMap[stock.name].scanners.push(scanner);
            }
          });
        }
      }

      // Find overlaps
      var overlaps = [];
      for (var name in stockMap) {
        if (stockMap[name].scanners.length >= 2) {
          overlaps.push(stockMap[name]);
        }
      }
      overlaps.sort(function(a, b) { return b.scanners.length - a.scanners.length; });

      callback({
        stats: {
          total: totalStocks,
          tier1: tier1Total,
          tier2: tier2Total,
          elite: tier3Total
        },
        scanners: {
          profitGrowth: scanData.profitGrowth ? scanData.profitGrowth.all.length : null,
          salesGrowth: scanData.salesGrowth ? scanData.salesGrowth.all.length : null,
          tripleDhamaka: scanData.tripleDhamaka ? scanData.tripleDhamaka.all.length : null,
          increasingNPM: scanData.increasingNPM ? scanData.increasingNPM.all.length : null
        },
        eliteStocks: allEliteStocks,
        overlaps: overlaps,
        rawScanData: scanData
      });
    });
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
