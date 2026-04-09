/**
 * PERCENTAGE ROLLOUT
 *
 * LaunchDarkly handles percentage rollouts at the flag/environment level.
 * The SDK returns the evaluated value — the component just renders accordingly.
 *
 * In the LD dashboard:
 *   Default rule → Percentage rollout → 10% true / 90% false
 *   Gradually increase to 25% → 50% → 100% without code changes.
 *
 * A single flag can guard multiple apps if the targeting context
 * disambiguates them (e.g., user.custom.appName = 'accountApp').
 */
import React from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

export default function NewDashboard() {
  const flags = useFlags();
  const showNew = flags['rel.dashboard.v3'];

  if (showNew) {
    return (
      <div>
        <h1>Dashboard v3</h1>
        <p>Welcome to the new experience.</p>
      </div>
    );
  }

  return (
    <div>
      <h1>Dashboard</h1>
      <p>Classic dashboard.</p>
    </div>
  );
}
