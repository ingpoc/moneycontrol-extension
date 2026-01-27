// ============================================
// HISTORICAL DATA EXTRACTOR v2.0
// ============================================
// Extracts comprehensive stock data in eternal.json format
// Improved DOM parsing and multiple extraction strategies

window.HISTORICAL_EXTRACTOR = {
  version: '2.0',

  // ============================================
  // MAIN EXTRACTION - Eternal JSON Format
  // ============================================
  extractStockData: function() {
    console.log('[HISTORICAL_EXTRACTOR v2.0] Starting extraction...');

    // Extract company info first to get name for symbol fallback
    var companyInfo = this.extractCompanyInfo();
    var stockSymbol = this.extractStockSymbol() || this.deriveSymbolFromName(companyInfo.name);

    var data = {
      stock_symbol: stockSymbol,
      analysis_date: new Date().toISOString().split('T')[0],
      data_source: 'Moneycontrol',
      company_info: companyInfo,
      current_price_info: this.extractCurrentPriceInfo(),
      key_metrics: this.extractKeyMetrics(),
      fundamental_analysis: this.extractFundamentalAnalysis(),
      valuation_metrics: this.extractValuationMetrics(),
      growth_potential: this.extractGrowthPotential(),
      risk_metrics: this.extractRiskMetrics(),
      market_conditions: this.extractMarketConditions(),
      qualitative_factors: this.extractQualitativeFactors(),
      analysis_summary_and_recommendation: this.generateAnalysisSummary(companyInfo),
      metadata: {
        scraped_date: new Date().toISOString(),
        data_source: 'Moneycontrol.com',
        stock_url: window.location.href,
        analysis_type: 'Comprehensive Fundamental & Valuation Analysis',
        disclaimer: 'This analysis is for informational purposes only. Not investment advice.'
      }
    };

    console.log('[HISTORICAL_EXTRACTOR v2.0] Extracted data for:', data.company_info.name);
    return data;
  },

  // Derive stock symbol from company name
  deriveSymbolFromName: function(name) {
    if (!name) return 'UNKNOWN';
    // Take first word, uppercase, remove special chars
    return name.split(/[\s,\.]+/)[0].toUpperCase().replace(/[^A-Z0-9]/g, '');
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
    // Strategy 1: Try h1 with specific classes
    let name = '';
    const h1Selectors = ['h1.pcstname', 'h1.company_name', 'h1.stkhd', 'h1'];
    for (const selector of h1Selectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent.trim()) {
        name = el.textContent.trim();
        break;
      }
    }

    // Strategy 2: Extract sector/industry from multiple patterns
    let sector = 'Unknown', industry = 'Unknown';
    const bodyText = document.body.textContent;

    // Pattern 1: "Sector : X | Industry : Y"
    let sectorMatch = bodyText.match(/Sector\s*:\s*([^||]+?)\s*\|\s*Industry\s*:\s*([^\n]+)/);
    if (sectorMatch) {
      sector = sectorMatch[1].trim();
      industry = sectorMatch[2].trim();
    } else {
      // Pattern 2: Look for sector in breadcrumb or links
      const sectorLinks = document.querySelectorAll('a[href*="/stocks/sector/"], a[href*="/sector/"]');
      if (sectorLinks.length > 0) {
        sector = sectorLinks[0].textContent.trim();
      }
      // Pattern 3: Look for industry separately
      const industryMatch = bodyText.match(/Industry\s*:\s*([^\n|]+)/);
      if (industryMatch) {
        industry = industryMatch[1].trim();
      }
    }

    // Strategy 3: Extract MC Score with multiple approaches
    let stockScore = 0;
    let scoreDesc = '';

    // Approach 1: Look for score badge/element with specific class
    const scoreBadges = document.querySelectorAll('[class*="score"], [class*="rating"], .mcpro-score');
    for (const badge of scoreBadges) {
      const text = badge.textContent;
      const match = text.match(/(\d{1,3})\s*\/\s*100/);
      if (match) {
        stockScore = parseInt(match[1]);
        break;
      }
    }

    // Approach 2: Find score in specific sections
    if (stockScore === 0) {
      const scoreSection = document.querySelector('[class*="mc-score"], [class*="stock-score"]');
      if (scoreSection) {
        const match = scoreSection.textContent.match(/(\d{1,3})\s*\/\s*100/);
        if (match) stockScore = parseInt(match[1]);
      }
    }

    // Approach 3: Search all text for pattern (fallback)
    if (stockScore === 0) {
      const allElements = document.querySelectorAll('span, div, p');
      for (let el of allElements) {
        const text = el.textContent;
        if (text.includes('/100') && text.length < 50) {
          const match = text.match(/(\d{1,3})\s*\/\s*100/);
          if (match && el.children.length < 3) {
            stockScore = parseInt(match[1]);
            break;
          }
        }
      }
    }

    // Extract score description
    const descPatterns = [
      /(?:Stock Score|MC Score|Score)[^\d]*\d+\/100[^\n]*([A-Za-z].*?(?:Stock|Growth|Strength|Value|Quality)[^\n]{10,100})/i,
      /(Average|Strong|Weak|High|Low).*(?:Financial Strength|Growth|Valuation)[^.]*\./i
    ];
    for (const pattern of descPatterns) {
      const descMatch = bodyText.match(pattern);
      if (descMatch) {
        scoreDesc = descMatch[1] || descMatch[0];
        scoreDesc = scoreDesc.trim().slice(0, 150);
        break;
      }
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
  // CURRENT PRICE INFO - Table-based extraction
  // ============================================
  extractCurrentPriceInfo: function() {
    // Helper function to extract value from tables by label
    const getTableValue = (labelToFind) => {
      const tables = document.querySelectorAll('table');
      for (let t = 0; t < tables.length; t++) {
        const rows = tables[t].querySelectorAll('tr');
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].querySelectorAll('td, th');
          if (cells.length >= 2) {
            const label = cells[0].textContent.trim();
            if (label === labelToFind || label.indexOf(labelToFind) === 0) {
              const val = cells[1].textContent.trim().replace(/,/g, '');
              const m = val.match(/([0-9.]+)/);
              return m ? parseFloat(m[1]) : null;
            }
          }
        }
      }
      return null;
    };

    // Try to find the price element - look for large price number
    let currentPrice = 0, change = 0, changePercent = 0;
    const priceElements = document.querySelectorAll('*');
    for (let el of priceElements) {
      const text = el.textContent.trim();
      // Price is typically a number like 817.65
      if (text.match(/^\d{2,5}\.\d{2}$/) && el.children.length === 0) {
        const parent = el.parentElement;
        if (parent && parent.textContent.includes('(')) {
          currentPrice = parseFloat(text);
          // Extract change from parent text like "-2.25(-0.27%)"
          const parentText = parent.textContent;
          const changeMatch = parentText.match(/([-\d.]+)\s*\(([-\d.]+)%\)/);
          if (changeMatch) {
            change = parseFloat(changeMatch[1]);
            changePercent = parseFloat(changeMatch[2]);
          }
          break;
        }
      }
      if (currentPrice > 0) break;
    }

    // Extract from tables
    const high = getTableValue('High') || 0;
    const low = getTableValue('Low') || 0;
    const week52High = getTableValue('52 Week High') || 0;
    const week52Low = getTableValue('52 Week Low') || 0;
    const volume = getTableValue('Volume') || 0;

    return {
      current_price: currentPrice,
      change: change,
      change_percent: changePercent,
      as_of_date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      day_range: { low: low, high: high },
      week_52_range: { low: week52Low, high: week52High },
      volume: volume
    };
  },

  // ============================================
  // KEY METRICS - Table-based extraction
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

    // Helper function to extract value from tables by label
    const getTableValue = (labelToFind) => {
      const tables = document.querySelectorAll('table');
      for (let t = 0; t < tables.length; t++) {
        const rows = tables[t].querySelectorAll('tr');
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].querySelectorAll('td, th');
          if (cells.length >= 2) {
            const label = cells[0].textContent.trim();
            // Match exact label or label that starts with the search term
            if (label === labelToFind || label.indexOf(labelToFind) === 0) {
              const val = cells[1].textContent.trim().replace(/,/g, '');
              const m = val.match(/([0-9.]+)/);
              return m ? parseFloat(m[1]) : null;
            }
          }
        }
      }
      return null;
    };

    // Extract all key metrics from tables
    metrics.market_cap_cr = getTableValue('Mkt Cap') || 0;
    metrics.open = getTableValue('Open') || 0;
    metrics.previous_close = getTableValue('Previous Close') || 0;
    metrics.volume = getTableValue('Volume') || 0;
    metrics.vwap = getTableValue('VWAP') || 0;
    metrics.beta = getTableValue('Beta') || 0;
    metrics.face_value = getTableValue('Face Value') || 0;
    metrics.book_value_per_share = getTableValue('Book Value Per Share') || 0;
    metrics.dividend_yield = getTableValue('Dividend Yield');
    metrics.all_time_high = getTableValue('All Time High') || 0;
    metrics.all_time_low = getTableValue('All Time Low') || 0;
    metrics.avg_volume_20d = getTableValue('20D Avg Volume') || 0;
    metrics.avg_delivery_20d_percent = getTableValue('20D Avg Delivery') || 0;
    metrics.value_lacs = getTableValue('Value (Lacs)') || getTableValue('Value(lacs)') || 0;
    metrics.high = getTableValue('High') || 0;
    metrics.low = getTableValue('Low') || 0;
    metrics.week_52_high = getTableValue('52 Week High') || 0;
    metrics.week_52_low = getTableValue('52 Week Low') || 0;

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
      growth_metrics: {
        revenue_growth_3y_cagr_percent: 0,
        revenue_growth_5y_cagr_percent: 0,
        net_profit_growth_yoy_fy2025_percent: 0
      },
      trend_analysis: 'Insufficient data',
      is_uptrend: false,
      latest_quarter_profit_positive: false
    };

    // Try to parse embedded JSON data from Moneycontrol
    // The JSON is embedded as: [{\"heading\":\"Revenue\",\"data\":[{\"year\":\"2021\",\"value\":\"1075.46\"},...]}]
    try {
      const bodyHtml = document.body.innerHTML;

      // Find all script tags that might contain financial data
      const scripts = document.querySelectorAll('script');
      for (let script of scripts) {
        const scriptContent = script.textContent;

        // Look for the pattern of financial data arrays
        // The data appears as arrays with heading and data properties
        const revenueMatch = scriptContent.match(/"heading"\s*:\s*"Revenue[^[]]+\[{[^\]]+\{[^\]]+\}/g);
        const profitMatch = scriptContent.match(/"heading"\s*:\s*"Net Profit[^[]]+\[{[^\]]+\{[^\]]+\}/g);
        const roeMatch = scriptContent.match(/"heading"\s*:\s*"ROE[^[]+\[{[^\]]+\{[^\]]+\}/g);
        const deMatch = scriptContent.match(/"heading"\s*:\s*"Debt to Equity[^[]+\[{[^\]]+\{[^\]]+\}/g);

        // Parse Revenue data
        if (revenueMatch) {
          for (let matchStr of revenueMatch) {
            try {
              // Extract the JSON portion
              const jsonMatch = matchStr.match(/\[{[^\]]+\{[^\]]+\}/);
              if (jsonMatch) {
                const cleanJson = jsonMatch[0].replace(/\\}/g, '}').replace(/\\{/g, '{').replace(/\\"/g, '"');
                const data = JSON.parse(cleanJson);

                if (data.heading && data.data) {
                  for (let item of data.data) {
                    if (item.year && item.value !== undefined) {
                      const year = 'fy' + item.year;
                      revenueEarnings.annual_revenue_crores[year] = parseFloat(item.value) || 0;
                    }
                  }
                }
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }

        // Parse Net Profit data
        if (profitMatch) {
          for (let matchStr of profitMatch) {
            try {
              const jsonMatch = matchStr.match(/\[{[^\]]+\{[^\]]+\}/);
              if (jsonMatch) {
                const cleanJson = jsonMatch[0].replace(/\\}/g, '}').replace(/\\{/g, '{').replace(/\\"/g, '"');
                const data = JSON.parse(cleanJson);

                if (data.heading && data.data) {
                  for (let item of data.data) {
                    if (item.year && item.value !== undefined) {
                      const year = 'fy' + item.year;
                      revenueEarnings.annual_net_profit_crores[year] = parseFloat(item.value) || 0;
                    }
                  }
                }
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }

        // Parse ROE data
        if (roeMatch) {
          for (let matchStr of roeMatch) {
            try {
              const jsonMatch = matchStr.match(/\[{[^\]]+\{[^\]]+\}/);
              if (jsonMatch) {
                const cleanJson = jsonMatch[0].replace(/\\}/g, '}').replace(/\\{/g, '{').replace(/\\"/g, '"');
                const data = JSON.parse(cleanJson);

                if (data.heading && data.data) {
                  for (let item of data.data) {
                    if (item.year && item.value !== undefined) {
                      const year = 'fy' + item.year;
                      if (!revenueEarnings.return_on_equity_roe) {
                        revenueEarnings.return_on_equity_roe = {};
                      }
                      revenueEarnings.return_on_equity_roe[year] = {
                        fy2025_percent: parseFloat(item.value) || 0
                      };
                    }
                  }
                }
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }

        // Parse Debt to Equity data
        if (deMatch) {
          for (let matchStr of deMatch) {
            try {
              const jsonMatch = matchStr.match(/\[{[^\]]+\{[^\]]+\}/);
              if (jsonMatch) {
                const cleanJson = jsonMatch[0].replace(/\\}/g, '}').replace(/\\{/g, '{').replace(/\\"/g, '"');
                const data = JSON.parse(cleanJson);

                if (data.heading && data.data) {
                  for (let item of data.data) {
                    if (item.year && item.value !== undefined) {
                      const year = 'fy' + item.year;
                      if (!revenueEarnings.debt_to_equity_ratio) {
                        revenueEarnings.debt_to_equity_ratio = {};
                      }
                      revenueEarnings.debt_to_equity_ratio[year] = parseFloat(item.value) || 0;
                    }
                  }
                }
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (e) {
      console.log('[HISTORICAL_EXTRACTOR] Error finding financial data:', e.message);
    }

    // Calculate growth metrics if we have data
    const revYears = Object.keys(revenueEarnings.annual_revenue_crores).sort();
    if (revYears.length >= 2) {
      const latestRev = revenueEarnings.annual_revenue_crores[revYears[revYears.length - 1]] || 0;
      const prevRev = revenueEarnings.annual_revenue_crores[revYears[revYears.length - 2]] || 0;
      if (prevRev > 0) {
        revenueEarnings.growth_metrics.revenue_growth_yoy_fy2025_percent =
          ((latestRev - prevRev) / prevRev * 100).toFixed(2);
      }
    }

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
  // VALUATION METRICS - Table-based extraction
  // ============================================
  extractValuationMetrics: function() {
    // Helper function to extract value from tables by label
    const getTableValue = (labelToFind) => {
      const tables = document.querySelectorAll('table');
      for (let t = 0; t < tables.length; t++) {
        const rows = tables[t].querySelectorAll('tr');
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].querySelectorAll('td, th');
          if (cells.length >= 2) {
            const label = cells[0].textContent.trim();
            if (label === labelToFind || label.indexOf(labelToFind) === 0) {
              const val = cells[1].textContent.trim().replace(/,/g, '');
              const m = val.match(/([0-9.]+)/);
              return m ? parseFloat(m[1]) : null;
            }
          }
        }
      }
      return null;
    };

    const pe = getTableValue('TTM PE') || this.extractFromRatiosTable('P/E') || 0;
    const sectorPE = getTableValue('Sector PE') || 0;
    const pb = getTableValue('P/B') || 0;
    const eps = getTableValue('TTM EPS') || 0;
    const evEbitda = this.extractFromRatiosTable('EV/EBITDA') || 0;

    return {
      pe_ratio_price_to_earnings: {
        current_fy2025: pe,
        ttm: pe,
        sector_average: sectorPE,
        assessment: pe > sectorPE * 1.5 ? 'Very High - Trading at premium' :
                   pe > sectorPE ? 'High - Above sector average' :
                   'Reasonable'
      },
      ps_ratio_price_to_sales: {
        fy2025: 0,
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
      ttm_eps: eps,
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
        '1_week_percent': 0,
        '1_month_percent': 0,
        'ytd_percent': 0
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
    const swot = this.extractSWOTAnalysis();

    return {
      management_quality: {
        assessment: 'To be independently verified',
        note: 'Check management track record, corporate governance ratings'
      },
      competitive_advantage: {
        strengths: swot.strengths.slice(0, 3),
        moat_analysis: swot.strengths.length > 0 ?
          'Some competitive advantages identified' :
          'Requires detailed industry analysis'
      },
      swot_analysis: swot
    };
  },

  // ============================================
  // ANALYST DATA
  // ============================================
  extractAnalystData: function() {
    const bodyText = document.body.textContent;

    let recommendations = {
      buy_percent: 0,
      outperform_percent: 0,
      hold_percent: 0,
      underperform_percent: 0,
      sell_percent: 0,
      total_analysts: 0
    };

    // Strategy 1: Look for specific analyst recommendation sections
    const forecastSections = document.querySelectorAll('[class*="forecast"], [class*="analyst"], [class*="recommendation"], [class*="consensus"]');

    for (let section of forecastSections) {
      const text = section.textContent;

      const buyMatch = text.match(/Buy[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const outperformMatch = text.match(/Outperform[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const holdMatch = text.match(/Hold[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const underperformMatch = text.match(/Underperform[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const sellMatch = text.match(/Sell[:\s]*(\d+(?:\.\d+)?)\s*%/i);
      const totalMatch = text.match(/(\d+)\s*(?:Analysts?|Recommendations?)/i);

      if (buyMatch) recommendations.buy_percent = parseFloat(buyMatch[1]);
      if (outperformMatch) recommendations.outperform_percent = parseFloat(outperformMatch[1]);
      if (holdMatch) recommendations.hold_percent = parseFloat(holdMatch[1]);
      if (underperformMatch) recommendations.underperform_percent = parseFloat(underperformMatch[1]);
      if (sellMatch) recommendations.sell_percent = parseFloat(sellMatch[1]);
      if (totalMatch) recommendations.total_analysts = parseInt(totalMatch[1]);
    }

    // Strategy 2: Parse from full page text if section not found
    if (recommendations.buy_percent === 0) {
      const patterns = [
        /Buy\s*[:\|]?\s*(\d+)%/gi,
        /(\d+)%\s*Buy/gi
      ];
      for (const pattern of patterns) {
        const match = bodyText.match(pattern);
        if (match) {
          const numMatch = match[0].match(/(\d+)/);
          if (numMatch) {
            recommendations.buy_percent = parseInt(numMatch[1]);
            break;
          }
        }
      }
    }

    // Extract price targets
    let priceTargets = {
      mean_target: 0,
      high_target: 0,
      low_target: 0,
      upside_from_current_percent: '0'
    };

    // Look for target price patterns
    const targetPatterns = [
      /Target\s*(?:Price|High)\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/gi,
      /High\s*Target\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/gi,
      /Mean\s*Target\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/gi,
      /Low\s*Target\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/gi
    ];

    const highMatch = bodyText.match(/High\s*(?:Target|Price)\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/i);
    const meanMatch = bodyText.match(/(?:Mean|Average|Median)\s*(?:Target|Price)\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/i);
    const lowMatch = bodyText.match(/Low\s*(?:Target|Price)\s*[:\s]*(?:Rs\.?|INR)?\s*([\d,]+(?:\.\d+)?)/i);

    if (highMatch) priceTargets.high_target = parseFloat(highMatch[1].replace(/,/g, ''));
    if (meanMatch) priceTargets.mean_target = parseFloat(meanMatch[1].replace(/,/g, ''));
    if (lowMatch) priceTargets.low_target = parseFloat(lowMatch[1].replace(/,/g, ''));

    // Calculate upside if we have mean target and current price
    const currentPrice = this.extractCurrentPrice();
    if (priceTargets.mean_target > 0 && currentPrice > 0) {
      const upside = ((priceTargets.mean_target - currentPrice) / currentPrice * 100).toFixed(2);
      priceTargets.upside_from_current_percent = upside;
    }

    // Determine consensus
    const totalPositive = recommendations.buy_percent + recommendations.outperform_percent;
    let consensus = 'Mixed';
    if (totalPositive >= 80) consensus = 'Strong Buy - ' + totalPositive + '% positive ratings';
    else if (totalPositive >= 60) consensus = 'Buy - Majority positive';
    else if (recommendations.hold_percent >= 50) consensus = 'Hold - Neutral outlook';
    else if (recommendations.sell_percent >= 30) consensus = 'Caution - Significant sell ratings';

    return {
      recommendations: recommendations,
      price_targets: priceTargets,
      consensus: consensus
    };
  },

  // Helper to extract just current price
  extractCurrentPrice: function() {
    const priceElements = document.querySelectorAll('[class*="price"], [class*="bseprice"], [class*="nseprice"]');
    for (const el of priceElements) {
      const text = el.textContent.trim();
      if (text.match(/^\d{2,5}\.\d{2}$/)) {
        return parseFloat(text);
      }
    }
    return 0;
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
  },

  // ============================================
  // GENERATE ANALYSIS SUMMARY
  // ============================================
  generateAnalysisSummary: function(companyInfo) {
    // This creates a high-level assessment based on extracted data
    const score = companyInfo.stock_score || 0;

    // Determine scores based on MC Score ranges
    let fundamentalScore = '5/10';
    let valuationScore = '5/10';
    let growthScore = '5/10';

    if (score >= 70) {
      fundamentalScore = '8/10 - Strong fundamentals';
      growthScore = '8/10 - Good growth trajectory';
    } else if (score >= 50) {
      fundamentalScore = '6/10 - Moderate fundamentals';
      growthScore = '6/10 - Average growth';
    } else {
      fundamentalScore = '4/10 - Weak fundamentals';
      growthScore = '4/10 - Limited growth';
    }

    return {
      fundamental_score: fundamentalScore,
      valuation_score: valuationScore,
      growth_score: growthScore,
      overall_assessment: {
        rating: score >= 70 ? 'Positive outlook' :
                score >= 50 ? 'Neutral - Mixed signals' :
                'Caution advised',
        reasoning: [
          'Analysis based on MC Score of ' + score + '/100',
          'Detailed metrics extracted from Moneycontrol'
        ],
        suitable_for: score >= 60 ?
          ['Growth investors', 'Long-term investors'] :
          ['Conservative investors should exercise caution'],
        not_suitable_for: score < 50 ?
          ['Risk-averse investors', 'Short-term traders'] :
          []
      },
      action_plan: {
        immediate: score >= 60 ? 'Monitor for entry opportunities' : 'Research further before investing',
        short_term: 'Watch technical indicators for trend confirmation',
        long_term: 'Review quarterly results and management commentary'
      }
    };
  },

  // ============================================
  // EXTRACT SWOT ANALYSIS
  // ============================================
  extractSWOTAnalysis: function() {
    const swot = {
      strengths: [],
      weaknesses: [],
      opportunities: [],
      threats: []
    };

    // Look for "Know Before You Invest" or SWOT sections
    const swotSections = document.querySelectorAll('[class*="swot"], [class*="know-before"], [class*="key-points"], [class*="brd_points"]');

    for (const section of swotSections) {
      const text = section.textContent;

      // Look for strength indicators
      if (text.match(/Strength|Positive|Pro|Growth|Zero Debt|Debt Free|Improving|Rising/i)) {
        const items = this.extractBulletPoints(section, 'strength');
        swot.strengths = swot.strengths.concat(items);
      }

      // Look for weakness indicators
      if (text.match(/Weakness|Negative|Con|Concern|Risk|High PE|Declining|Falling/i)) {
        const items = this.extractBulletPoints(section, 'weakness');
        swot.weaknesses = swot.weaknesses.concat(items);
      }
    }

    // Also try to extract from full page text
    const bodyText = document.body.textContent;

    // Common strength patterns
    const strengthPatterns = [
      /Zero Debt[^.]*\./gi,
      /Debt Free[^.]*\./gi,
      /Growth Goose[^.]*\./gi,
      /Improving ROE[^.]*\./gi,
      /Rising Profits[^.]*\./gi
    ];

    for (const pattern of strengthPatterns) {
      const matches = bodyText.match(pattern);
      if (matches) {
        swot.strengths = swot.strengths.concat(matches.map(m => m.trim().slice(0, 100)));
      }
    }

    // Common weakness patterns
    const weaknessPatterns = [
      /High PE[^.]*\./gi,
      /Declining Sales[^.]*\./gi,
      /Promoter Pledge[^.]*\./gi,
      /High Volatility[^.]*\./gi
    ];

    for (const pattern of weaknessPatterns) {
      const matches = bodyText.match(pattern);
      if (matches) {
        swot.weaknesses = swot.weaknesses.concat(matches.map(m => m.trim().slice(0, 100)));
      }
    }

    // Deduplicate
    swot.strengths = [...new Set(swot.strengths)].slice(0, 6);
    swot.weaknesses = [...new Set(swot.weaknesses)].slice(0, 6);

    return swot;
  },

  extractBulletPoints: function(section, type) {
    const items = [];
    const listItems = section.querySelectorAll('li, .point, .item');

    for (const li of listItems) {
      const text = li.textContent.trim();
      if (text.length > 10 && text.length < 200) {
        items.push(text);
      }
    }

    return items.slice(0, 5);
  }
};

console.log('[HISTORICAL_EXTRACTOR v2.0] Loaded');
