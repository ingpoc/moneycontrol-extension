// ============================================
// ADVISOR UI - Investment Advisor Tab v2.0
// ============================================
// Provides BUY opportunities, portfolio actions, diversification analysis

var ADVISOR_UI = (function() {

  // State
  var buyOpportunities = [];
  var portfolioActions = [];

  // ============================================
  // INITIALIZATION
  // ============================================

  function init() {
    setupEventHandlers();
    loadState();
  }

  function setupEventHandlers() {
    document.getElementById('refreshAdvisorBtn').addEventListener('click', refreshAdvisor);
  }

  function loadState() {
    chrome.storage.local.get(['buyOpportunities', 'portfolioActions'], function(result) {
      if (result.buyOpportunities) {
        buyOpportunities = result.buyOpportunities;
        renderBuyOpportunities();
      }
      if (result.portfolioActions) {
        portfolioActions = result.portfolioActions;
        renderPortfolioActions();
      }
    });
  }

  function saveState() {
    chrome.storage.local.set({
      buyOpportunities: buyOpportunities,
      portfolioActions: portfolioActions
    });
  }

  // ============================================
  // REFRESH ADVISOR
  // ============================================

  function refreshAdvisor() {
    console.log('[ADVISOR_UI] Refreshing advisor data...');

    // Get portfolio from PORTFOLIO_UI
    var portfolio = window.PORTFOLIO_UI && window.PORTFOLIO_UI.getPortfolioData ?
      window.PORTFOLIO_UI.getPortfolioData() : [];

    // Get scanner results from window.scanData
    var scannerResults = window.scanData || {};

    if (portfolio.length === 0) {
      showEmptyState('Upload portfolio to see recommendations');
      return;
    }

    // Priority 1: Try JSON-based buy opportunities
    if (window.PORTFOLIO_UI && window.PORTFOLIO_UI.generateBuyOpportunities) {
      console.log('[ADVISOR_UI] Using JSON-based buy opportunities...');

      PORTFOLIO_UI.generateBuyOpportunities().then(function(jsonOpportunities) {
        if (jsonOpportunities.length > 0) {
          console.log('[ADVISOR_UI] Found ' + jsonOpportunities.length + ' JSON-based opportunities');
          PORTFOLIO_UI.renderBuyOpportunities(jsonOpportunities);
        } else {
          // Fall back to scanner-based opportunities
          console.log('[ADVISOR_UI] No JSON opportunities, using scanner-based...');
          refreshFromScanner(portfolio, scannerResults);
        }
      }).catch(function(err) {
        console.error('[ADVISOR_UI] JSON opportunities error:', err);
        refreshFromScanner(portfolio, scannerResults);
      });

      // Also run scanner-based analysis for portfolio actions
      if (window.OPPORTUNITY_SCANNER) {
        var analysis = window.OPPORTUNITY_SCANNER.analyzePortfolio(portfolio, scannerResults);

        portfolioActions = {
          addPositions: analysis.addPositions || [],
          reducePositions: analysis.reducePositions || [],
          exitCandidates: analysis.exitCandidates || []
        };

        saveState();
        renderPortfolioActions();
        renderDiversificationAlerts(analysis.diversificationAlerts || []);
      }
    } else {
      // Fall back to original scanner-based approach
      refreshFromScanner(portfolio, scannerResults);
    }
  }

  function refreshFromScanner(portfolio, scannerResults) {
    // Use OPPORTUNITY_SCANNER to analyze
    if (window.OPPORTUNITY_SCANNER) {
      var analysis = window.OPPORTUNITY_SCANNER.analyzePortfolio(portfolio, scannerResults);

      buyOpportunities = analysis.buyOpportunities || [];
      portfolioActions = {
        addPositions: analysis.addPositions || [],
        reducePositions: analysis.reducePositions || [],
        exitCandidates: analysis.exitCandidates || []
      };

      // Update position sizes with portfolio value
      var portfolioValue = portfolio.reduce(function(sum, h) { return sum + (h.curValue || 0); }, 0);
      buyOpportunities = window.OPPORTUNITY_SCANNER.updatePositionSizes(buyOpportunities, portfolioValue);

      saveState();
      renderBuyOpportunities();
      renderPortfolioActions();
      renderDiversificationAlerts(analysis.diversificationAlerts || []);

      console.log('[ADVISOR_UI] Found ' + buyOpportunities.length + ' scanner-based buy opportunities');
    } else {
      console.error('[ADVISOR_UI] OPPORTUNITY_SCANNER not loaded');
    }
  }

  // ============================================
  // RENDER BUY OPPORTUNITIES
  // ============================================

  function renderBuyOpportunities() {
    var container = document.getElementById('buyOpportunitiesList');

    if (!buyOpportunities || buyOpportunities.length === 0) {
      container.innerHTML = '<div class="empty">Scan stocks to see buy opportunities</div>';
      return;
    }

    container.innerHTML = '';
    buyOpportunities.forEach(function(opp) {
      var item = createOpportunityCard(opp);
      container.appendChild(item);
    });
  }

  function createOpportunityCard(opp) {
    var item = document.createElement('div');
    item.className = 'opportunity-card';

    var actionClass = opp.action.replace(/\s+/g, '_');
    var composite = opp.compositeScore || 0;
    var scoreClass = composite >= 80 ? 'score-excellent' : composite >= 70 ? 'score-good' : 'score-fair';

    var upsideHtml = '';
    if (opp.upside && opp.upside.value !== 'N/A') {
      var upsideValue = parseFloat(opp.upside.value);
      var upsideClass = upsideValue >= 20 ? 'upside-high' : upsideValue >= 10 ? 'upside-medium' : 'upside-low';
      upsideHtml = '<span class="upside-badge ' + upsideClass + '">↑' + opp.upside.value + '%</span>';
    }

    var positionHtml = '';
    if (opp.positionSize) {
      positionHtml = '<span class="position-size">' + opp.positionSize.targetAllocationPct + '%</span>';
    }

    var mcScore = (opp.mcPro && opp.mcPro.mcScore) || 0;
    var mcScoreClass = mcScore >= 70 ? 'mc-high' : mcScore >= 50 ? 'mc-medium' : 'mc-low';

    var piotroski = (opp.mcPro && opp.mcPro.piotroskiScore) || 0;

    item.innerHTML =
      '<div class="opportunity-header">' +
        '<span class="opportunity-name">' + opp.name + '</span>' +
        '<span class="action-badge ' + actionClass + '">' + opp.action + '</span>' +
      '</div>' +
      '<div class="opportunity-meta">' +
        '<span class="composite-badge ' + scoreClass + '">' + composite + '/100</span>' +
        '<span class="mc-score-inline ' + mcScoreClass + '">MC:' + mcScore + '</span>' +
        (piotroski >= 5 ? '<span class="piotroski-badge">P:' + piotroski + '</span>' : '') +
        upsideHtml +
        positionHtml +
      '</div>' +
      '<div class="opportunity-reason">' + opp.reasoning + '</div>' +
      (opp.positionSize && !opp.positionSize.needsPortfolioValue ?
        '<div class="opportunity-position">' +
          'Target: ₹' + parseInt(opp.positionSize.targetAmount).toLocaleString('en-IN') +
          ' (~' + opp.positionSize.sharesToBuy + ' shares)' +
        '</div>' : '');

    return item;
  }

  // ============================================
  // RENDER PORTFOLIO ACTIONS
  // ============================================

  function renderPortfolioActions() {
    var container = document.getElementById('portfolioActionsList');

    var allActions = [];
    if (portfolioActions.addPositions) allActions = allActions.concat(portfolioActions.addPositions);
    if (portfolioActions.reducePositions) allActions = allActions.concat(portfolioActions.reducePositions);
    if (portfolioActions.exitCandidates) allActions = allActions.concat(portfolioActions.exitCandidates);

    if (allActions.length === 0) {
      container.innerHTML = '<div class="empty">No portfolio actions needed</div>';
      return;
    }

    container.innerHTML = '';
    allActions.forEach(function(action) {
      var item = createActionCard(action);
      container.appendChild(item);
    });
  }

  function createActionCard(action) {
    var item = document.createElement('div');
    item.className = 'action-card action-' + action.action.toLowerCase();

    var pnlClass = action.pnl >= 0 ? 'positive' : 'negative';
    var pnlSign = action.pnl >= 0 ? '+' : '';

    item.innerHTML =
      '<div class="action-header">' +
        '<span class="action-name">' + action.instrument + '</span>' +
        '<span class="action-badge ' + action.action + '">' + action.action + '</span>' +
      '</div>' +
      '<div class="action-details">' +
        (action.currentWeight ? '<span>Current: ' + action.currentWeight + '%</span>' : '') +
        (action.suggestedWeight ? '<span>Suggested: ' + action.suggestedWeight + '</span>' : '') +
        (action.currentValue ? '<span>Value: ₹' + parseInt(action.currentValue).toLocaleString('en-IN') + '</span>' : '') +
        (action.pnl !== undefined ? '<span class="' + pnlClass + '">P&L: ' + pnlSign + '₹' + parseInt(action.pnl).toLocaleString('en-IN') + '</span>' : '') +
      '</div>' +
      (action.reason ? '<div class="action-reason">' + action.reason + '</div>' : '');

    return item;
  }

  // ============================================
  // RENDER DIVERSIFICATION ALERTS
  // ============================================

  function renderDiversificationAlerts(alerts) {
    var container = document.getElementById('diversificationAlerts');

    if (!alerts || alerts.length === 0) {
      container.innerHTML = '<div class="empty">Portfolio is well-diversified</div>';
      return;
    }

    container.innerHTML = '';
    alerts.forEach(function(alert) {
      var item = createAlertCard(alert);
      container.appendChild(item);
    });
  }

  function createAlertCard(alert) {
    var item = document.createElement('div');
    item.className = 'alert-card alert-' + alert.severity.toLowerCase();

    item.innerHTML =
      '<div class="alert-header">' +
        '<span class="alert-type">' + alert.type.replace(/_/g, ' ') + '</span>' +
        '<span class="alert-severity">' + alert.severity + '</span>' +
      '</div>' +
      '<div class="alert-message">' + alert.message + '</div>';

    return item;
  }

  function showEmptyState(message) {
    var containers = [
      document.getElementById('buyOpportunitiesList'),
      document.getElementById('portfolioActionsList'),
      document.getElementById('diversificationAlerts')
    ];

    containers.forEach(function(container) {
      if (container) {
        container.innerHTML = '<div class="empty">' + message + '</div>';
      }
    });
  }

  // ============================================
  // PUBLIC API
  // ============================================

  return {
    init: init,
    refreshAdvisor: refreshAdvisor,
    renderBuyOpportunities: renderBuyOpportunities,
    renderPortfolioActions: renderPortfolioActions,
    renderDiversificationAlerts: renderDiversificationAlerts,
    getBuyOpportunities: function() { return buyOpportunities; },
    getPortfolioActions: function() { return portfolioActions; }
  };

})();

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', ADVISOR_UI.init);
} else {
  ADVISOR_UI.init();
}

console.log('[ADVISOR_UI v2.0] Loaded');
