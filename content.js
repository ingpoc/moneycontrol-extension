// ============================================
// CONTENT SCRIPT - Runs on Moneycontrol pages
// ============================================

console.log('Moneycontrol Stock Scanner Extension loaded');

// Listen for messages from popup
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'scanPage') {
    try {
      var stocks = window.SCANNER_ENGINE.extractStocks();
      var results = window.SCANNER_ENGINE.applyFilters(stocks);
      var scannerType = window.SCANNER_ENGINE.detectScanner();

      sendResponse({
        success: true,
        scannerType: scannerType,
        results: results,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }
    return true; // Keep channel open for async response
  }

  if (request.action === 'getPageInfo') {
    sendResponse({
      url: window.location.href,
      scanner: window.SCANNER_ENGINE.detectScanner()
    });
  }
});

// Auto-scan on page load (optional)
window.addEventListener('load', function() {
  setTimeout(function() {
    var scannerType = window.SCANNER_ENGINE.detectScanner();
    if (scannerType) {
      console.log('Auto-scanning ' + scannerType + ' page...');
      // Could trigger auto-scan here if desired
    }
  }, 1000);
});
