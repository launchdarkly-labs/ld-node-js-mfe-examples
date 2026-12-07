#!/usr/bin/env bash
set -euo pipefail

# Creates the demo segments and configures targeting rules, individual
# targets, prerequisites and percentage rollouts for every demo flag.
#
# Usage:
#   LD_API_TOKEN=api-xxx PROJECT_KEY=your-project ENVIRONMENT_KEY=production ./scripts/setup-targeting.sh
#
# Run ./scripts/create-flags.sh first. This script is idempotent: it replaces
# each flag's rules/fallthrough/targets wholesale, so re-running resets the
# demo targeting to the documented state.
#
# Context attributes referenced (see server/src/utils/context-builder.js and
# host-app/src/App.jsx buildHostContext — they MUST stay in sync):
#   user.key, user.role            account.key, account.type
#   location.region (ISO 3166-2)   language.primary

LD_BASE="${LD_BASE_URL:-https://app.launchdarkly.com}"
API_TOKEN="${LD_API_TOKEN:?Set LD_API_TOKEN to your LaunchDarkly API access token}"
PROJECT="${PROJECT_KEY:?Set PROJECT_KEY to your LaunchDarkly project key}"
ENV_KEY="${ENVIRONMENT_KEY:-production}"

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
JSON_PATCH="Content-Type: application/json"

# ---------------------------------------------------------------------------
# Segments
# ---------------------------------------------------------------------------
create_segment() {
  local key="$1" name="$2" desc="$3" tags="$4"
  echo "Creating segment: $key"
  ld_request \
    -X POST "$API/segments/$PROJECT/$ENV_KEY" \
    -H "$AUTH" -H "$CT" \
    -d "{\"key\": \"$key\", \"name\": \"$name\", \"description\": \"$desc\", \"tags\": [$tags]}"
  sleep "${PACE:-0}"
}

# $2 = JSON array of included user keys, $3 = JSON array of rules
configure_segment() {
  local key="$1" included="$2" rules="$3"
  echo "  Configuring segment: $key"
  ld_request \
    -X PATCH "$API/segments/$PROJECT/$ENV_KEY/$key" \
    -H "$AUTH" -H "$JSON_PATCH" \
    -d "[
      {\"op\": \"add\", \"path\": \"/included\", \"value\": $included},
      {\"op\": \"add\", \"path\": \"/rules\", \"value\": $rules}
    ]"
  sleep "${PACE:-0}"
}

# ---------------------------------------------------------------------------
# Flags — one JSON Patch per flag replacing the environment's targeting.
#   $2 rules            JSON array of rules (variation index or rollout)
#   $3 fallthrough      {"variation": n} or {"rollout": {...}}
#   $4 userTargets      JSON array of individual user-kind targets
#                       [{"variation": n, "values": ["user-123"]}]. The API
#                       requires user-kind targets under `targets`; other
#                       context kinds would go under `contextTargets`.
#   $5 prerequisites    JSON array of {"key","variation"}
#   $6 offVariation     variation index served when the flag is OFF
# ---------------------------------------------------------------------------
configure_flag() {
  local key="$1" rules="$2" fallthrough="$3" targets="${4:-[]}" prereqs="${5:-[]}" off="${6:-1}"
  echo "Configuring flag: $key"
  ld_request \
    -X PATCH "$API/flags/$PROJECT/$key" \
    -H "$AUTH" -H "$JSON_PATCH" \
    -d "[
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/on\", \"value\": true},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/offVariation\", \"value\": $off},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/prerequisites\", \"value\": $prereqs},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/targets\", \"value\": $targets},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/contextTargets\", \"value\": []},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/rules\", \"value\": $rules},
      {\"op\": \"add\", \"path\": \"/environments/$ENV_KEY/fallthrough\", \"value\": $fallthrough}
    ]"
  sleep "${PACE:-0}"
}

# Clause helpers ------------------------------------------------------------
clause()  { echo "{\"contextKind\": \"$1\", \"attribute\": \"$2\", \"op\": \"$3\", \"values\": $4, \"negate\": false}"; }
segment() { echo "{\"attribute\": \"segmentMatch\", \"op\": \"segmentMatch\", \"values\": [\"$1\"], \"negate\": false}"; }
# Weights are in 1/1000 of a percent (100000 = 100%).
rollout() { echo "{\"rollout\": {\"contextKind\": \"user\", \"bucketBy\": \"key\", \"variations\": [$1]}}"; }

echo "=== Segments in $PROJECT/$ENV_KEY ==="
create_segment "beta-testers" "Beta Testers" \
  "Individually targeted early-access users (user context keys)" '"demo"'
configure_segment "beta-testers" '["user-123"]' '[]'

create_segment "admins" "Admins" \
  "Users whose role attribute is admin" '"demo", "role"'
configure_segment "admins" '[]' \
  "[{\"description\": \"role is admin\", \"clauses\": [$(clause user role in '["admin"]')]}]"

create_segment "brokerage-accounts" "Brokerage Accounts" \
  "Account contexts of type brokerage" '"demo", "account"'
configure_segment "brokerage-accounts" '[]' \
  "[{\"description\": \"account type brokerage\", \"clauses\": [$(clause account type in '["brokerage"]')]}]"

create_segment "california-residents" "California Residents" \
  "Location contexts in ISO region US-CA" '"demo", "location"'
configure_segment "california-residents" '[]' \
  "[{\"description\": \"region US-CA\", \"clauses\": [$(clause location region in '["US-CA"]')]}]"

echo ""
echo "=== Flag targeting in $PROJECT/$ENV_KEY ==="

# Boolean flags: variation 0 = true, 1 = false --------------------------------
configure_flag "acctOpn.v2.enabled" \
  "[{\"description\": \"beta testers\", \"clauses\": [$(segment beta-testers)], \"variation\": 0}]" \
  '{"variation": 1}'

configure_flag "acctOpn.step4.enabled" \
  '[]' \
  '{"variation": 0}' \
  '[]' \
  '[{"key": "acctOpn.v2.enabled", "variation": 0}]'

configure_flag "acctFund.guard.v2" \
  '[]' \
  '{"variation": 0}'

configure_flag "sec.kyc.gate" \
  '[]' \
  '{"variation": 1}' \
  '[{"variation": 0, "values": ["user-123"]}]'

configure_flag "sec.nppi.access" \
  "[{\"description\": \"admins on brokerage accounts\", \"clauses\": [$(segment admins), $(segment brokerage-accounts)], \"variation\": 0}]" \
  '{"variation": 1}'

configure_flag "sec.fundingSrc.enabled" \
  "[{\"description\": \"California residents excluded\", \"clauses\": [$(segment california-residents)], \"variation\": 1}]" \
  '{"variation": 0}'

configure_flag "rel.dashboard.v3" \
  "[{\"description\": \"beta testers\", \"clauses\": [$(segment beta-testers)], \"variation\": 0}]" \
  "$(rollout '{"variation": 0, "weight": 50000}, {"variation": 1, "weight": 50000}')"

configure_flag "rel.portfolio.redesign" \
  "[{\"description\": \"admins\", \"clauses\": [$(clause user role in '["admin"]')], \"variation\": 0}]" \
  "$(rollout '{"variation": 0, "weight": 25000}, {"variation": 1, "weight": 75000}')"

# String experiment flags: variations 0/1/2 as created in create-flags.sh ----
configure_flag "exp.checkout.variant" \
  '[]' \
  "$(rollout '{"variation": 0, "weight": 34000}, {"variation": 1, "weight": 33000}, {"variation": 2, "weight": 33000}')" \
  '[]' '[]' 0

configure_flag "exp.onboarding.flow" \
  "[{\"description\": \"retirement accounts get guided\", \"clauses\": [$(clause account type in '["retirement"]')], \"variation\": 1}]" \
  "$(rollout '{"variation": 0, "weight": 50000}, {"variation": 2, "weight": 50000}')" \
  '[]' '[]' 0

# Multivariate configuration flags -------------------------------------------
# cfg.dashboard.layout: 0 compact, 1 expanded, 2 admin
configure_flag "cfg.dashboard.layout" \
  "[
    {\"description\": \"admins\", \"clauses\": [$(segment admins)], \"variation\": 2},
    {\"description\": \"beta testers\", \"clauses\": [$(segment beta-testers)], \"variation\": 1}
  ]" \
  '{"variation": 0}' \
  '[]' '[]' 0

# lim.trade.maxOrderSize: 0 = 5000, 1 = 25000, 2 = 100000
configure_flag "lim.trade.maxOrderSize" \
  "[
    {\"description\": \"admins\", \"clauses\": [$(segment admins)], \"variation\": 2},
    {\"description\": \"retirement accounts\", \"clauses\": [$(clause account type in '["retirement"]')], \"variation\": 1}
  ]" \
  '{"variation": 0}' \
  '[]' '[]' 0

# ui.disclosure.variant: 0 standard, 1 ca-privacy, 2 il-fiduciary
configure_flag "ui.disclosure.variant" \
  "[
    {\"description\": \"California\", \"clauses\": [$(clause location region in '["US-CA"]')], \"variation\": 1},
    {\"description\": \"Illinois\", \"clauses\": [$(clause location region in '["US-IL"]')], \"variation\": 2}
  ]" \
  '{"variation": 0}' \
  '[]' '[]' 0

echo ""
echo "=== Done! Expected results per demo user ==="
echo "  Jane Morgan  (user-123, admin, brokerage)   : beta-testers + admins + brokerage → v2 ON, dashboard v3 ON, KYC ON, NPPI ON, admin layout, \$100k limit"
echo "  Robert Chen  (user-456, member, brokerage)  : brokerage only → rollouts by key, compact layout, \$5k limit"
echo "  Maria Lopez  (user-789, member, retirement) : retirement → guided onboarding, \$25k limit; pick 'San Francisco' location → CA disclosure, funding source OFF"
