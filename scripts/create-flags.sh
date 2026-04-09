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

create_boolean_flag() {
  local key="$1" name="$2" desc="$3" tags="$4"
  echo "Creating boolean flag: $key"
  curl -s -o /dev/null -w "  -> %{http_code}\n" \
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
        \"usingEnvironmentId\": true
      }
    }"
}

create_string_flag() {
  local key="$1" name="$2" desc="$3" variations="$4" tags="$5"
  echo "Creating string flag: $key"
  curl -s -o /dev/null -w "  -> %{http_code}\n" \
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
}

toggle_flag_on() {
  local key="$1"
  echo "  Toggling ON: $key"
  curl -s -o /dev/null -w "  -> %{http_code}\n" \
    -X PATCH "$API/flags/$PROJECT/$key" \
    -H "$AUTH" -H "$CT" \
    -H "Content-Type: application/json; domain-model=launchdarkly.semanticpatch" \
    -d "{
      \"environmentKey\": \"$ENV_KEY\",
      \"instructions\": [{\"kind\": \"turnFlagOn\"}]
    }"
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
  '"security", "server-only"'

create_boolean_flag "sec.nppi.access" \
  "NPPI Data Access" \
  "NPPI data access control — evaluate server-side only" \
  '"security", "server-only"'

create_boolean_flag "sec.fundingSrc.enabled" \
  "Funding Source Enabled" \
  "Funding source access toggle — evaluate server-side only" \
  '"security", "server-only"'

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

echo ""
echo "=== Toggling demo flags ON in environment '$ENV_KEY' ==="
echo ""

toggle_flag_on "rel.dashboard.v3"
toggle_flag_on "rel.portfolio.redesign"
toggle_flag_on "sec.kyc.gate"
toggle_flag_on "sec.nppi.access"

echo ""
echo "=== Done! ==="
echo ""
echo "Flags created. Visit $LD_BASE to configure targeting rules:"
echo "  - sec.kyc.gate: target user.role == 'admin' -> true"
echo "  - sec.nppi.access: target account.type == 'brokerage' -> true"
echo "  - rel.dashboard.v3: set up a 25% percentage rollout"
echo "  - exp.checkout.variant: create an experiment with 3 variations"
echo "  - acctOpn.v2.enabled: set as prerequisite for acctOpn.step4.enabled"
