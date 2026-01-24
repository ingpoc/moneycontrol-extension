// ============================================
// STOCK UI - Stock Details Tab Rendering
// ============================================
// Handles stock search, detail view, and list rendering

var STOCK_UI = (function() {

  // Loaded stock cache from storage
  var loadedStockCache = {};

  // ============================================
  // Search and List Rendering
  // ============================================

  function searchStocks() {
    var query = document.getElementById('stockSearchInput').value.toLowerCase().trim();
    var resultsContainer = document.getElementById('stockSearchResults');

    if (Object.keys(loadedStockCache).length === 0) {
      resultsContainer.innerHTML = '<div class="empty">Click "Load Storage" first to load stocks</div>';
      return;
    }

    var results = [];
    for (var key in loadedStockCache) {
      var stock = loadedStockCache[key];
      if (stock.data) {
        var name = stock.data.name || stock.symbol || key;
        // If no query, show all (up to limit). If query, filter.
        if (!query || name.toLowerCase().indexOf(query) > -1) {
          results.push({ key: key, name: name, data: stock.data, cached: stock });
        }
      }
    }

    if (results.length === 0) {
      resultsContainer.innerHTML = '<div class="empty">No stocks found matching "' + query + '"</div>';
      return;
    }

    // Sort by relevance (name starts with query first)
    if (query) {
      results.sort(function(a, b) {
        var aStarts = a.name.toLowerCase().indexOf(query) === 0;
        var bStarts = b.name.toLowerCase().indexOf(query) === 0;
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        return a.name.localeCompare(b.name);
      });
    } else {
      // No query: sort by name alphabetically
      results.sort(function(a, b) {
        return a.name.localeCompare(b.name);
      });
    }

    // Limit to 100 results for no query, 50 for search
    var limit = query ? 50 : 100;
    results = results.slice(0, limit);

    // Update header with count
    var countText = query ? results.length + ' results for "' + query + '"' : results.length + ' stocks loaded';
    resultsContainer.innerHTML = '<div style="padding: 8px 12px; color: var(--text-tertiary); font-size: 11px;">' + countText + '</div>';

    results.forEach(function(result) {
      var item = document.createElement('div');
      item.className = 'search-result-item';

      var meta = 'Cached: ' + new Date(result.cached.timestamp).toLocaleDateString();
      if (result.data.compositeScore) {
        meta += ' | Score: ' + Math.round(result.data.compositeScore);
      }

      item.innerHTML = `
        <div class="result-name">${result.name}</div>
        <div class="result-meta">${meta}</div>
      `;

      item.addEventListener('click', function() {
        showStockDetail(result);
      });

      resultsContainer.appendChild(item);
    });
  }

  function setLoadedStockCache(cache) {
    loadedStockCache = cache;
  }

  function getLoadedStockCache() {
    return loadedStockCache;
  }

  // ============================================
  // Stock Detail View
  // ============================================

  function showStockDetail(result) {
    var detailView = document.getElementById('stockDetailView');
    var stockNameEl = document.getElementById('detailStockName');
    var detailContent = document.getElementById('detailContent');

    stockNameEl.textContent = result.name;
    detailView.removeAttribute('hidden');

    var data = result.data;

    // Detect if this is eternal.json format or our extension format
    var isEternalFormat = data.company_info || data.current_price_info;

    var html = '';

    if (isEternalFormat) {
      // Render eternal.json format
      html += renderEternalFormat(data);
    } else {
      // Render our extension format
      html += renderExtensionFormat(data, result);
    }

    detailContent.innerHTML = html;

    // Scroll detail view into view
    detailView.scrollIntoView({ behavior: 'smooth' });
  }

  // ============================================
  // Render Eternal JSON Format
  // ============================================

  function renderEternalFormat(data) {
    var html = '';

    // Company Info
    if (data.company_info) {
      var info = data.company_info;
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Company Info</div>';
      html += '<div class="detail-metrics-grid">';
      html += createMetricRow('Company', info.name, '');
      html += createMetricRow('Sector', info.sector, '');
      html += createMetricRow('Industry', info.industry, '');
      html += createMetricRow('Exchange', info.exchange, '');
      html += createMetricRow('Score', info.stock_score + '/100 - ' + info.score_description, '', info.stock_score >= 60);
      html += '</div></div>';
    }

    // Current Price Info
    if (data.current_price_info) {
      var price = data.current_price_info;
      var changeClass = price.change >= 0 ? 'positive' : 'negative';
      var changeSign = price.change >= 0 ? '+' : '';

      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Price Info</div>';
      html += '<div class="detail-metrics-grid">';
      html += createMetricRow('Current Price', '₹' + price.current_price.toFixed(2), '');
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">Change</span>';
      html += '<span class="detail-metric-value ' + changeClass + '">' + changeSign + '₹' + price.change + ' (' + price.change_percent + '%)</span>';
      html += '</div>';
      html += createMetricRow('Day Range', '₹' + price.day_range.low + ' - ₹' + price.day_range.high, '');
      html += createMetricRow('52W Range', '₹' + price.week_52_range.low + ' - ₹' + price.week_52_range.high, '');
      html += createMetricRow('Volume', (price.volume / 100000).toFixed(2) + 'L', '');
      html += createMetricRow('As of', price.as_of_date, '');
      html += '</div></div>';
    }

    // Key Metrics
    if (data.key_metrics) {
      var metrics = data.key_metrics;
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Key Metrics</div>';
      html += '<div class="detail-metrics-grid">';
      html += createMetricRow('Market Cap', '₹' + (metrics.market_cap_cr || 0).toLocaleString('en-IN') + ' Cr', '');
      html += createMetricRow('Book Value', '₹' + metrics.book_value_per_share, '');
      html += createMetricRow('Beta', metrics.beta, '');
      html += createMetricRow('Dividend Yield', metrics.dividend_yield ? metrics.dividend_yield + '%' : 'N/A', '');
      html += createMetricRow('52W High', '₹' + metrics.all_time_high, '');
      html += createMetricRow('52W Low', '₹' + metrics.all_time_low, '');
      html += '</div></div>';
    }

    // Fundamental Analysis - Revenue & Earnings
    if (data['1_fundamental_analysis']) {
      var fa = data['1_fundamental_analysis'];
      html += '<div class="detail-section mc-pro">';
      html += '<div class="detail-section-title">Fundamental Analysis</div>';

      // Revenue & Earnings Growth
      if (fa.revenue_and_earnings) {
        var re = fa.revenue_and_earnings;
        html += '<div class="detail-section-title" style="font-size: 11px; margin-top: 12px;">Revenue & Earnings</div>';
        html += '<div class="detail-metrics-grid">';
        if (re.growth_metrics) {
          var gm = re.growth_metrics;
          html += createMetricRow('Revenue CAGR (3Y)', gm.revenue_growth_3y_cagr_percent + '%', '');
          html += createMetricRow('Revenue CAGR (5Y)', gm.revenue_growth_5y_cagr_percent + '%', '');
          html += createMetricRow('YoY Growth (FY25)', gm.revenue_growth_yoy_fy2025_percent + '%', '', gm.revenue_growth_yoy_fy2025_percent >= 20);
          html += createMetricRow('Net Profit YoY', gm.net_profit_growth_yoy_fy2025_percent + '%', '', gm.net_profit_growth_yoy_fy2025_percent >= 20);
        }
        html += '<div style="grid-column: span 2; margin-top: 8px; padding: 6px; background: var(--bg-tertiary); border-radius: 4px;">';
        html += '<div style="font-size: 10px; color: var(--text-tertiary);">Trend Analysis</div>';
        html += '<div style="font-size: 11px; color: var(--text-secondary);">' + (re.trend_analysis || '') + '</div>';
        html += '</div>';
        html += '</div></div>';
      }

      // Profit Margins
      if (fa.profit_margins) {
        var pm = fa.profit_margins;
        html += '<div class="detail-section-title" style="font-size: 11px; margin-top: 12px;">Profit Margins (FY2025)</div>';
        html += '<div class="detail-metrics-grid">';
        html += createMetricRow('Gross Margin', pm.fy2025.gross_profit_margin_percent + '%', '');
        html += createMetricRow('Operating Margin', pm.fy2025.operating_margin_percent + '%', '');
        html += createMetricRow('Net Margin', pm.fy2025.net_profit_margin_percent + '%', '', pm.fy2025.net_profit_margin_percent >= 5);
        html += '</div>';
        if (pm.margin_trend) {
          html += '<div style="font-size: 10px; color: var(--text-tertiary); margin-top: 4px;">' + pm.margin_trend + '</div>';
        }
      }

      // Debt & ROE
      html += '<div class="detail-metrics-grid" style="margin-top: 12px;">';
      if (fa.debt_to_equity_ratio) {
        var de = fa.debt_to_equity_ratio;
        html += createMetricRow('D/E Ratio', de.fy2025, '', de.fy2025 === 0, de.analysis ? de.analysis.split('.')[0] : '');
      }
      if (fa.return_on_equity_roe) {
        var roe = fa.return_on_equity_roe;
        html += createMetricRow('ROE (FY25)', roe.fy2025_percent + '%', '', roe.fy2025_percent >= 15);
      }
      html += '</div>';
      html += '</div>';
    }

    // Valuation Metrics
    if (data['2_valuation_metrics']) {
      var vm = data['2_valuation_metrics'];
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Valuation</div>';
      html += '<div class="detail-metrics-grid">';
      if (vm.pe_ratio) {
        var pe = vm.pe_ratio;
        html += createMetricRow('PE (TTM)', pe.ttm, '', pe.ttm <= 50);
        html += createMetricRow('Sector Avg PE', pe.sector_average, '');
      }
      if (vm.pb_ratio) {
        var pb = vm.pb_ratio;
        html += createMetricRow('P/B Ratio', pb.current || pb.fy2025, '');
      }
      html += '</div></div>';
    }

    return html;
  }

  // ============================================
  // Render Extension Format (Our current format)
  // ============================================

  function renderExtensionFormat(data, result) {
    var html = '';

    // Handle different data formats (scanner vs cache)
    var profitGrowth = data.profitGrowth || data.netProfitGrowth || 0;
    var salesGrowth = data.salesGrowth || data.revenueGrowth || 0;
    var npm = data.npm || 0;
    var roe = data.roe || 0;
    var roce = data.roce || 0;
    var pe = data.pe || 0;
    var pb = data.pb || 0;
    var peg = data.peg || 0;
    var deRatio = data.deRatio || data.debtToEquity || 0;
    var compositeScore = data.compositeScore || 0;
    var url = data.url || '';

    // Core Metrics
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Growth Metrics</div>';
    html += '<div class="detail-metrics-grid">';
    html += createMetricRow('Profit Growth', profitGrowth, '%');
    html += createMetricRow('Sales Growth', salesGrowth, '%');
    html += createMetricRow('NPM', npm, '%');
    html += createMetricRow('ROE', roe, '%', roe >= 12);
    html += createMetricRow('ROCE', roce, '%', roce >= 12);
    html += '</div></div>';

    // Valuation
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Valuation</div>';
    html += '<div class="detail-metrics-grid">';
    html += createMetricRow('PE', pe, '');
    html += createMetricRow('P/B', pb, '');
    html += createMetricRow('PEG', peg > 0 ? peg.toFixed(2) : 'N/A', '');
    html += createMetricRow('D/E', deRatio, '');
    html += '</div></div>';

    // MC Pro Section
    if (data.mcPro) {
      var mcPro = data.mcPro;
      html += renderMCProSection(mcPro, compositeScore);
    }

    // Composite Score (if MC Pro not available)
    if (compositeScore > 0 && !data.mcPro) {
      html += renderCompositeScoreSection(compositeScore, data);
    }

    // Risk Flags
    if (data.riskFlags && data.riskFlags.length > 0) {
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Risk Flags</div>';
      data.riskFlags.forEach(function(flag) {
        var flagClass = flag.severity === 'HIGH' ? 'danger' : 'warning';
        html += '<div class="detail-metric">';
        html += '<span class="detail-metric-label">' + flag.type + '</span>';
        html += '<span class="detail-metric-value ' + flagClass + '">' + flag.message + '</span>';
        html += '</div>';
      });
      html += '</div>';
    }

    // Scanner Info
    if (data.scanners && data.scanners.length > 0) {
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Scanner Presence</div>';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">Scanners</span>';
      html += '<span class="detail-metric-value">' + data.scanners.join(', ') + '</span>';
      html += '</div>';
      html += '</div>';
    }

    // URL
    if (url) {
      html += '<div class="detail-section">';
      html += '<div class="detail-section-title">Source</div>';
      html += '<a href="' + url + '" target="_blank" class="detail-url">' + url + '</a>';
      html += '</div>';
    }

    // Cache Timestamp
    html += '<div class="detail-section">';
    html += '<div class="detail-section-title">Cache Info</div>';
    html += '<div class="detail-metric">';
    html += '<span class="detail-metric-label">Cached</span>';
    html += '<span class="detail-metric-value">' + new Date(result.cached.timestamp).toLocaleString() + '</span>';
    html += '</div>';
    html += '</div>';

    return html;
  }

  function renderMCProSection(mcPro, compositeScore) {
    var html = '<div class="detail-section mc-pro">';
    html += '<div class="detail-section-title">Moneycontrol Pro Analysis</div>';

    // MC Score and Composite Score
    html += '<div class="detail-metrics-grid">';
    if (mcPro.mcScore > 0) {
      var mcScoreClass = mcPro.mcScore >= 60 ? 'highlight' : mcPro.mcScore >= 45 ? 'warning' : '';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">MC Score</span>';
      html += '<span class="detail-metric-value ' + mcScoreClass + '">' + mcPro.mcScore + '/100</span>';
      html += '</div>';
    }
    if (compositeScore > 0) {
      var compScoreClass = compositeScore >= 70 ? 'highlight' : compositeScore >= 55 ? 'warning' : '';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">Our Score</span>';
      html += '<span class="detail-metric-value ' + compScoreClass + '">' + compositeScore + '/100</span>';
      html += '</div>';
    }
    html += '</div>';

    // Piotroski Score
    if (mcPro.piotroskiScore > 0) {
      html += createMetricRow('Piotroski F-Score', mcPro.piotroskiScore, '/9', mcPro.piotroskiScore >= 6);
    }

    // Technical Rating
    if (mcPro.technicalRating) {
      var techClass = getTechRatingClass(mcPro.technicalRating);
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">Technical Rating</span>';
      html += '<span class="detail-metric-value"><span class="tech-rating-badge ' + techClass + '">' + mcPro.technicalRating.replace('_', ' ') + '</span></span>';
      html += '</div>';
    }

    // SWOT
    if (mcPro.swot && (mcPro.swot.s || mcPro.swot.w || mcPro.swot.o || mcPro.swot.t)) {
      html += '<div style="margin-top: 12px;"><div class="detail-section-title" style="font-size: 12px; margin-bottom: 6px;">SWOT Analysis</div>';
      html += '<div class="swot-row">';
      html += '<span class="swot-badge strength">Strengths: ' + mcPro.swot.s + '</span>';
      html += '<span class="swot-badge weakness">Weaknesses: ' + mcPro.swot.w + '</span>';
      html += '<span class="swot-badge opportunity">Opportunities: ' + mcPro.swot.o + '</span>';
      html += '<span class="swot-badge threat">Threats: ' + mcPro.swot.t + '</span>';
      html += '</div></div>';
    }

    // Analyst Consensus
    if (mcPro.analyst && mcPro.analyst.buyPct > 0) {
      html += '<div style="margin-top: 12px;"><div class="detail-section-title" style="font-size: 12px; margin-bottom: 6px;">Analyst Consensus</div>';
      html += '<div class="analyst-bar">';
      html += '<div class="analyst-bar-segment buy" style="width: ' + mcPro.analyst.buyPct + '%"></div>';
      html += '<div class="analyst-bar-segment hold" style="width: ' + mcPro.analyst.holdPct + '%"></div>';
      html += '<div class="analyst-bar-segment sell" style="width: ' + mcPro.analyst.sellPct + '%"></div>';
      html += '</div>';
      html += '<div class="analyst-summary">';
      html += '<span>' + mcPro.analyst.buyPct.toFixed(0) + '% Buy</span>';
      html += '<span>' + mcPro.analyst.holdPct.toFixed(0) + '% Hold</span>';
      html += '<span>' + mcPro.analyst.sellPct.toFixed(0) + '% Sell</span>';
      html += '</div>';
      if (mcPro.analyst.targetMean > 0) {
        html += '<div style="margin-top: 4px; font-size: 11px;">';
        html += 'Target Price: ';
        var hasPrice = mcPro.analyst.targetMean > 0;
        if (hasPrice) {
          html += '₹' + mcPro.analyst.targetMean.toLocaleString();
        }
        if (mcPro.analyst.targetHigh) html += ' | High: ₹' + mcPro.analyst.targetHigh.toLocaleString();
        if (mcPro.analyst.targetLow) html += ' | Low: ₹' + mcPro.analyst.targetLow.toLocaleString();
        html += '</div>';
      }
      html += '</div>';
    }

    // Shareholding Trends
    if (mcPro.shareholding && (mcPro.shareholding.fiiTrend !== 'flat' || mcPro.shareholding.diiTrend !== 'flat')) {
      html += '<div style="margin-top: 12px;"><div class="detail-section-title" style="font-size: 12px; margin-bottom: 6px;">Institutional Trends</div>';
      html += '<div class="detail-metrics-grid">';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">FII Trend</span>';
      html += '<span class="trend-indicator ' + mcPro.shareholding.fiiTrend + '">';
      html += mcPro.shareholding.fiiTrend === 'up' ? '↑ Increasing' : mcPro.shareholding.fiiTrend === 'down' ? '↓ Decreasing' : '→ Flat';
      html += '</span>';
      html += '</div>';
      html += '<div class="detail-metric">';
      html += '<span class="detail-metric-label">DII Trend</span>';
      html += '<span class="trend-indicator ' + mcPro.shareholding.diiTrend + '">';
      html += mcPro.shareholding.diiTrend === 'up' ? '↑ Increasing' : mcPro.shareholding.diiTrend === 'down' ? '↓ Decreasing' : '→ Flat';
      html += '</span>';
      html += '</div>';
      html += '</div></div>';
    }

    html += '</div>';
    return html;
  }

  function renderCompositeScoreSection(compositeScore, data) {
    var html = '<div class="detail-section">';
    html += '<div class="detail-section-title">Quality Score</div>';
    html += '<div class="detail-metric">';
    html += '<span class="detail-metric-label">Composite Score</span>';

    var scoreClass = compositeScore >= 70 ? 'highlight' : compositeScore >= 55 ? 'warning' : '';
    html += '<span class="detail-metric-value ' + scoreClass + '">' + compositeScore + '/100</span>';
    html += '</div>';

    if (data.scores) {
      html += '<div style="margin-top: 8px;">';
      html += createMetricRow('Growth', data.scores.growth, '/40');
      html += createMetricRow('Quality', data.scores.quality, '/30');
      html += createMetricRow('Valuation', data.scores.valuation, '/20');
      html += createMetricRow('Technical', data.scores.technical, '/10');
      if (data.scores.mcPro !== undefined) {
        html += createMetricRow('MC Pro Signal', data.scores.mcPro, '/20');
      }
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function createMetricRow(label, value, suffix, highlight) {
    var valueStr = value !== undefined && value !== null ? value.toFixed(1) + suffix : 'N/A';
    var valueClass = '';
    if (highlight === true) valueClass = 'highlight';
    if (highlight === false) valueClass = 'warning';

    return `
      <div class="detail-metric">
        <span class="detail-metric-label">${label}</span>
        <span class="detail-metric-value ${valueClass}">${valueStr}</span>
      </div>
    `;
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

  function closeStockDetail() {
    document.getElementById('stockDetailView').setAttribute('hidden', '');
  }

  // ============================================
  // Public API
  // ============================================

  return {
    searchStocks: searchStocks,
    showStockDetail: showStockDetail,
    closeStockDetail: closeStockDetail,
    setLoadedStockCache: setLoadedStockCache,
    getLoadedStockCache: getLoadedStockCache
  };

})();
