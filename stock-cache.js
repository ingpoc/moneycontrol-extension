// ============================================
// STOCK CACHE - Smart local storage with variable TTL
// ============================================
// Caches stock details with timestamps for incremental scanning
// Phase 3: Variable TTL based on data type freshness

window.STOCK_CACHE = {
  version: '2.0',
  CACHE_PREFIX: 'stock_',

  // TTL values based on data type (in milliseconds)
  TTL: {
    DEFAULT: 365 * 24 * 60 * 60 * 1000,  // 1 year (essentially permanent)
    FINANCIAL_RATIOS: 7 * 24 * 60 * 60 * 1000,  // 7 days - quarterly updates
    TECHNICAL_RATING: 1 * 24 * 60 * 60 * 1000,   // 1 day - daily changes
    SHAREHOLDING: 90 * 24 * 60 * 60 * 1000,      // 90 days - quarterly disclosure
    MC_SCORE: 7 * 24 * 60 * 60 * 1000            // 7 days - changes with results
  },

  MAX_CACHE_SIZE: 1000, // Maximum number of stocks to cache
  BATCH_SIZE: 4, // Number of stocks to fetch per scan (progressive caching)

  // Progressive fetching queue
  fetchQueue: {
    pending: [], // Stocks waiting to be fetched
    inProgress: [], // Currently being fetched
    completed: [] // Already fetched
  },

  // Initialize cache
  init: function(callback) {
    chrome.storage.local.get(['stockCache', 'stockCacheMetadata'], function(data) {
      callback({
        cache: data.stockCache || {},
        metadata: data.stockCacheMetadata || {
          lastFetch: null,
          totalCached: 0,
          version: window.STOCK_CACHE.version
        }
      });
    });
  },

  // Get stock from cache
  get: function(symbol, callback) {
    var key = this.CACHE_PREFIX + symbol.toLowerCase();
    chrome.storage.local.get([key], function(data) {
      var cached = data[key];
      if (!cached) {
        callback(null);
        return;
      }

      // Check if cache is expired
      var now = Date.now();
      var ttl = cached.ttl || window.STOCK_CACHE.DEFAULT_TTL;
      if (now - cached.timestamp > ttl) {
        // Cache expired, delete it
        window.STOCK_CACHE.remove(symbol);
        callback(null);
        return;
      }

      callback(cached);
    });
  },

  // Set stock in cache (Phase 3: Auto-detects TTL based on data type)
  set: function(symbol, data, ttl, callback) {
    var key = this.CACHE_PREFIX + symbol.toLowerCase();

    // Auto-detect TTL if not provided
    var effectiveTTL = ttl;
    if (effectiveTTL === undefined || effectiveTTL === null) {
      effectiveTTL = this.detectTTL(data);
    }

    var cacheEntry = {
      symbol: symbol,
      data: data,
      timestamp: Date.now(),
      ttl: effectiveTTL,
      version: window.STOCK_CACHE.version
    };

    // Use computed property name to store with actual key
    var storageObj = {};
    storageObj[key] = cacheEntry;

    chrome.storage.local.set(storageObj, function() {
      // Update metadata
      window.STOCK_CACHE.init(function(meta) {
        meta.metadata.lastFetch = Date.now();
        meta.metadata.totalCached++;
        chrome.storage.local.set({ stockCacheMetadata: meta.metadata }, function() {
          if (callback) callback(cacheEntry);
        });
      });
    });
  },

  // Detect appropriate TTL based on data type
  detectTTL: function(data) {
    // If data has MC Pro fields, use appropriate TTL
    if (data.mcPro) {
      // Check for volatile data
      if (data.mcPro.technicalRating || data.mcPro.analyst) {
        return this.TTL.TECHNICAL_RATING; // 1 day for technical/analyst data
      }
      if (data.mcPro.mcScore || data.mcPro.piotroskiScore) {
        return this.TTL.MC_SCORE; // 7 days for MC Score
      }
    }

    // Check for financial ratios (ROE, ROCE, D/E)
    if (data.profitability && (data.profitability.roe || data.profitability.roce)) {
      return this.TTL.FINANCIAL_RATIOS; // 7 days for ratios
    }

    // Check for shareholding data
    if (data.shareholding || data.holding) {
      return this.TTL.SHAREHOLDING; // 90 days for shareholding
    }

    // Default TTL
    return this.TTL.DEFAULT;
  },

  // Check if stock exists in cache (and not expired)
  exists: function(symbol, callback) {
    this.get(symbol, function(cached) {
      callback(cached !== null);
    });
  },

  // Remove stock from cache
  remove: function(symbol, callback) {
    var key = this.CACHE_PREFIX + symbol.toLowerCase();
    chrome.storage.local.remove([key], function() {
      if (callback) callback();
    });
  },

  // Clear all cache
  clear: function(callback) {
    chrome.storage.local.get(null, function(items) {
      var keysToRemove = [];
      for (var key in items) {
        if (key.indexOf(window.STOCK_CACHE.CACHE_PREFIX) === 0) {
          keysToRemove.push(key);
        }
      }
      chrome.storage.local.remove(keysToRemove, function() {
        chrome.storage.local.remove(['stockCacheMetadata'], function() {
          if (callback) callback();
        });
      });
    });
  },

  // Get all cached stocks
  getAll: function(callback) {
    chrome.storage.local.get(null, function(items) {
      var cached = {};
      for (var key in items) {
        if (key.indexOf(window.STOCK_CACHE.CACHE_PREFIX) === 0) {
          var entry = items[key];
          // Check expiration
          var now = Date.now();
          var ttl = entry.ttl || window.STOCK_CACHE.DEFAULT_TTL;
          if (now - entry.timestamp <= ttl) {
            cached[entry.symbol] = entry;
          }
        }
      }
      callback(cached);
    });
  },

  // Batch set multiple stocks
  setBatch: function(stocks, ttl, callback) {
    var batch = {};
    var symbols = [];

    stocks.forEach(function(stock) {
      var key = window.STOCK_CACHE.CACHE_PREFIX + stock.symbol.toLowerCase();
      batch[key] = {
        symbol: stock.symbol,
        data: stock,
        timestamp: Date.now(),
        ttl: ttl || window.STOCK_CACHE.DEFAULT_TTL,
        version: window.STOCK_CACHE.version
      };
      symbols.push(stock.symbol);
    });

    chrome.storage.local.set(batch, function() {
      // Update metadata
      chrome.storage.local.get(['stockCacheMetadata'], function(data) {
        var metadata = data.stockCacheMetadata || {
          lastFetch: null,
          totalCached: 0,
          version: window.STOCK_CACHE.version
        };
        metadata.lastFetch = Date.now();
        metadata.totalCached += symbols.length;
        chrome.storage.local.set({ stockCacheMetadata: metadata }, function() {
          if (callback) callback(symbols);
        });
      });
    });
  },

  // Get cache statistics
  getStats: function(callback) {
    chrome.storage.local.get(['stockCacheMetadata'], function(data) {
      var metadata = data.stockCacheMetadata || {
        lastFetch: null,
        totalCached: 0,
        version: window.STOCK_CACHE.version
      };

      chrome.storage.local.get(null, function(items) {
        var totalEntries = 0;
        var expiredEntries = 0;
        var now = Date.now();

        for (var key in items) {
          if (key.indexOf(window.STOCK_CACHE.CACHE_PREFIX) === 0) {
            totalEntries++;
            var entry = items[key];
            var ttl = entry.ttl || window.STOCK_CACHE.DEFAULT_TTL;
            if (now - entry.timestamp > ttl) {
              expiredEntries++;
            }
          }
        }

        callback({
          totalCached: metadata.totalCached || 0,
          currentEntries: totalEntries,
          expiredEntries: expiredEntries,
          activeEntries: totalEntries - expiredEntries,
          lastFetch: metadata.lastFetch,
          version: metadata.version
        });
      });
    });
  },

  // ============================================
  // PROGRESSIVE FETCHING - Batch processing
  // ============================================

  // Get next batch of stocks to fetch (excluding already cached)
  getNextBatch: function(candidates, callback) {
    var self = this;
    var batch = [];
    var index = 0;

    console.log('[PROGRESSIVE_CACHE] Finding next batch of ' + self.BATCH_SIZE + ' stocks to fetch...');

    // Load queue state first
    self.loadQueueState(function() {
      function checkNext() {
        if (index >= candidates.length || batch.length >= self.BATCH_SIZE) {
          // Found enough or reached end
          console.log('[PROGRESSIVE_CACHE] Batch ready: ' + batch.length + ' stocks');
          callback(batch);
          return;
        }

        var stock = candidates[index++];
        var key = stock.name || stock.symbol;

        // Skip if already in completed queue
        if (self.fetchQueue.completed.indexOf(key) > -1) {
          console.log('[PROGRESSIVE_CACHE] Skipping ' + key + ' (already completed)');
          checkNext();
          return;
        }

        // Check if already cached
        self.exists(key, function(exists) {
          if (exists) {
            console.log('[PROGRESSIVE_CACHE] Skipping ' + key + ' (already cached)');
            checkNext();
          } else {
            // This stock needs fetching
            console.log('[PROGRESSIVE_CACHE] Adding ' + key + ' to fetch batch');
            batch.push(stock);
            self.fetchQueue.inProgress.push(key);
            checkNext();
          }
        });
      }

      checkNext();
    });
  },

  // Mark stocks as completed and move to completed queue
  markBatchCompleted: function(stocks, callback) {
    var self = this;

    console.log('[PROGRESSIVE_CACHE] markBatchCompleted called with ' + stocks.length + ' stocks');

    stocks.forEach(function(stock) {
      var key = stock.name || stock.symbol;
      console.log('[PROGRESSIVE_CACHE] Processing stock:', key);

      // Remove from inProgress
      var idx = self.fetchQueue.inProgress.indexOf(key);
      if (idx > -1) {
        self.fetchQueue.inProgress.splice(idx, 1);
        console.log('[PROGRESSIVE_CACHE] Removed ' + key + ' from inProgress');
      } else {
        console.log('[PROGRESSIVE_CACHE] ' + key + ' not in inProgress array');
      }

      // Add to completed if not already there
      if (self.fetchQueue.completed.indexOf(key) === -1) {
        self.fetchQueue.completed.push(key);
        console.log('[PROGRESSIVE_CACHE] ✓ Added ' + key + ' to completed (' +
                    self.fetchQueue.completed.length + ' total)');
      } else {
        console.log('[PROGRESSIVE_CACHE] ' + key + ' already in completed');
      }
    });

    console.log('[PROGRESSIVE_CACHE] Final completed queue:', self.fetchQueue.completed);
    console.log('[PROGRESSIVE_CACHE] Saving queue state...');

    self.saveQueueState(function() {
      console.log('[PROGRESSIVE_CACHE] Queue state saved');
      if (callback) callback();
    });
  },

  // Save queue state to persistent storage
  saveQueueState: function(callback) {
    var self = this;

    chrome.storage.local.set({
      stockCacheQueue: {
        pending: self.fetchQueue.pending,
        inProgress: self.fetchQueue.inProgress,
        completed: self.fetchQueue.completed
      }
    }, function() {
      if (callback) callback();
    });
  },

  // Load queue state from persistent storage
  loadQueueState: function(callback) {
    var self = this;

    chrome.storage.local.get(['stockCacheQueue'], function(data) {
      if (data.stockCacheQueue) {
        self.fetchQueue = data.stockCacheQueue;
        console.log('[PROGRESSIVE_CACHE] Loaded queue state: ' +
                    self.fetchQueue.completed.length + ' completed, ' +
                    self.fetchQueue.inProgress.length + ' in progress');
      }
      if (callback) callback();
    });
  },

  // Reset queue (start fresh)
  resetQueue: function(callback) {
    var self = this;

    self.fetchQueue = {
      pending: [],
      inProgress: [],
      completed: []
    };

    self.saveQueueState(function() {
      console.log('[PROGRESSIVE_CACHE] Queue reset');
      if (callback) callback();
    });
  },

  // Get queue statistics
  getQueueStats: function(callback) {
    var self = this;

    self.loadQueueState(function() {
      callback({
        pending: self.fetchQueue.pending.length,
        inProgress: self.fetchQueue.inProgress.length,
        completed: self.fetchQueue.completed.length,
        batchSize: self.BATCH_SIZE,
        completedList: self.fetchQueue.completed.slice(0, 10) // First 10 for debugging
      });
    });
  }
};

// Debug helper - run this from side panel console
// window.STOCK_CACHE.debugQueue()
if (typeof window !== 'undefined') {
  window.STOCK_CACHE_DEBUG = function() {
    chrome.storage.local.get(['stockCacheQueue'], function(data) {
      console.log('=== QUEUE DEBUG ===');
      if (data.stockCacheQueue) {
        console.log('Completed (' + data.stockCacheQueue.completed.length + '):',
          data.stockCacheQueue.completed);
        console.log('In Progress (' + data.stockCacheQueue.inProgress.length + '):',
          data.stockCacheQueue.inProgress);
        console.log('Pending (' + data.stockCacheQueue.pending.length + '):',
          data.stockCacheQueue.pending);
      } else {
        console.log('No queue found!');
      }
    });
  };
}
