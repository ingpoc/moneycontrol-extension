// ============================================
// TREND ALERT - Change Detection v2.0
// ============================================
// Track changes over time, alert on degradation
// Integrates with STOCK_CACHE version tracking

window.TREND_ALERT = {
  version: '2.0',

  // Alert types and severity
  alertTypes: {
    ROE_DECLINE: { severity: 'MEDIUM', threshold: 0.9 },
    FII_EXIT: { severity: 'HIGH', threshold: null },
    ANALYST_DOWNGRADE: { severity: 'MEDIUM', threshold: 20 },
    MC_SCORE_DROP: { severity: 'HIGH', threshold: 10 },
    TECHNICAL_REVERSAL: { severity: 'MEDIUM', threshold: null },
    DEBT_SPIKE: { severity: 'HIGH', threshold: 0.5 }
  },

  // ============================================
  // DETECT CHANGES
  // ============================================

  detectChanges: function(current, previous) {
    if (!current || !previous) {
      return [];
    }

    var changes = [];

    // 1. ROE Decline (>10% drop)
    var currentRoe = this.getValue(current, 'roe') || this.getValue(current, 'profitability.roe') || 0;
    var previousRoe = this.getValue(previous, 'roe') || this.getValue(previous, 'profitability.roe') || 0;

    if (previousRoe > 0 && currentRoe < previousRoe * this.alertTypes.ROE_DECLINE.threshold) {
      changes.push({
        type: 'ROE_DECLINE',
        severity: this.alertTypes.ROE_DECLINE.severity,
        message: 'ROE declined from ' + previousRoe.toFixed(1) + '% to ' + currentRoe.toFixed(1) + '%',
        previousValue: previousRoe,
        currentValue: currentRoe,
        changePercent: ((currentRoe - previousRoe) / previousRoe * 100).toFixed(1)
      });
    }

    // 2. FII Trend Reversal
    var currentFii = this.getValue(current, 'mcPro.shareholding.fiiTrend');
    var previousFii = this.getValue(previous, 'mcPro.shareholding.fiiTrend');

    if (previousFii === 'up' && currentFii === 'down') {
      changes.push({
        type: 'FII_EXIT',
        severity: this.alertTypes.FII_EXIT.severity,
        message: 'FII trend reversed from up to down',
        previousValue: previousFii,
        currentValue: currentFii
      });
    }

    // 3. Analyst Downgrade (>20% drop in buy%)
    var currentBuyPct = this.getValue(current, 'mcPro.analyst.buyPct') || 0;
    var previousBuyPct = this.getValue(previous, 'mcPro.analyst.buyPct') || 0;

    if (previousBuyPct > 0 && currentBuyPct < previousBuyPct - this.alertTypes.ANALYST_DOWNGRADE.threshold) {
      changes.push({
        type: 'ANALYST_DOWNGRADE',
        severity: this.alertTypes.ANALYST_DOWNGRADE.severity,
        message: 'Analyst buy% dropped from ' + previousBuyPct + '% to ' + currentBuyPct + '%',
        previousValue: previousBuyPct,
        currentValue: currentBuyPct,
        change: previousBuyPct - currentBuyPct
      });
    }

    // 4. MC Score Drop (>10 points)
    var currentMcScore = this.getValue(current, 'mcPro.mcScore') || 0;
    var previousMcScore = this.getValue(previous, 'mcPro.mcScore') || 0;

    if (previousMcScore > 0 && currentMcScore < previousMcScore - this.alertTypes.MC_SCORE_DROP.threshold) {
      changes.push({
        type: 'MC_SCORE_DROP',
        severity: this.alertTypes.MC_SCORE_DROP.severity,
        message: 'MC Score dropped from ' + previousMcScore + ' to ' + currentMcScore,
        previousValue: previousMcScore,
        currentValue: currentMcScore,
        change: previousMcScore - currentMcScore
      });
    }

    // 5. Technical Reversal (from bullish to bearish)
    var currentTech = this.getValue(current, 'mcPro.technicalRating') || '';
    var previousTech = this.getValue(previous, 'mcPro.technicalRating') || '';

    if ((previousTech === 'BULLISH' || previousTech === 'VERY_BULLISH') &&
        (currentTech === 'BEARISH' || currentTech === 'VERY_BEARISH')) {
      changes.push({
        type: 'TECHNICAL_REVERSAL',
        severity: this.alertTypes.TECHNICAL_REVERSAL.severity,
        message: 'Technical rating reversed from ' + previousTech + ' to ' + currentTech,
        previousValue: previousTech,
        currentValue: currentTech
      });
    }

    // 6. Debt Spike (D/E increased by >0.5)
    var currentDe = this.getValue(current, 'deRatio') || this.getValue(current, 'financial.deRatio') || 0;
    var previousDe = this.getValue(previous, 'deRatio') || this.getValue(previous, 'financial.deRatio') || 0;

    if (currentDe > previousDe + this.alertTypes.DEBT_SPIKE.threshold) {
      changes.push({
        type: 'DEBT_SPIKE',
        severity: this.alertTypes.DEBT_SPIKE.severity,
        message: 'D/E ratio spiked from ' + previousDe.toFixed(2) + ' to ' + currentDe.toFixed(2),
        previousValue: previousDe,
        currentValue: currentDe,
        change: currentDe - previousDe
      });
    }

    return changes;
  },

  // ============================================
  // BATCH DETECTION (for portfolio)
  // ============================================

  detectPortfolioChanges: function(portfolio) {
    var self = this;
    var alerts = [];

    portfolio.forEach(function(holding) {
      var stockName = holding.instrument;

      // Get current data from scanner or cache
      var currentData = self.getStockData(stockName);
      if (!currentData) return;

      // Get previous data from cache history
      self.getPreviousData(stockName, function(previousData) {
        if (!previousData) return;

        var changes = self.detectChanges(currentData, previousData);
        if (changes.length > 0) {
          changes.forEach(function(change) {
            change.stockName = stockName;
            change.timestamp = new Date().toISOString();
            alerts.push(change);
          });
        }
      });
    });

    return alerts;
  },

  // ============================================
  // VERSION TRACKING (with STOCK_CACHE)
  // ============================================

  saveVersion: function(stockName, data) {
    // Store with version number for trend tracking
    var key = 'stock_' + stockName.toLowerCase();
    var versionKey = key + '_version';

    chrome.storage.local.get([key, versionKey], function(result) {
      var currentVersion = result[versionKey] || 0;
      var previousData = result[key];

      // Archive previous version
      if (previousData && currentVersion > 0) {
        var archiveKey = key + '_v' + currentVersion;
        chrome.storage.local.set({ [archiveKey]: previousData });
      }

      // Save new version
      var newVersion = currentVersion + 1;
      data._version = newVersion;
      data._timestamp = Date.now();

      chrome.storage.local.set({
        [key]: data,
        [versionKey]: newVersion
      });
    });
  },

  getPreviousData: function(stockName, callback) {
    var key = 'stock_' + stockName.toLowerCase();
    var versionKey = key + '_version';

    chrome.storage.local.get([versionKey], function(result) {
      var currentVersion = result[versionKey] || 0;

      if (currentVersion <= 1) {
        callback(null);
        return;
      }

      // Get previous version
      var previousVersion = currentVersion - 1;
      var archiveKey = key + '_v' + previousVersion;

      chrome.storage.local.get([archiveKey], function(result) {
        callback(result[archiveKey] || null);
      });
    });
  },

  // ============================================
  // GET STOCK DATA (from scanner or cache)
  // ============================================

  getStockData: function(stockName) {
    var searchName = stockName.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');

    // Check scanner results first
    if (window.scanData) {
      for (var scanner in window.scanData) {
        if (window.scanData[scanner] && window.scanData[scanner].all) {
          var match = window.scanData[scanner].all.find(function(s) {
            var stockKey = s.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
            return stockKey === searchName || stockKey.indexOf(searchName) > -1;
          });
          if (match) return match;
        }
      }
    }

    // Check cache
    if (window.STOCK_CACHE) {
      // This is async, need to handle differently
      return null;
    }

    return null;
  },

  // ============================================
  // HELPER: Get nested value
  // ============================================

  getValue: function(obj, path) {
    var parts = path.split('.');
    var value = obj;

    for (var i = 0; i < parts.length; i++) {
      if (value && value.hasOwnProperty(parts[i])) {
        value = value[parts[i]];
      } else {
        return null;
      }
    }

    return value;
  },

  // ============================================
  // ALERT RENDERING
  // ============================================

  renderAlerts: function(alerts) {
    return alerts.map(function(alert) {
      var severityClass = 'alert-' + alert.severity.toLowerCase();
      var icon = alert.severity === 'HIGH' ? '⚠' : 'ℹ';

      return {
        stockName: alert.stockName,
        type: alert.type.replace(/_/g, ' '),
        severity: alert.severity,
        message: alert.message,
        icon: icon,
        className: severityClass,
        timestamp: alert.timestamp
      };
    });
  },

  // ============================================
  // CLEANUP OLD VERSIONS
  // ============================================

  cleanupOldVersions: function(stockName, keepLast) {
    keepLast = keepLast || 5;
    var key = 'stock_' + stockName.toLowerCase();

    chrome.storage.local.get([key + '_version'], function(result) {
      var currentVersion = result[key + '_version'] || 0;

      // Delete versions older than keepLast
      for (var v = 1; v <= currentVersion - keepLast; v++) {
        var archiveKey = key + '_v' + v;
        chrome.storage.local.remove([archiveKey]);
      }
    });
  }
};

console.log('[TREND_ALERT v2.0] Loaded');
