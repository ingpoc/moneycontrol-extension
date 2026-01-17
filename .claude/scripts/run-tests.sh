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
echo "1. Load extension in chrome://extensions/"
echo "2. Enable Developer Mode"
echo "3. Click 'Load unpacked' and select this directory"
echo "4. Navigate to moneycontrol.com/stock-scanner pages"
echo "5. Test scanning functionality"
echo "6. Verify popup UI works correctly"
echo ""
echo "See FEAT-009 in feature-list.json for test checklist"
echo ""
echo "✅ Manual testing required"
exit 0
