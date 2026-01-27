// ============================================
// SCANNER UI - Scanner Tab Rendering
// ============================================
// Handles scanner results display, elite lists, and stats

var SCANNER_UI = (function() {

  // ============================================
  // UI Update Functions
  // ============================================

  function updateUI() {
    var totalStocks = 0;
    var tier1Total = 0;
    var tier2Total = 0;
    var tier3Total = 0;
    var allEliteStocks = [];
    var scannedCount = 0;

    // Update scanner counts
    for (var scanner in window.scanData) {
      if (window.scanData[scanner]) {
        var countEl = document.getElementById('count-' + scanner);
        var itemEl = countEl.closest('.scanner-item');

        countEl.textContent = window.scanData[scanner].all.length;
        itemEl.classList.add('scanned');

        totalStocks += window.scanData[scanner].all.length;
        tier1Total += window.scanData[scanner].tier1.length;
        tier2Total += window.scanData[scanner].tier2.length;
        tier3Total += window.scanData[scanner].tier3.length;

        allEliteStocks = allEliteStocks.concat(window.scanData[scanner].tier3);
        scannedCount++;
      }
    }

    // Update stats
    document.getElementById('statTotal').textContent = totalStocks;
    document.getElementById('statTier1').textContent = tier1Total;
    document.getElementById('statTier2').textContent = tier2Total;
    document.getElementById('statElite').textContent = tier3Total;

    // Update elite count
    document.getElementById('eliteCount').textContent = allEliteStocks.length;

    // Update elite list
    updateEliteList(allEliteStocks);

    // Update overlaps
    updateOverlapList();

    // Enable/disable action buttons
    document.getElementById('exportBtn').disabled = totalStocks === 0;
    document.getElementById('clearBtn').disabled = totalStocks === 0;

    // Update JSON scrape button state
    if (typeof updateScrapeButtonState === 'function') {
      updateScrapeButtonState();
    }
  }

  function updateEliteList(eliteStocks) {
    const eliteList = document.getElementById('eliteList');

    if (eliteStocks.length === 0) {
      eliteList.innerHTML = '<div class="empty">No elite stocks yet</div>';
      return;
    }

    eliteList.innerHTML = '';
    eliteStocks.forEach(function(stock) {
      const item = document.createElement('div');
      item.className = 'stock-item mc-pro-enhanced';

      const compositeScore = stock.compositeScore || 0;
      const scoreClass = compositeScore >= 80 ? 'excellent' : compositeScore >= 65 ? 'good' : 'fair';

      // MC Pro metrics
      const mcPro = stock.mcPro || {};
      const mcScore = mcPro.mcScore || 0;

      // Risk flags display
      let riskFlagsHtml = '';
      if (stock.riskFlags && stock.riskFlags.length > 0) {
        riskFlagsHtml = '<div class="risk-flags">';
        stock.riskFlags.forEach(function(flag) {
          const severityClass = flag.severity === 'HIGH' ? 'risk-high' : 'risk-medium';
          riskFlagsHtml += '<span class="risk-flag ' + severityClass + '">' + flag.type + '</span>';
        });
        riskFlagsHtml += '</div>';
      }

      // Multi-scanner indicator
      const scannerBadge = stock.scannerCount >= 2 ?
        '<span class="scanner-badge">×' + stock.scannerCount + '</span>' : '';

      // SWOT summary
      let swotHtml = '';
      if (mcPro.swot && (mcPro.swot.s || mcPro.swot.w || mcPro.swot.o || mcPro.swot.t)) {
        swotHtml = `
          <div class="swot-row">
            <span class="swot-badge strength">S:${mcPro.swot.s}</span>
            <span class="swot-badge weakness">W:${mcPro.swot.w}</span>
            <span class="swot-badge opportunity">O:${mcPro.swot.o}</span>
            <span class="swot-badge threat">T:${mcPro.swot.t}</span>
          </div>
        `;
      }

      // Technical rating badge
      let techBadgeHtml = '';
      if (mcPro.technicalRating) {
        const techClass = getTechRatingClass(mcPro.technicalRating);
        const techLabel = mcPro.technicalRating.replace('_', ' ');
        techBadgeHtml = `<span class="tech-rating-badge ${techClass}">${techLabel}</span>`;
      }

      // Analyst bar
      let analystHtml = '';
      if (mcPro.analyst && mcPro.analyst.buyPct > 0) {
        const buyW = mcPro.analyst.buyPct;
        const holdW = mcPro.analyst.holdPct;
        const sellW = mcPro.analyst.sellPct;
        analystHtml = `
          <div class="analyst-bar-container">
            <div class="analyst-bar">
              <div class="analyst-bar-segment buy" style="width: ${buyW}%"></div>
              <div class="analyst-bar-segment hold" style="width: ${holdW}%"></div>
              <div class="analyst-bar-segment sell" style="width: ${sellW}%"></div>
            </div>
            <div class="analyst-summary">
              <span>${buyW.toFixed(0)}% Buy</span>
              ${mcPro.analyst.targetMean ? '<span>Target: ₹' + mcPro.analyst.targetMean.toLocaleString() + '</span>' : ''}
            </div>
          </div>
        `;
      }

      // Dual score display (MC + Composite)
      const dualScore = mcScore > 0 ?
        `<div class="dual-score"><span class="mc-label">MC:</span><span class="mc-value">${mcScore}</span><span class="separator">|</span><span class="comp-label">Comp:</span><span class="comp-value">${compositeScore}</span></div>` :
        `<div class="composite-score ${scoreClass}">${compositeScore}</div>`;

      item.innerHTML = `
        <div class="mc-pro-header">
          <div class="stock-name">${stock.name}</div>
          <div class="mc-pro-meta">
            ${dualScore}
            ${scannerBadge}
          </div>
        </div>
        <div class="stock-metrics">
          <div class="stock-metric">
            <span class="stock-metric-label">P</span>
            <span class="stock-metric-value">${stock.profitGrowth.toFixed(1)}%</span>
          </div>
          <div class="stock-metric">
            <span class="stock-metric-label">S</span>
            <span class="stock-metric-value">${stock.salesGrowth.toFixed(1)}%</span>
          </div>
          <div class="stock-metric">
            <span class="stock-metric-label">N</span>
            <span class="stock-metric-value">${stock.npm.toFixed(1)}%</span>
          </div>
          <div class="stock-metric">
            <span class="stock-metric-label">R</span>
            <span class="stock-metric-value">${stock.roe.toFixed(1)}%</span>
          </div>
        </div>
        <div class="mc-pro-row">
          ${swotHtml}
          ${techBadgeHtml}
        </div>
        ${analystHtml}
        ${riskFlagsHtml}
      `;
      eliteList.appendChild(item);
    });
  }

  function updateOverlapList() {
    const overlapList = document.getElementById('overlapList');
    const stockMap = {};

    // Collect all stocks
    for (let scanner in window.scanData) {
      if (window.scanData[scanner]) {
        window.scanData[scanner].all.forEach(function(stock) {
          if (!stockMap[stock.name]) {
            stockMap[stock.name] = {
              name: stock.name,
              scanners: []
            };
          }
          if (stockMap[stock.name].scanners.indexOf(scanner) === -1) {
            stockMap[stock.name].scanners.push(scanner);
          }
        });
      }
    }

    // Find overlaps (in 2+ scanners)
    let overlaps = [];
    for (let name in stockMap) {
      if (stockMap[name].scanners.length >= 2) {
        overlaps.push(stockMap[name]);
      }
    }

    if (overlaps.length === 0) {
      overlapList.innerHTML = '<div class="empty">No overlaps found</div>';
      return;
    }

    overlaps.sort((a, b) => b.scanners.length - a.scanners.length);

    const scannerNames = {
      profitGrowth: 'Profit',
      salesGrowth: 'Sales',
      tripleDhamaka: 'Triple',
      increasingNPM: 'NPM'
    };

    overlapList.innerHTML = '';
    overlaps.slice(0, 10).forEach(function(item) {
      const div = document.createElement('div');
      div.className = 'overlap-item';
      div.innerHTML = `
        <div class="overlap-name">${item.name}</div>
        <div class="overlap-scanners">${item.scanners.map(s => scannerNames[s]).join(' + ')}</div>
      `;
      overlapList.appendChild(div);
    });
  }

  function getTechRatingClass(rating) {
    switch (rating) {
      case 'VERY_BULLISH': return 'very-bullish';
      case 'BULLISH': return 'bullish';
      case 'NEUTRAL': return 'neutral';
      case 'BEARISH': return 'bearish';
      case 'VERY_BEARISH': return 'very-bearish';
      default: return 'neutral';
    }
  }

  // ============================================
  // Composite Scoring & Filtering
  // ============================================

  function applyCompositeScoringToAll(allScannedData) {
    console.log('[SCANNER_UI] Applying composite scoring and re-filtering with full data...');

    for (var scanner in allScannedData) {
      var data = allScannedData[scanner];
      if (!data || !window.SCANNER_ENGINE) continue;

      // Re-filter with full data (now has ROE from detail fetching)
      var filtered = window.SCANNER_ENGINE.applyFilters(data.all, false);

      // Update the scanner data with new filters
      data.tier1 = filtered.tier1;
      data.tier2 = filtered.tier2;
      data.tier3 = filtered.tier3;
    }

    console.log('[SCANNER_UI] Composite scoring and re-filtering complete');
  }

  function applyMultiScannerFusion(allScannedData) {
    const stockMap = {};

    for (const scanner in allScannedData) {
      const data = allScannedData[scanner];
      if (!data) continue;

      data.all.forEach(function(stock) {
        const key = stock.name.toLowerCase().replace(/\s+/g, '');
        if (!stockMap[key]) {
          stockMap[key] = {
            name: stock.name,
            scanners: [],
            scannerCount: 0
          };
        }
        stockMap[key].scannerCount++;
        stockMap[key].scanners.push(scanner);
      });
    }

    // Update all scanner data with fusion information
    for (const scanner in window.scanData) {
      if (window.scanData[scanner] && window.scanData[scanner].all) {
        window.scanData[scanner].all.forEach(function(stock) {
          const key = stock.name.toLowerCase().replace(/\s+/g, '');
          if (stockMap[key]) {
            stock.scannerCount = stockMap[key].scannerCount;
            stock.scanners = stockMap[key].scanners;
          }
        });
      }
    }

    saveData();
    updateUI();
  }

  // ============================================
  // Data Management
  // ============================================

  function saveData() {
    chrome.storage.local.set({
      scanData: window.scanData,
      lastScanTime: new Date().toISOString()
    });
  }

  function clearAllData() {
    window.scanData = {
      profitGrowth: null,
      salesGrowth: null,
      tripleDhamaka: null,
      increasingNPM: null
    };

    chrome.storage.local.clear();
    updateUI();

    // Reset scanner UI
    document.querySelectorAll('.scanner-item').forEach(function(item) {
      item.classList.remove('scanned');
      item.querySelector('.scanner-count').textContent = '—';
    });
  }

  // ============================================
  // Public API
  // ============================================

  return {
    updateUI: updateUI,
    updateEliteList: updateEliteList,
    updateOverlapList: updateOverlapList,
    applyCompositeScoringToAll: applyCompositeScoringToAll,
    applyMultiScannerFusion: applyMultiScannerFusion,
    saveData: saveData,
    clearAllData: clearAllData
  };

})();
