#!/usr/bin/env bash
set -euo pipefail

# Usage: LD_API_TOKEN=api-xxx PROJECT_KEY=your-project ./scripts/create-flags.sh
# Optional: ENVIRONMENT_KEY=your-env (defaults to "test")

LD_BASE="${LD_BASE_URL:-https://app.launchdarkly.com}"
API_TOKEN="${LD_API_TOKEN:?Set LD_API_TOKEN to your LaunchDarkly API access token}"
PROJECT="${PROJECT_KEY:?Set PROJECT_KEY to your LaunchDarkly project key}"
ENV_KEY="${ENVIRONMENT_KEY:-test}"

API="$LD_BASE/api/v2"
AUTH="Authorization: $API_TOKEN"
CT="Content-Type: application/json"

# curl wrapper: retries on HTTP 429 (rate limit) with backoff, prints the
# final status code. Usage: ld_request <curl args...>
ld_request() {
  local attempt code
  for attempt in 1 2 3 4 5 6; do
    code=$(curl -s -o /dev/null -w "%{http_code}" "$@")
    if [ "$code" != "429" ]; then
      echo "  -> $code"
      sleep "${LD_PACE_SECONDS:-1}"   # stay under the API rate limit
      return 0
    fi
    echo "  -> 429 (rate limited), retrying in $((attempt * 2))s..."
    sleep $((attempt * 2))
  done
  echo "  -> 429 (gave up after $attempt attempts)"
  return 1
}

# $5 (optional) = clientSideAvailability.usingEnvironmentId; pass false for
# server-only flags so the browser SDK can never see them.
create_boolean_flag() {
  local key="$1" name="$2" desc="$3" tags="$4" client_side="${5:-true}"
  echo "Creating boolean flag: $key (client-side: $client_side)"
  ld_request \
    -X POST "$API/flags/$PROJECT" \
    -H "$AUTH" -H "$CT" \
    -d "{
      \"key\": \"$key\",
      \"name\": \"$name\",
      \"description\": \"$desc\",
      \"tags\": [$tags],
      \"variations\": [
        {\"value\": true, \"name\": \"Enabled\"},
        {\"value\": false, \"name\": \"Disabled\"}
      ],
      \"defaults\": {\"onVariation\": 0, \"offVariation\": 1},
      \"clientSideAvailability\": {
        \"usingMobileKey\": false,
        \"usingEnvironmentId\": $client_side
      }
    }"
  sleep "${PACE:-0}"
}

create_string_flag() {
  local key="$1" name="$2" desc="$3" variations="$4" tags="$5"
  echo "Creating string flag: $key"
  ld_request \
    -X POST "$API/flags/$PROJECT" \
    -H "$AUTH" -H "$CT" \
    -d "{
      \"key\": \"$key\",
      \"name\": \"$name\",
      \"description\": \"$desc\",
      \"tags\": [$tags],
      \"variations\": $variations,
      \"defaults\": {\"onVariation\": 0, \"offVariation\": 0},
      \"clientSideAvailability\": {
        \"usingMobileKey\": false,
        \"usingEnvironmentId\": true
      }
    }"
  sleep "${PACE:-0}"
}

# Generic creator for JSON / number / string multivariate flags.
# $4 is a JSON array of {"value":..., "name":...} variations (any JSON type).
create_multivariate_flag() {
  local key="$1" name="$2" desc="$3" variations="$4" tags="$5" client_side="${6:-true}"
  echo "Creating multivariate flag: $key"
  ld_request \
    -X POST "$API/flags/$PROJECT" \
    -H "$AUTH" -H "$CT" \
    -d "{
      \"key\": \"$key\",
      \"name\": \"$name\",
      \"description\": \"$desc\",
      \"tags\": [$tags],
      \"variations\": $variations,
      \"defaults\": {\"onVariation\": 0, \"offVariation\": 0},
      \"clientSideAvailability\": {
        \"usingMobileKey\": false,
        \"usingEnvironmentId\": $client_side
      }
    }"
  sleep "${PACE:-0}"
}

toggle_flag_on() {
  local key="$1"
  echo "  Toggling ON: $key"
  ld_request \
    -X PATCH "$API/flags/$PROJECT/$key" \
    -H "$AUTH" -H "$CT" \
    -H "Content-Type: application/json; domain-model=launchdarkly.semanticpatch" \
    -d "{
      \"environmentKey\": \"$ENV_KEY\",
      \"instructions\": [{\"kind\": \"turnFlagOn\"}]
    }"
  sleep "${PACE:-0}"
}

echo "=== Creating flags in project '$PROJECT' at $LD_BASE ==="
echo ""

# --- Boolean flags ---
create_boolean_flag "acctOpn.step4.enabled" \
  "Account Opening Step 4" \
  "Gates step 4 of the new account opening flow" \
  '"account-opening"'

create_boolean_flag "acctOpn.v2.enabled" \
  "Account Opening v2" \
  "Master toggle for account opening v2" \
  '"account-opening"'

create_boolean_flag "acctFund.guard.v2" \
  "Account Funding Guard" \
  "Account funding guard toggle" \
  '"account-funding"'

create_boolean_flag "sec.kyc.gate" \
  "KYC Verification Gate" \
  "KYC verification gate — evaluate server-side only" \
  '"security", "server-only"' \
  false

create_boolean_flag "sec.nppi.access" \
  "NPPI Data Access" \
  "NPPI data access control — evaluate server-side only" \
  '"security", "server-only"' \
  false

create_boolean_flag "sec.fundingSrc.enabled" \
  "Funding Source Enabled" \
  "Funding source access toggle — evaluate server-side only" \
  '"security", "server-only"' \
  false

create_boolean_flag "rel.dashboard.v3" \
  "Dashboard v3 Redesign" \
  "Dashboard v3 redesign — currently in rollout" \
  '"release"'

create_boolean_flag "rel.portfolio.redesign" \
  "Portfolio Redesign" \
  "Portfolio redesign for remote MFE" \
  '"release"'

# --- String / experiment flags ---
create_string_flag "exp.checkout.variant" \
  "Checkout Experiment" \
  "Checkout flow A/B/C experiment" \
  '[{"value":"control","name":"Control"},{"value":"streamlined","name":"Streamlined"},{"value":"one-click","name":"One-Click"}]' \
  '"experiment"'

create_string_flag "exp.onboarding.flow" \
  "Onboarding Flow Experiment" \
  "Onboarding experience experiment" \
  '[{"value":"default","name":"Default"},{"value":"guided","name":"Guided"},{"value":"minimal","name":"Minimal"}]' \
  '"experiment"'

# --- Configuration flags (JSON / number / string multivariate) ---
create_multivariate_flag "cfg.dashboard.layout" \
  "Dashboard Layout" \
  "JSON config: layout, density and the widget set the dashboard renders" \
  '[
    {"value":{"layout":"compact","density":"compact","widgets":["balances","transactions"]},"name":"Compact"},
    {"value":{"layout":"expanded","density":"comfortable","widgets":["balances","performance","alerts","transactions"]},"name":"Expanded"},
    {"value":{"layout":"admin","density":"comfortable","widgets":["balances","performance","alerts","transactions","audit"]},"name":"Admin console"}
  ]' \
  '"config", "multivariate"'

create_multivariate_flag "lim.trade.maxOrderSize" \
  "Max Order Size" \
  "Numeric limit: maximum per-order notional in USD" \
  '[{"value":5000,"name":"Standard $5k"},{"value":25000,"name":"Retirement $25k"},{"value":100000,"name":"Admin $100k"}]' \
  '"config", "multivariate", "limits"'

create_multivariate_flag "ui.disclosure.variant" \
  "Regulatory Disclosure Variant" \
  "Which regulatory disclosure copy to show, by location.region" \
  '[{"value":"standard","name":"Standard"},{"value":"ca-privacy","name":"California CCPA"},{"value":"il-fiduciary","name":"Illinois fiduciary"}]' \
  '"config", "multivariate", "regulatory"'

echo ""
echo "=== Done! ==="
echo ""
echo "Flags created (409 = already existed). Next, create segments and targeting rules:"
echo "  LD_API_TOKEN=... PROJECT_KEY=$PROJECT ENVIRONMENT_KEY=$ENV_KEY ./scripts/setup-targeting.sh"
