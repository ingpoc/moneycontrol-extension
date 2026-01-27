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
      // Phase 3: Use skipQualityCheck=true for scanner-only data (no ROE yet)
      var results = window.SCANNER_ENGINE.applyFilters(stocks, true);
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
  },

  // ============================================
  // PHASE 3: EXTRACT DETAILED METRICS FROM STOCK PAGE (MC Pro Enhanced)
  // ============================================
  // Extract ROE, D/E, ROCE, PEG, industry PE, plus MC Pro metrics
  extractStockDetails: function() {
    console.log('[MONEYCONTROL_SCANNER] extractStockDetails called');
    console.log('[MONEYCONTROL_SCANNER] HISTORICAL_EXTRACTOR available:', !!window.HISTORICAL_EXTRACTOR);
    console.log('[MONEYCONTROL_SCANNER] extractStockData function:', typeof (window.HISTORICAL_EXTRACTOR && window.HISTORICAL_EXTRACTOR.extractStockData));

    // PRIORITY 1: Use HISTORICAL_EXTRACTOR for rich eternal.json format
    if (window.HISTORICAL_EXTRACTOR && typeof window.HISTORICAL_EXTRACTOR.extractStockData === 'function') {
      console.log('[MONEYCONTROL_SCANNER] Using HISTORICAL_EXTRACTOR v1.0 for rich data extraction');
      var historicalData = window.HISTORICAL_EXTRACTOR.extractStockData();
      console.log('[MONEYCONTROL_SCANNER] HISTORICAL_EXTRACTOR returned data with company_info:', !!historicalData.company_info);

      // Return in eternal.json format with backward compatibility
      return {
        // Eternal JSON format (rich)
        eternal_format: true,
        stock_symbol: historicalData.stock_symbol,
        analysis_date: historicalData.analysis_date,
        data_source: historicalData.data_source,
        company_info: historicalData.company_info,
        current_price_info: historicalData.current_price_info,
        key_metrics: historicalData.key_metrics,
        fundamental_analysis: historicalData.fundamental_analysis,
        valuation_metrics: historicalData.valuation_metrics,
        growth_potential: historicalData.growth_potential,
        risk_metrics: historicalData.risk_metrics,
        market_conditions: historicalData.market_conditions,
        qualitative_factors: historicalData.qualitative_factors,
        metadata: historicalData.metadata,

        // Legacy format for backward compatibility
        name: historicalData.company_info.name || '',
        roe: historicalData.fundamental_analysis?.return_on_equity_roe?.fy2025_percent || 0,
        deRatio: historicalData.fundamental_analysis?.debt_to_equity_ratio?.fy2025 || 0,
        roce: historicalData.fundamental_analysis?.additional_return_ratios?.roce_return_on_capital_employed?.fy2025_percent || 0,
        npm: historicalData.fundamental_analysis?.profit_margins?.fy2025?.net_profit_margin_percent || 0,
        pb: historicalData.valuation_metrics?.pb_ratio_price_to_book?.fy2025 || 0,
        peg: 0, // Will be calculated
        industryPE: historicalData.valuation_metrics?.pe_ratio_price_to_earnings?.sector_average || 0,
        sectorPE: historicalData.valuation_metrics?.pe_ratio_price_to_earnings?.sector_average || 0,
        pe: historicalData.valuation_metrics?.pe_ratio_price_to_earnings?.current_fy2025 || 0,
        eps: 0,
        url: window.location.href,
        timestamp: Date.now(),
        source: 'HISTORICAL_EXTRACTOR_V1'
      };
    }

    // PRIORITY 2: Use ENHANCED_EXTRACTOR if available (uses PRO_EXTRACTOR internally)
    if (window.ENHANCED_EXTRACTOR && typeof window.ENHANCED_EXTRACTOR.extractStockData === 'function') {
      console.log('[MONEYCONTROL_SCANNER] Using ENHANCED_EXTRACTOR v2.0 for detailed extraction');
      var enhancedData = window.ENHANCED_EXTRACTOR.extractStockData();

      // Map to legacy format for backward compatibility
      return {
        name: enhancedData.name || '',
        roe: enhancedData.profitability.roe || enhancedData.roe || 0,
        deRatio: enhancedData.financial.deRatio || enhancedData.deRatio || 0,
        roce: enhancedData.profitability.roce || enhancedData.roce || 0,
        npm: enhancedData.profitability.npm || enhancedData.npm || 0,
        pb: enhancedData.valuation.pb || enhancedData.pb || 0,
        peg: enhancedData.valuation.peg || enhancedData.peg || 0,
        pegProfit: enhancedData.valuation.peg || 0,
        industryPE: enhancedData.valuation.sectorPE || 0,
        sectorPE: enhancedData.valuation.sectorPE || 0,
        pe: enhancedData.valuation.pe || enhancedData.pe || 0,
        eps: enhancedData.valuation.eps || 0,
        peVsSector: enhancedData.valuation.peVsSector || 0,
        pbVsSector: enhancedData.valuation.pbVsSector || 0,
        promoterHolding: 0,
        fiiHolding: 0,
        diiHolding: 0,
        revenueGrowth: enhancedData.growth.revenueGrowth || enhancedData.salesGrowth || 0,
        netProfitGrowth: enhancedData.growth.netProfitGrowth || enhancedData.profitGrowth || 0,
        url: enhancedData.url,
        timestamp: enhancedData.timestamp,
        source: 'ENHANCED_EXTRACTOR_V2',
        // MC Pro exclusive metrics
        mcPro: enhancedData.mcPro || {
          mcScore: 0,
          piotroskiScore: 0,
          swot: { s: 0, w: 0, o: 0, t: 0 },
          technicalRating: '',
          analyst: {
            buyPct: 0,
            holdPct: 0,
            sellPct: 0,
            targetHigh: 0,
            targetMean: 0,
            targetLow: 0
          },
          shareholding: {
            fiiTrend: 'flat',
            diiTrend: 'flat'
          }
        },
        // Additional fields from enhanced data
        sector: enhancedData.sector,
        marketCap: enhancedData.marketCap
      };
    }

    // Fallback: Try PRO_EXTRACTOR directly (for backward compatibility)
    if (window.PRO_EXTRACTOR && typeof window.PRO_EXTRACTOR.extractStockData === 'function') {
      console.log('[MONEYCONTROL_SCANNER] Using PRO_EXTRACTOR v3.0 for detailed extraction');
      var proData = window.PRO_EXTRACTOR.extractStockData();

      // Map PRO_EXTRACTOR data to enhanced format with MC Pro fields
      return {
        name: proData.name || '',
        roe: proData.profitability.roe || 0,
        deRatio: proData.ratios.deRatio || 0,
        roce: proData.profitability.roce || 0,
        npm: proData.profitability.npm || 0,
        pb: proData.valuation.pb || 0,
        peg: proData.valuation.peg || 0,
        pegProfit: proData.valuation.pegProfit || 0,
        industryPE: proData.valuation.sectorPE || 0,
        sectorPE: proData.valuation.sectorPE || 0,
        pe: proData.valuation.pe || 0,
        eps: proData.valuation.eps || 0,
        peVsSector: proData.valuation.peVsSector || 0,
        pbVsSector: proData.valuation.pbVsSector || 0,
        promoterHolding: proData.holding.promoter || 0,
        fiiHolding: proData.holding.fii || 0,
        diiHolding: proData.holding.dii || 0,
        revenueGrowth: proData.growth.revenueGrowth || 0,
        netProfitGrowth: proData.growth.netProfitGrowth || 0,
        url: proData.url,
        timestamp: proData.timestamp,
        source: 'PRO_EXTRACTOR_V3',
        // MC Pro exclusive metrics
        mcPro: {
          mcScore: proData.mcPro.mcScore || 0,
          piotroskiScore: proData.mcPro.piotroskiScore || 0,
          swot: proData.mcPro.swot || { s: 0, w: 0, o: 0, t: 0 },
          technicalRating: proData.mcPro.technicalRating || '',
          analyst: proData.mcPro.analyst || {
            buyPct: 0,
            holdPct: 0,
            sellPct: 0,
            targetHigh: 0,
            targetMean: 0,
            targetLow: 0
          },
          shareholding: proData.mcPro.shareholding || {
            fiiTrend: 'flat',
            diiTrend: 'flat'
          }
        }
      };
    }

    // Fallback to basic extraction
    console.log('[MONEYCONTROL_SCANNER] PRO_EXTRACTOR not available, using basic extraction');
    var details = {
      roe: 0,
      deRatio: 0,
      roce: 0,
      pb: 0,
      peg: 0,
      industryPE: 0,
      sectorPE: 0,
      pe: 0,
      eps: 0,
      promoterHolding: 0,
      fiiHolding: 0,
      diiHolding: 0,
      revenueGrowth: 0,
      netProfitGrowth: 0,
      trend: 'Unknown',
      consistencyScore: 0,
      source: 'BASIC_EXTRACTOR'
    };

    // Extract stock name from page
    var nameElement = document.querySelector('.company-name, .stock-name, h1');
    if (nameElement) {
      details.name = nameElement.textContent.trim();
    }

    // Text-based extraction helper
    function extractValue(label) {
      var allText = document.body.textContent;
      var idx = allText.indexOf(label);
      if (idx === -1) return null;
      var after = allText.substring(idx + label.length);
      var match = after.match(/([0-9.-]+)/);
      return match ? parseFloat(match[1]) : null;
    }

    // Extract basic metrics using text search
    details.roe = extractValue('ROE');
    details.roce = extractValue('ROCE');
    details.pe = extractValue('TTM PE');
    details.sectorPE = extractValue('Sector PE');
    details.pb = extractValue('P/B');
    details.eps = extractValue('TTM EPS');
    details.promoterHolding = extractValue('Promoter');
    details.fiiHolding = extractValue('FII');
    details.diiHolding = extractValue('DII');

    return details;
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

  // ============================================
  // PHASE 2: DETAIL EXTRACTION FROM STOCK PAGES
  // ============================================
  if (request.action === 'extractStockDetails') {
    try {
      var details = window.MONEYCONTROL_SCANNER.extractStockDetails();
      sendResponse({
        success: true,
        details: details
      });
    } catch (error) {
      sendResponse({
        success: false,
        error: error.message
      });
    }
    return true;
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
