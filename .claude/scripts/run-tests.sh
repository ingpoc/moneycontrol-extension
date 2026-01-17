#!/bin/bash
# run-tests.sh for Chrome Extension
#
# Purpose: Run project tests
#
# For Chrome extensions:
# - Manual testing in Chrome
# - No automated test runner
#
# Exit codes:
#   0 = tests pass / manual testing needed
#   1 = tests fail

set -e

echo "=== Chrome Extension Tests ==="
echo ""
echo "⚠ Chrome extensions require manual testing in Chrome:"
echo ""
echo "Loading the extension:"
echo "1. Open chrome://extensions/"
echo "2. Enable 'Developer mode' (top right toggle)"
echo "3. Click 'Load unpacked'"
echo "4. Select this project directory"
echo ""
echo "Test Checklist (FEAT-009):"
echo "☐ Extension loads without errors"
echo "☐ Popup opens correctly when clicking extension icon"
echo "☐ Content scripts inject on moneycontrol scanner pages"
echo "☐ Scan functionality works on profit growth scanner"
echo "☐ Scan functionality works on sales growth scanner"
echo "☐ Data persists across popup closes"
echo ""
echo "Test URLs:"
echo "  Profit Growth: https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-profit-growth-higher-than-/CID9-SID519/"
echo "  Sales Growth: https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/quarterly-sales-growth-higher-than-/CID9-SID520/"
echo "  Triple Dhamaka: https://www.moneycontrol.com/stock-scanner/fundamental/mc-curated-scans/triple-dhamaka/CID1-SID434/"
echo "  Increasing NPM: https://www.moneycontrol.com/stock-scanner/fundamental/results-scanners/increasing-net-profit-margins/CID9-SID521/"
echo ""
echo "✅ Manual testing required"
exit 0
