// ============================================
// BACKGROUND SERVICE WORKER
// ============================================

// Install event
chrome.runtime.onInstalled.addListener(function() {
  console.log('Moneycontrol Stock Scanner Extension installed');
});

// Listen for tab updates
chrome.tabs.onUpdated.addListener(function(tabId, changeInfo, tab) {
  if (changeInfo.status === 'complete' && tab.url &&
      tab.url.indexOf('moneycontrol.com/stock-scanner') > -1) {
    // Could trigger auto-scan here if desired
    console.log('Scanner page loaded: ' + tab.url);
  }
});
