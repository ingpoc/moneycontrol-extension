// ============================================
// BACKGROUND SERVICE WORKER
// ============================================

// Install event - open side panel on first install
chrome.runtime.onInstalled.addListener(function() {
  console.log('Moneycontrol Stock Scanner installed');
});

// Open side panel when extension icon is clicked
chrome.action.onClicked.addListener(function(tab) {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

// Set side panel options for Moneycontrol pages
chrome.tabs.onUpdated.addListener(function(tabId, changeInfo, tab) {
  if (changeInfo.status === 'complete' && tab.url) {
    if (tab.url.indexOf('moneycontrol.com/stock-scanner') > -1) {
      chrome.sidePanel.setOptions({
        tabId: tabId,
        enabled: true
      });
    }
  }
});
