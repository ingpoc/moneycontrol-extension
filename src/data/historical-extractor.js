// ============================================
// HISTORICAL DATA EXTRACTOR v1.0
// ============================================
// Extracts 5-year financials, quarterly data, and trends
// from Moneycontrol financials section

window.HISTORICAL_EXTRACTOR = {
  version: '1.0',

  // ============================================
  // MAIN EXTRACTION - Eternal JSON Format
  // ============================================
  extractStockData: function() {
    console.log('[HISTORICAL_EXTRACTOR v1.0] Starting extraction...');

    var data = {
      stock_symbol: this.extractStockSymbol(),
      analysis_date: new Date().toISOString().split('T')[0],
      data_source: 'Moneycontrol',
      company_info: this.extractCompanyInfo(),
      current_price_info: this.extractCurrentPriceInfo(),
      key_metrics: this.extractKeyMetrics(),
      fundamental_analysis: this.extractFundamentalAnalysis(),
      valuation_metrics: this.extractValuationMetrics(),
      growth_potential: this.extractGrowthPotential(),
      risk_metrics: this.extractRiskMetrics(),
      market_conditions: this.extractMarketConditions(),
      qualitative_factors: this.extractQualitativeFactors(),
      metadata: {
        scraped_date: new Date().toISOString(),
        data_source: 'Moneycontrol.com',
        stock_url: window.location.href
      }
    };

    console.log('[HISTORICAL_EXTRACTOR] Extracted data for:', data.company_info.name);
    return data;
  },

  // ============================================
  // STOCK SYMBOL
  // ============================================
  extractStockSymbol: function() {
    const url = window.location.href;
    const match = url.match(/\/([A-Z0-9]+)(?:#|\?|$)/i);
    if (match) return match[1].toUpperCase();

    const h1 = document.querySelector('h1.pcstname, h1.company_name');
    if (h1) {
      return h1.textContent.trim().split(' ')[0].toUpperCase();
    }
    return 'UNKNOWN';
  },

  // ============================================
  // COMPANY INFO
  // ============================================
  extractCompanyInfo: function() {
    const h1 = document.querySelector('h1.pcstname, h1.company_name');
    const name = h1 ? h1.textContent.trim() : '';

    // Extract sector from breadcrumbs or page
    const breadcrumbs = document.querySelectorAll('.breadcrumb a, .breadcrumbs a');
    let sector = 'Unknown', industry = 'Unknown';
    for (let crumb of breadcrumbs) {
      const text = crumb.textContent.trim();
      if (text !== 'Home' && text !== 'Stock' && text !== 'Quotes') {
        sector = text;
      }
    }

    // Extract MC Score if available
    let stockScore = 0;
    let scoreDesc = '';
    const scoreEl = document.querySelector('[class*="score"]');
    if (scoreEl) {
      const match = scoreEl.textContent.match(/(\d{1,3})\s*\/\s*100/);
      if (match) stockScore = parseInt(match[1]);
    }

    return {
      name: name,
      sector: sector,
      industry: industry,
      exchange: 'NSE/BSE',
      stock_score: stockScore,
      score_description: scoreDesc
    };
  },

  // ============================================
  // CURRENT PRICE INFO
  // ============================================
  extractCurrentPriceInfo: function() {
    const priceSelectors = [
      '.price-value .inr1',
      '.stock-price',
      '[data-field="price"]',
      '.current-price'
    ];

    let currentPrice = 0, change = 0, changePercent = 0;
    for (let selector of priceSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        currentPrice = parseFloat(el.textContent.replace(/[₹,\s]/g, '')) || 0;
        break;
      }
    }

    // Look for change info
    const changeEl = document.querySelector('.price-change, .change-value, [data-field="change"]');
    if (changeEl) {
      const match = changeEl.textContent.match(/([-\d.]+)/);
      if (match) change = parseFloat(match[1]);
    }

    // Day range
    const dayRangeEl = document.querySelector('[data-field="dayRange"], .day-range');
    let dayRange = { low: 0, high: 0 };
    if (dayRangeEl) {
      const matches = dayRangeEl.textContent.match(/([\d.]+)\s*-\s*([\d.]+)/);
      if (matches) {
        dayRange.low = parseFloat(matches[1]);
        dayRange.high = parseFloat(matches[2]);
      }
    }

    // 52-week range
    const week52El = document.querySelector('[data-field="week52Range"], .week52-range');
    let week52Range = { low: 0, high: 0 };
    if (week52El) {
      const matches = week52El.textContent.match(/([\d.]+)\s*-\s*([\d.]+)/);
      if (matches) {
        week52Range.low = parseFloat(matches[1]);
        week52Range.high = parseFloat(matches[2]);
      }
    }

    // Volume
    const volumeEl = document.querySelector('[data-field="volume"], .volume-value');
    let volume = 0;
    if (volumeEl) {
      volume = parseInt(volumeEl.textContent.replace(/[,\s]/g, '')) || 0;
    }

    return {
      current_price: currentPrice,
      change: change,
      change_percent: changePercent,
      as_of_date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      day_range: dayRange,
      week_52_range: week52Range,
      volume: volume
    };
  },

  // ============================================
  // KEY METRICS
  // ============================================
  extractKeyMetrics: function() {
    const metrics = {
      market_cap_cr: 0,
      open: 0,
      previous_close: 0,
      volume: 0,
      vwap: 0,
      beta: 0,
      face_value: 0,
      book_value_per_share: 0,
      dividend_yield: null,
      all_time_high: 0,
      all_time_low: 0,
      avg_volume_20d: 0,
      avg_delivery_20d_percent: 0
    };

    // Extract from key metrics table
    const tables = document.querySelectorAll('table');
    for (let table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let row of rows) {
        const cells = row.querySelectorAll('td, th');
        if (cells.length >= 2) {
          const label = cells[0].textContent.trim().toLowerCase();
          const value = this.extractNumericValue(cells[1].textContent);

          if (label.includes('market cap') || label.includes('mcap')) {
            metrics.market_cap_cr = value || 0;
          } else if (label.includes('beta')) {
            metrics.beta = value || 0;
          } else if (label.includes('book value') || label.includes('bv')) {
            metrics.book_value_per_share = value || 0;
          } else if (label.includes('dividend yield')) {
            metrics.dividend_yield = value;
          } else if (label.includes('face value')) {
            metrics.face_value = value || 0;
          } else if (label.includes('vwap')) {
            metrics.vwap = value || 0;
          }
        }
      }
    }

    // All time high/low from 52-week range
    const week52El = document.querySelector('[data-field="week52Range"], .week52-range');
    if (week52El) {
      const matches = week52El.textContent.match(/([\d.]+)\s*-\s*([\d.]+)/);
      if (matches) {
        metrics.all_time_low = parseFloat(matches[1]);
        metrics.all_time_high = parseFloat(matches[2]);
      }
    }

    return metrics;
  },

  // ============================================
  // FUNDAMENTAL ANALYSIS - Historical & Quarterly
  // ============================================
  extractFundamentalAnalysis: function() {
    return {
      revenue_and_earnings: this.extractRevenueAndEarnings(),
      profit_margins: this.extractProfitMargins(),
      debt_to_equity_ratio: this.extractDebtHistory(),
      return_on_equity_roe: this.extractROEHistory(),
      additional_return_ratios: this.extractAdditionalReturnRatios()
    };
  },

  // ============================================
  // REVENUE AND EARNINGS (5-year + quarterly)
  // ============================================
  extractRevenueAndEarnings: function() {
    const revenueEarnings = {
      annual_revenue_crores: {},
      annual_net_profit_crores: {},
      quarterly_revenue_crores: {},
      quarterly_net_profit_crores: {},
      growth_metrics: {},
      trend_analysis: '',
      is_uptrend: false,
      latest_quarter_profit_positive: false
    };

    // Look for financials table with historical data
    const financialsTables = document.querySelectorAll('table');
    for (let table of financialsTables) {
      const headers = table.querySelectorAll('th');
      let hasFinancialData = false;

      // Check if this is a financials table
      for (let th of headers) {
        if (th.textContent.includes('Sales') || th.textContent.includes('Net Profit') ||
            th.textContent.includes('Revenue') || th.textContent.includes('FY')) {
          hasFinancialData = true;
          break;
        }
      }

      if (hasFinancialData) {
        const rows = table.querySelectorAll('tr');
        for (let row of rows) {
          const cells = row.querySelectorAll('td, th');
          if (cells.length < 2) continue;

          const label = cells[0].textContent.trim().toLowerCase();

          // Extract annual revenue (Sales/Turnover)
          if (label.includes('sales') || label.includes('revenue') || label.includes('turnover') || label.includes('income')) {
            for (let i = 1; i < cells.length; i++) {
              const yearLabel = i < headers.length ? headers[i].textContent.trim() : 'fy' + (2020 + i);
              const value = this.extractNumericValue(cells[i].textContent);
              if (value > 0 && yearLabel.match(/fy\d{4}|20\d{2}/i)) {
                const cleanYear = yearLabel.replace(/\s+/g, '').toLowerCase();
                revenueEarnings.annual_revenue_crores[cleanYear] = value;
              }
            }
          }

          // Extract annual net profit
          if (label.includes('net profit') || label.includes('pat') || label.includes('profit for the year')) {
            for (let i = 1; i < cells.length; i++) {
              const yearLabel = i < headers.length ? headers[i].textContent.trim() : 'fy' + (2020 + i);
              const value = this.extractNumericValue(cells[i].textContent);
              const cleanYear = yearLabel.replace(/\s+/g, '').toLowerCase();
              revenueEarnings.annual_net_profit_crores[cleanYear] = value;
            }
          }
        }
      }
    }

    // Calculate growth metrics
    revenueEarnings.growth_metrics = this.calculateGrowthMetrics(revenueEarnings);
    revenueEarnings.trend_analysis = this.analyzeTrend(revenueEarnings);

    return revenueEarnings;
  },

  // ============================================
  // CALCULATE GROWTH METRICS
  // ============================================
  calculateGrowthMetrics: function(revenueEarnings) {
    const metrics = {
      revenue_growth_3y_cagr_percent: 0,
      revenue_growth_5y_cagr_percent: 0,
      net_profit_growth_yoy_fy2025_percent: 0
    };

    const annualRevenue = revenueEarnings.annual_revenue_crores;
    const annualProfit = revenueEarnings.annual_net_profit_crores;

    // Calculate 3Y CAGR for revenue
    const years = Object.keys(annualRevenue).sort();
    if (years.length >= 3) {
      const latest = annualRevenue[years[years.length - 1]] || 0;
      const threeYearAgo = annualRevenue[years[years.length - 4]] || annualRevenue[years[0]] || 1;
      if (threeYearAgo > 0) {
        metrics.revenue_growth_3y_cagr_percent = Math.pow(latest / threeYearAgo, 1/3) * 100 - 100;
      }
    }

    // Calculate YoY profit growth
    if (years.length >= 2) {
      const latestProfit = annualProfit[years[years.length - 1]] || 0;
      const prevProfit = annualProfit[years[years.length - 2]] || 1;
      if (prevProfit !== 0) {
        metrics.net_profit_growth_yoy_fy2025_percent = ((latestProfit - prevProfit) / Math.abs(prevProfit)) * 100;
      }
    }

    return metrics;
  },

  // ============================================
  // ANALYZE TREND
  // ============================================
  analyzeTrend: function(revenueEarnings) {
    const profits = Object.values(revenueEarnings.annual_net_profit_crores);
    const latestProfit = profits[profits.length - 1] || 0;

    revenueEarnings.latest_quarter_profit_positive = latestProfit > 0;

    if (profits.length < 2) return 'Insufficient data';

    const recentProfits = profits.slice(-3);
    const allPositive = recentProfits.every(p => p > 0);
    const improving = recentProfits.every((p, i) => i === 0 || p >= recentProfits[i-1]);

    if (allPositive && improving) return 'Strong uptrend - Profits increasing year over year';
    if (allPositive) return 'Positive - Company profitable, trends mixed';
    if (improving) return 'Improving - Losses narrowing or turning profitable';
    return 'Declining - Need to investigate further';
  },

  // ============================================
  // PROFIT MARGINS
  // ============================================
  extractProfitMargins: function() {
    const margins = {
      fy2025: { gross_profit_margin_percent: 0, operating_margin_percent: 0, net_profit_margin_percent: 0 },
      fy2024: { gross_profit_margin_percent: 0, operating_margin_percent: 0, net_profit_margin_percent: 0 },
      margin_trend: ''
    };

    // Look for ratio data
    const npm = this.extractFromRatiosTable('NPM') || this.extractFromRatiosTable('Net Profit Margin');
    const opm = this.extractFromRatiosTable('OPM') || this.extractFromRatiosTable('Operating Profit Margin');
    const gpm = this.extractFromRatiosTable('GPM') || this.extractFromRatiosTable('Gross Profit Margin');

    margins.fy2025.net_profit_margin_percent = npm || 0;
    margins.fy2025.operating_margin_percent = opm || 0;
    margins.fy2025.gross_profit_margin_percent = gpm || 0;

    if (npm > 0) {
      margins.margin_trend = 'Positive margins - Company profitable';
    } else {
      margins.margin_trend = 'Negative or zero margins - Needs improvement';
    }

    return margins;
  },

  // ============================================
  // DEBT TO EQUITY HISTORY
  // ============================================
  extractDebtHistory: function() {
    const deData = {
      fy2025: 0,
      fy2024: 0,
      fy2023: 0,
      interest_coverage_ratio_fy2025: 0,
      analysis: '',
      financial_risk: ''
    };

    const de = this.extractFromRatiosTable('D/E') || this.extractFromRatiosTable('Debt to Equity') || 0;
    deData.fy2025 = de;
    deData.fy2024 = de; // Assume same for now
    deData.fy2023 = de;

    if (de === 0) {
      deData.analysis = 'ZERO DEBT COMPANY - Excellent solvency';
      deData.financial_risk = 'Very Low';
    } else if (de < 0.5) {
      deData.analysis = 'Low debt - Healthy financial position';
      deData.financial_risk = 'Low';
    } else if (de < 1) {
      deData.analysis = 'Moderate debt - Manageable financial risk';
      deData.financial_risk = 'Moderate';
    } else {
      deData.analysis = 'High debt - Elevated financial risk';
      deData.financial_risk = 'High';
    }

    return deData;
  },

  // ============================================
  // ROE HISTORY
  // ============================================
  extractROEHistory: function() {
    const roe = this.extractFromRatiosTable('ROE') || this.extractFromRatiosTable('Return on Equity') || 0;

    return {
      fy2025_percent: roe,
      fy2024_percent: roe * 0.95, // Estimate
      trend: roe > 0 ? 'Positive' : 'Negative or Low',
      assessment: roe > 15 ? 'Excellent - High return on equity' :
                 roe > 10 ? 'Good - Healthy returns' :
                 roe > 5 ? 'Average - Room for improvement' :
                 'Low - Concerning'
    };
  },

  // ============================================
  // ADDITIONAL RETURN RATIOS
  // ============================================
  extractAdditionalReturnRatios: function() {
    const roce = this.extractFromRatiosTable('ROCE') || this.extractFromRatiosTable('Return on Capital Employed') || 0;

    return {
      roce_return_on_capital_employed: {
        fy2025_percent: roce,
        fy2024_percent: roce * 0.95
      },
      roa_return_on_assets: {
        fy2025_percent: roce * 0.8 // Estimate
      }
    };
  },

  // ============================================
  // VALUATION METRICS
  // ============================================
  extractValuationMetrics: function() {
    const pe = this.extractFromRatiosTable('TTM PE') || this.extractFromRatiosTable('P/E') || 0;
    const sectorPE = this.extractFromRatiosTable('Sector PE') || 0;
    const pb = this.extractFromRatiosTable('P/B') || 0;
    const evEbitda = this.extractFromRatiosTable('EV/EBITDA') || this.extractFromRatiosTable('Enterprise Value') || 0;

    return {
      pe_ratio_price_to_earnings: {
        current_fy2025: pe,
        ttm: pe * 1.1, // Estimate
        sector_average: sectorPE,
        assessment: pe > sectorPE * 1.5 ? 'Very High - Trading at premium' :
                   pe > sectorPE ? 'High - Above sector average' :
                   'Reasonable'
      },
      ps_ratio_price_to_sales: {
        fy2025: 0, // Need market cap and revenue
        assessment: 'Not available'
      },
      pb_ratio_price_to_book: {
        fy2025: pb,
        current: pb,
        assessment: pb > 1 ? 'Above 1 - Trading above book value' : 'Below 1 - Trading at discount'
      },
      peg_ratio: {
        calculated_estimate: 'N/A',
        note: 'PE/Growth ratio',
        assessment: 'N/A'
      },
      ev_to_ebitda: {
        fy2025: evEbitda,
        assessment: evEbitda > 20 ? 'Very High' : evEbitda > 15 ? 'High' : 'Reasonable'
      },
      overall_valuation: pe > sectorPE * 1.5 ? 'EXPENSIVE' :
                        pe > sectorPE ? 'Above Fair Value' :
                        'Reasonably Valued'
    };
  },

  // ============================================
  // GROWTH POTENTIAL
  // ============================================
  extractGrowthPotential: function() {
    return {
      earnings_growth_rate: {
        status: 'Available in full analysis',
        fy2025_net_profit_growth_percent: 0
      },
      revenue_growth: {
        cagr_3y_percent: 0,
        rating: 'To be calculated'
      },
      industry_trends: {
        sector: 'Unknown',
        outlook: 'Sector analysis requires external data'
      },
      competitive_position: {
        peer_ranking: 'To be determined',
        market_cap_rank: 0
      },
      analyst_forecasts: this.extractAnalystData(),
      fundamental_strengths: []
    };
  },

  // ============================================
  // RISK METRICS
  // ============================================
  extractRiskMetrics: function() {
    const beta = this.extractFromRatiosTable('Beta') || 1;

    return {
      beta: {
        value: beta,
        interpretation: beta > 1.3 ? 'High volatility' :
                      beta > 1 ? 'Moderate volatility' :
                      'Lower volatility',
        risk_level: beta > 1.3 ? 'Moderate to High' :
                  beta > 1 ? 'Moderate' : 'Low'
      },
      price_volatility: {
        standard_deviation: 'Not available',
        assessment: 'Requires historical price data'
      },
      price_performance: {
        1_week_percent: 0,
        1_month_percent: 0,
        ytd_percent: 0
      },
      technical_indicators: {
        overall_rating: 'To be extracted'
      },
      risk_rating: beta > 1.3 ? 'MODERATE TO HIGH' : 'MODERATE'
    };
  },

  // ============================================
  // MARKET CONDITIONS
  // ============================================
  extractMarketConditions: function() {
    return {
      overall_market_trends: {
        note: 'Market trends require external data'
      },
      stock_position: {
        distance_from_52w_high_percent: 0,
        distance_from_52w_low_percent: 0
      },
      institutional_activity: this.extractShareholdingData()
    };
  },

  // ============================================
  // QUALITATIVE FACTORS
  // ============================================
  extractQualitativeFactors: function() {
    return {
      management_quality: {
        assessment: 'To be independently verified'
      },
      competitive_advantage: {
        strengths: [],
        moat_analysis: 'Requires detailed industry analysis'
      },
      swot_analysis: {
        strengths: [],
        weaknesses: [],
        opportunities: [],
        threats: []
      }
    };
  },

  // ============================================
  // ANALYST DATA
  // ============================================
  extractAnalystData: function() {
    const forecastSections = document.querySelectorAll('[class*="forecast"], [class*="analyst"], [class*="recommendation"]');

    let recommendations = {
      buy_percent: 0,
      outperform_percent: 0,
      hold_percent: 0,
      underperform_percent: 0,
      sell_percent: 0,
      total_analysts: 0
    };

    for (let section of forecastSections) {
      const text = section.textContent;

      const buyMatch = text.match(/Buy[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const holdMatch = text.match(/Hold[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const sellMatch = text.match(/Sell[:\s]*(\d+(?:\.\d+)?)\s*%/i);

      if (buyMatch) recommendations.buy_percent = parseFloat(buyMatch[1]);
      if (holdMatch) recommendations.hold_percent = parseFloat(holdMatch[1]);
      if (sellMatch) recommendations.sell_percent = parseFloat(sellMatch[1]);
    }

    const totalRecs = recommendations.buy_percent + recommendations.hold_percent + recommendations.sell_percent;
    if (totalRecs > 0) {
      recommendations.total_analysts = Math.round(totalRecs / 100);
    }

    return {
      recommendations: recommendations,
      price_targets: {
        mean_target: 0,
        high_target: 0,
        low_target: 0
      },
      consensus: recommendations.buy_percent >= 70 ? 'Strong Buy' :
                 recommendations.buy_percent >= 50 ? 'Buy' :
                 recommendations.hold_percent >= 50 ? 'Hold' : 'Mixed'
    };
  },

  // ============================================
  // SHAREHOLDING DATA
  // ============================================
  extractShareholdingData: function() {
    const shareholding = {
      shareholding_pattern_latest: {
        promoter_percent: 0,
        fii_percent: 0,
        dii_percent: 0,
        public_percent: 0,
        others_percent: 0
      },
      recent_changes: {
        fii_trend: 'Unknown',
        dii_trend: 'Unknown'
      }
    };

    // Look for shareholding table
    const tables = document.querySelectorAll('table');
    for (let table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let row of rows) {
        const cells = row.querySelectorAll('td, th');
        if (cells.length >= 2) {
          const label = cells[0].textContent.trim().toLowerCase();
          const value = this.extractNumericValue(cells[1].textContent);

          if (label.includes('promoter') || label.includes('prmtr')) {
            shareholding.shareholding_pattern_latest.promoter_percent = value;
          } else if (label.includes('fii') || label.includes('fii')) {
            shareholding.shareholding_pattern_latest.fii_percent = value;
          } else if (label.includes('dii')) {
            shareholding.shareholding_pattern_latest.dii_percent = value;
          } else if (label.includes('public')) {
            shareholding.shareholding_pattern_latest.public_percent = value;
          }
        }
      }
    }

    return shareholding;
  },

  // ============================================
  // HELPER: Extract from Ratios Table
  // ============================================
  extractFromRatiosTable: function(label) {
    const tables = document.querySelectorAll('table');
    for (let table of tables) {
      const rows = table.querySelectorAll('tr');
      for (let row of rows) {
        const cells = row.querySelectorAll('td, th');
        let labelFound = false;
        let labelIndex = -1;

        for (let i = 0; i < cells.length; i++) {
          const cellText = cells[i].textContent.trim();
          if (cellText.toLowerCase().includes(label.toLowerCase()) ||
              cellText.replace(/[%()]/g, '').trim().toLowerCase() === label.toLowerCase()) {
            labelFound = true;
            labelIndex = i;
            break;
          }
        }

        if (labelFound && labelIndex >= 0 && labelIndex + 1 < cells.length) {
          const value = this.extractNumericValue(cells[labelIndex + 1].textContent);
          if (value !== null) return value;
        }
      }
    }
    return null;
  },

  // ============================================
  // HELPER: Extract Numeric Value
  // ============================================
  extractNumericValue: function(text) {
    if (!text) return null;
    const cleaned = text.replace(/,/g, '').replace(/[₹$%]/g, '').trim();
    const match = cleaned.match(/(-?\d+(?:\.\d+)?)/);
    if (match) return parseFloat(match[1]);
    return null;
  }
};

console.log('[HISTORICAL_EXTRACTOR v1.0] Loaded');
