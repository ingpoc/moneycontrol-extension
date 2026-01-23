// ============================================
// DETAIL FETCHER - Fetch detailed metrics from stock pages
// ============================================
// Opens stock pages and extracts ROE, D/E, ROCE, PEG, etc.

window.DETAIL_FETCHER = {
  version: '1.0',

  // Queue for fetching details (rate limiting)
  fetchQueue: [],
  isProcessing: false,
  MAX_CONCURRENT: 3, // Max simultaneous tabs
  FETCH_DELAY: 2000, // Delay between fetches (ms)

  // Fetch details for a single stock
  fetchStockDetails: function(stock, callback) {
    var self = this;

    // Check cache first
    window.STOCK_CACHE.exists(stock.name, function(exists) {
      if (exists) {
        window.STOCK_CACHE.get(stock.name, function(cached) {
          console.log('[DETAIL_FETCHER] Using cached data for:', stock.name);
          callback(null, cached.data);
        });
        return;
      }

      // Need to fetch from page
      self.fetchQueue.push({
        stock: stock,
        callback: callback
      });

      self.processQueue();
    });
  },

  // Process the fetch queue
  processQueue: function() {
    var self = this;

    if (this.isProcessing || this.fetchQueue.length === 0) {
      return;
    }

    this.isProcessing = true;

    var batch = this.fetchQueue.splice(0, this.MAX_CONCURRENT);
    var completed = 0;

    batch.forEach(function(item, index) {
      setTimeout(function() {
        self.fetchFromPage(item.stock, function(error, details) {
          // Store in cache
          if (!error && details) {
            window.STOCK_CACHE.set(item.stock.name, details, null, function() {
              console.log('[DETAIL_FETCHER] Cached details for:', item.stock.name);
            });
          }

          // Call callback
          if (item.callback) {
            item.callback(error, details || item.stock);
          }

          completed++;
          if (completed === batch.length) {
            self.isProcessing = false;
            // Process next batch
            if (self.fetchQueue.length > 0) {
              setTimeout(function() {
                self.processQueue();
              }, self.FETCH_DELAY);
            }
          }
        });
      }, index * self.FETCH_DELAY);
    });
  },

  // Fetch details by opening the stock page
  fetchFromPage: function(stock, callback) {
    var self = this;

    // Create a new tab for the stock page
    chrome.tabs.create({ url: stock.url, active: false }, function(tab) {
      // Wait for page to load, then extract data
      var checkInterval = setInterval(function() {
        chrome.tabs.get(tab.id, function(tabInfo) {
          if (!tabInfo) {
            clearInterval(checkInterval);
            callback(new Error('Tab closed'), null);
            return;
          }

          // Check if page is loaded
          if (tabInfo.status === 'complete') {
            clearInterval(checkInterval);

            // Inject content script to extract details
            chrome.tabs.sendMessage(tab.id, { action: 'extractStockDetails' }, function(response) {
              // Close the tab
              chrome.tabs.remove(tab.id);

              if (chrome.runtime.lastError || !response) {
                // Content script not loaded, try injecting
                console.log('[DETAIL_FETCHER] Content script not responding, injecting...');
                callback(null, stock); // Return original stock with basic data
                return;
              }

              if (response.success) {
                // Merge detailed data with original stock
                var enhanced = self.mergeStockData(stock, response.details);
                callback(null, enhanced);
              } else {
                callback(response.error, stock);
              }
            });
          }
        });
      }, 500);

      // Timeout after 15 seconds
      setTimeout(function() {
        clearInterval(checkInterval);
        chrome.tabs.remove(tab.id);
        callback(new Error('Timeout'), stock);
      }, 15000);
    });
  },

  // Merge basic stock data with detailed data
  mergeStockData: function(basic, detailed) {
    return {
      ...basic,
      // Detailed metrics
      roe: detailed.roe || basic.roe || 0,
      deRatio: detailed.deRatio || basic.deRatio || 0,
      roce: detailed.roce || basic.roce || 0,
      pb: detailed.pb || basic.pb || 0,
      peg: detailed.peg || basic.peg || 0,
      industryPE: detailed.industryPE || 0,
      marketCap: detailed.marketCap || 0,
      bookValue: detailed.bookValue || basic.bv || 0,
      dividendYield: detailed.dividendYield || 0,
      promoterHolding: detailed.promoterHolding || 0,
      fiiHolding: detailed.fiiHolding || 0,
      diiHolding: detailed.diiHolding || 0,
      // Trend data
      trend: detailed.trend || 'Unknown',
      // Consistency
      consistencyScore: detailed.consistencyScore || 0,
      // Metadata
      detailsFetched: true,
      detailsTimestamp: Date.now()
    };
  },

  // Batch fetch for multiple stocks
  fetchBatch: function(stocks, progressCallback, completionCallback) {
    var self = this;
    var results = [];
    var completed = 0;

    stocks.forEach(function(stock, index) {
      self.fetchStockDetails(stock, function(error, details) {
        completed++;

        if (details) {
          results.push(details);
        }

        // Report progress
        if (progressCallback) {
          progressCallback({
            completed: completed,
            total: stocks.length,
            progress: Math.round(completed / stocks.length * 100),
            current: stock.name
          });
        }

        // All done
        if (completed === stocks.length) {
          if (completionCallback) {
            completionCallback(null, results);
          }
        }
      });
    });
  },

  // Cancel all pending fetches
  cancelAll: function() {
    this.fetchQueue = [];
    this.isProcessing = false;
  }
};
