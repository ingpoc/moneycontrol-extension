// ============================================
// PORTFOLIO UI - Portfolio Tab
// ============================================
// Handles portfolio upload, analysis, and recommendations

var PORTFOLIO_UI = (function() {

  // Portfolio state
  var portfolioData = [];
  var recommendations = [];

  // ============================================
  // Data Management
  // ============================================

  function loadPortfolio() {
    chrome.storage.local.get(['portfolioData', 'portfolioLastUpdated', 'recommendations'], function(result) {
      if (result.portfolioData) {
        portfolioData = result.portfolioData;
        recommendations = result.recommendations || [];
        renderHoldings();
        updatePortfolioStats();

        const hasData = portfolioData.length > 0;
        document.getElementById('analyzeBtn').disabled = !hasData;
        document.getElementById('clearPortfolioBtn').disabled = !hasData;

        if (recommendations.length > 0) {
          renderRecommendations(recommendations);
        }
      }
    });
  }

  function savePortfolio() {
    chrome.storage.local.set({
      portfolioData: portfolioData,
      portfolioLastUpdated: new Date().toISOString(),
      recommendations: recommendations
    });
  }

  function getPortfolioData() {
    return portfolioData;
  }

  function getRecommendations() {
    return recommendations;
  }

  // ============================================
  // CSV Parsing
  // ============================================

  function parseHoldingsCSV(csv) {
    const lines = csv.split('\n');
    const holdings = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Handle CSV with potential quoted fields
      const values = parseCSVLine(line);

      if (values.length < 5) continue;

      const holding = {
        instrument: values[0]?.trim().replace(/"/g, '') || '',
        quantity: parseFloat(values[1]) || 0,
        avgCost: parseFloat(values[2]) || 0,
        ltp: parseFloat(values[3]) || 0,
        invested: parseFloat(values[4]) || 0,
        curValue: parseFloat(values[5]) || 0,
        pnl: parseFloat(values[6]) || 0,
        netChange: parseFloat(values[7]) || 0,
        dayChange: parseFloat(values[8]) || 0
      };

      if (holding.quantity > 0 && holding.instrument) {
        holdings.push(holding);
      }
    }

    portfolioData = holdings;
    savePortfolio();
    renderHoldings();
    updatePortfolioStats();

    const statusEl = document.getElementById('uploadStatus');
    statusEl.textContent = holdings.length + ' holdings loaded';
    statusEl.style.color = 'var(--success)';

    document.getElementById('analyzeBtn').disabled = holdings.length === 0;
    document.getElementById('clearPortfolioBtn').disabled = holdings.length === 0;

    setTimeout(function() {
      statusEl.textContent = '';
    }, 3000);
  }

  function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current.trim());
    return result;
  }

  // ============================================
  // UI Rendering
  // ============================================

  function renderHoldings() {
    const container = document.getElementById('holdingsList');

    if (portfolioData.length === 0) {
      container.innerHTML = '<div class="empty">No holdings loaded</div>';
      return;
    }

    container.innerHTML = '';
    portfolioData.forEach(function(holding) {
      const item = document.createElement('div');
      item.className = 'holding-item';

      const pnlClass = holding.pnl >= 0 ? 'positive' : 'negative';
      const pnlSign = holding.pnl >= 0 ? '+' : '';

      item.innerHTML = `
        <div class="holding-info">
          <div class="holding-name">${holding.instrument}</div>
          <div class="holding-metrics">
            <div class="holding-metric">
              <span>Qty:</span>
              <span>${holding.quantity}</span>
            </div>
            <div class="holding-metric">
              <span>Avg:</span>
              <span>₹${holding.avgCost.toFixed(2)}</span>
            </div>
            <div class="holding-metric">
              <span>LTP:</span>
              <span>₹${holding.ltp.toFixed(2)}</span>
            </div>
          </div>
        </div>
        <div class="holding-pnl ${pnlClass}">${pnlSign}₹${holding.pnl.toLocaleString('en-IN')}</div>
      `;
      container.appendChild(item);
    });
  }

  function updatePortfolioStats() {
    const totalHoldings = portfolioData.length;
    const totalValue = portfolioData.reduce(function(sum, h) { return sum + h.curValue; }, 0);
    const totalPnL = portfolioData.reduce(function(sum, h) { return sum + h.pnl; }, 0);

    document.getElementById('holdingsCount').textContent = totalHoldings;
    document.getElementById('portfolioValue').textContent = '₹' + totalValue.toLocaleString('en-IN', {maximumFractionDigits: 0});

    const pnlEl = document.getElementById('portfolioP&L');
    pnlEl.textContent = (totalPnL >= 0 ? '+' : '') + '₹' + totalPnL.toLocaleString('en-IN', {maximumFractionDigits: 0});
    pnlEl.style.color = totalPnL >= 0 ? 'var(--success)' : 'var(--danger)';
  }

  function renderRecommendations(recs) {
    const container = document.getElementById('recommendationsList');

    if (recs.length === 0) {
      container.innerHTML = '<div class="empty">No recommendations yet. Analyze portfolio first.</div>';
      return;
    }

    container.innerHTML = '';
    recs.forEach(function(rec) {
      const item = document.createElement('div');

      let actionClass = '';
      if (rec.action === 'HOLD') actionClass = 'action-HOLD';
      else if (rec.action === 'REVIEW') actionClass = 'action-REVIEW';
      else if (rec.action === 'SELL') actionClass = 'action-SELL';
      else actionClass = 'action-SELL';

      item.className = 'recommendation-item ' + actionClass;

      // Composite score badge
      const composite = rec.compositeScore || 0;
      const scoreClass = composite >= 75 ? 'score-excellent' : composite >= 60 ? 'score-good' : 'score-fair';
      const compositeBadge = composite > 0 ?
        `<span class="composite-badge ${scoreClass}">${composite}/100</span>` : '';

      // Risk flags display
      let riskFlagsHtml = '';
      if (rec.riskFlags && rec.riskFlags.length > 0) {
        riskFlagsHtml = '<div class="risk-flags">';
        rec.riskFlags.forEach(function(flag) {
          const severityClass = flag.severity === 'HIGH' ? 'risk-high' : 'risk-medium';
          riskFlagsHtml += '<span class="risk-flag ' + severityClass + '">' + flag.type + '</span>';
        });
        riskFlagsHtml += '</div>';
      }

      let metricsHtml = '';
      let tierBadge = '';

      if (rec.metrics) {
        metricsHtml = `
          <div class="recommendation-metrics">
            <div class="recommendation-metric">
              <span>P:</span>
              <span>${rec.metrics.profit.toFixed(1)}%</span>
            </div>
            <div class="recommendation-metric">
              <span>S:</span>
              <span>${rec.metrics.sales.toFixed(1)}%</span>
            </div>
            <div class="recommendation-metric">
              <span>N:</span>
              <span>${rec.metrics.npm.toFixed(1)}%</span>
            </div>
            <div class="recommendation-metric">
              <span>R:</span>
              <span>${rec.metrics.roe.toFixed(1)}%</span>
            </div>
          </div>
        `;

        if (rec.tier === 'elite') {
          tierBadge = '<span class="tier-badge elite">Elite</span>';
        } else if (rec.tier === 'tier2') {
          tierBadge = '<span class="tier-badge">Quality</span>';
        } else if (rec.tier === 'tier1') {
          tierBadge = '<span class="tier-badge">Tier 1</span>';
        }
      }

      const pnlClass = rec.pnl >= 0 ? 'positive' : 'negative';
      const pnlSign = rec.pnl >= 0 ? '+' : '';

      item.innerHTML = `
        <div class="recommendation-header">
          <span class="recommendation-name">${rec.instrument}</span>
          <span class="action-badge ${rec.action}">${rec.action}</span>
        </div>
        <div class="recommendation-reason">${rec.reason}</div>
        ${metricsHtml}
        ${riskFlagsHtml}
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
          <span>${tierBadge} ${compositeBadge}</span>
          <span style="font-size: 11px; color: var(--text-secondary);">Qty: ${rec.quantity} | P&L: <span class="${pnlClass}">${pnlSign}₹${rec.pnl.toLocaleString('en-IN')}</span></span>
        </div>
      `;

      container.appendChild(item);
    });
  }

  // ============================================
  // Portfolio Analysis
  // ============================================

  function analyzePortfolio() {
    const results = {
      totalHoldings: portfolioData.length,
      analyzed: 0,
      elite: 0,
      tier2: 0,
      recommendations: []
    };

    recommendations = [];

    // Use Promise-based approach for proper async handling
    var cacheChecks = [];

    portfolioData.forEach(function(holding) {
      const stockData = findStockInScannerResults(holding.instrument);

      if (stockData) {
        // Found in scanner results
        results.analyzed++;
        const recommendation = generateRecommendation(holding, stockData);
        results.recommendations.push(recommendation);
        recommendations.push(recommendation);

        if (stockData.tier === 'elite') results.elite++;
        if (stockData.tier === 'tier2') results.tier2++;
      } else {
        // Stock not in scanner results - check cache asynchronously
        cacheChecks.push(new Promise(function(resolve) {
          window.STOCK_CACHE.exists(holding.instrument, function(exists) {
            if (exists) {
              window.STOCK_CACHE.get(holding.instrument, function(cached) {
                // Found in cache - analyze with cached data
                results.analyzed++;
                const recommendation = generateRecommendationFromCache(holding, cached.data);
                results.recommendations.push(recommendation);
                recommendations.push(recommendation);

                if (recommendation.tier === 'elite') results.elite++;
                if (recommendation.tier === 'tier2') results.tier2++;

                resolve();
              });
            } else {
              // Not in cache - still show as NOT SCANNED but don't exclude
              recommendations.push({
                instrument: holding.instrument,
                quantity: holding.quantity,
                currentValue: holding.curValue,
                pnl: holding.pnl,
                tier: 'unclassified',
                action: 'NOT SCANNED',
                reason: 'Stock not found in scanner results or cache. May not meet current criteria.',
                metrics: null,
                compositeScore: 0,
                riskFlags: []
              });
              resolve();
            }
          });
        }));
      }
    });

    // Wait for all cache checks to complete, then save and render
    Promise.all(cacheChecks).then(function() {
      savePortfolio();
      renderRecommendations(recommendations);
    });
  }

  function findStockInScannerResults(instrument) {
    const searchName = instrument.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');

    for (const scanner in window.scanData) {
      if (window.scanData[scanner] && window.scanData[scanner].all) {
        const match = window.scanData[scanner].all.find(function(s) {
          const stockName = s.name.toLowerCase().replace(/\s+/g, '').replace(/[.\-]/g, '');
          return stockName === searchName || stockName.indexOf(searchName) > -1 || searchName.indexOf(stockName) > -1;
        });
        if (match) {
          // Determine tier
          let tier = 'unclassified';
          if (window.scanData[scanner].tier3.includes(match)) {
            tier = 'elite';
          } else if (window.scanData[scanner].tier2.includes(match)) {
            tier = 'tier2';
          } else if (window.scanData[scanner].tier1.includes(match)) {
            tier = 'tier1';
          }
          return {...match, tier: tier, source: scanner};
        }
      }
    }
    return null;
  }

  function generateRecommendation(holding, stockData) {
    const composite = stockData.compositeScore || 0;
    const profit = stockData.profitGrowth;
    const sales = stockData.salesGrowth;
    const npm = stockData.npm;
    const roe = stockData.roe;
    const riskFlags = stockData.riskFlags || [];

    let tier, action, reason;

    // Composite score based recommendations
    if (composite >= 85) {
      tier = 'elite';
      action = 'HOLD';
      reason = 'Exceptional fundamentals across all dimensions (Score: ' + composite + '/100)';
    } else if (composite >= 75) {
      tier = 'elite';
      action = 'HOLD';
      reason = 'Strong multi-dimensional fundamentals (Score: ' + composite + '/100)';
    } else if (composite >= 60) {
      tier = 'tier2';
      action = 'HOLD';
      reason = 'Good fundamentals, maintain position (Score: ' + composite + '/100)';
    } else if (composite >= 45) {
      tier = 'tier1';
      action = 'REVIEW';
      reason = 'Moderate score, review risk flags (Score: ' + composite + '/100)';
    } else {
      tier = 'unclassified';
      action = riskFlags.length > 0 ? 'SELL' : 'REVIEW';
      reason = 'Low composite score (' + composite + '/100)' +
               (riskFlags.length > 0 ? '. Risk: ' + riskFlags.map(f => f.type).join(', ') : '');
    }

    // Override action based on risk flags
    const highRiskFlags = riskFlags.filter(function(f) { return f.severity === 'HIGH'; });
    if (highRiskFlags.length > 0 && action === 'HOLD') {
      action = 'REVIEW';
      reason += '. HIGH RISK FLAGS: ' + highRiskFlags.map(f => f.type).join(', ');
    }

    return {
      instrument: holding.instrument,
      quantity: holding.quantity,
      currentValue: holding.curValue,
      pnl: holding.pnl,
      tier: tier,
      action: action,
      reason: reason,
      compositeScore: composite,
      metrics: { profit: profit, sales: sales, npm: npm, roe: roe },
      riskFlags: riskFlags
    };
  }

  function generateRecommendationFromCache(holding, cachedData) {
    // Similar to generateRecommendation but uses cached data
    const composite = cachedData.compositeScore || 0;
    const profit = cachedData.profitGrowth || cachedData.netProfitGrowth || 0;
    const sales = cachedData.salesGrowth || cachedData.revenueGrowth || 0;
    const npm = cachedData.npm || 0;
    const roe = cachedData.roe || 0;
    const riskFlags = cachedData.riskFlags || [];

    let tier, action, reason;

    if (composite >= 75) {
      tier = 'elite';
      action = 'HOLD';
      reason = 'Strong fundamentals from cached data (Score: ' + composite + '/100)';
    } else if (composite >= 60) {
      tier = 'tier2';
      action = 'HOLD';
      reason = 'Good fundamentals from cached data (Score: ' + composite + '/100)';
    } else if (composite >= 45) {
      tier = 'tier1';
      action = 'REVIEW';
      reason = 'Moderate score from cached data (Score: ' + composite + '/100)';
    } else {
      tier = 'unclassified';
      action = riskFlags.length > 0 ? 'SELL' : 'REVIEW';
      reason = 'Low score from cached data (' + composite + '/100)';
    }

    const highRiskFlags = riskFlags.filter(function(f) { return f.severity === 'HIGH'; });
    if (highRiskFlags.length > 0 && action === 'HOLD') {
      action = 'REVIEW';
      reason += '. HIGH RISK FLAGS: ' + highRiskFlags.map(f => f.type).join(', ');
    }

    return {
      instrument: holding.instrument,
      quantity: holding.quantity,
      currentValue: holding.curValue,
      pnl: holding.pnl,
      tier: tier,
      action: action,
      reason: reason,
      compositeScore: composite,
      metrics: { profit: profit, sales: sales, npm: npm, roe: roe },
      riskFlags: riskFlags
    };
  }

  function clearPortfolio() {
    portfolioData = [];
    recommendations = [];

    chrome.storage.local.remove(['portfolioData', 'portfolioLastUpdated', 'recommendations'], function() {
      renderHoldings();
      updatePortfolioStats();

      const recommendationsContainer = document.getElementById('recommendationsList');
      recommendationsContainer.innerHTML = '<div class="empty">Upload portfolio to see recommendations</div>';

      document.getElementById('analyzeBtn').disabled = true;
      document.getElementById('clearPortfolioBtn').disabled = true;
      document.getElementById('uploadStatus').textContent = '';
    });
  }

  // ============================================
  // Event Handlers
  // ============================================

  function setupEventHandlers() {
    document.getElementById('uploadBtn').addEventListener('click', function() {
      document.getElementById('csvInput').click();
    });

    document.getElementById('csvInput').addEventListener('change', function(e) {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function(event) {
        const csv = event.target.result;
        parseHoldingsCSV(csv);
      };
      reader.readAsText(file);
    });

    document.getElementById('analyzeBtn').addEventListener('click', function() {
      analyzePortfolio();
    });

    document.getElementById('clearPortfolioBtn').addEventListener('click', function() {
      clearPortfolio();
    });
  }

  // ============================================
  // Public API
  // ============================================

  return {
    loadPortfolio: loadPortfolio,
    savePortfolio: savePortfolio,
    getPortfolioData: getPortfolioData,
    getRecommendations: getRecommendations,
    parseHoldingsCSV: parseHoldingsCSV,
    renderHoldings: renderHoldings,
    updatePortfolioStats: updatePortfolioStats,
    renderRecommendations: renderRecommendations,
    analyzePortfolio: analyzePortfolio,
    clearPortfolio: clearPortfolio,
    setupEventHandlers: setupEventHandlers
  };

})();
