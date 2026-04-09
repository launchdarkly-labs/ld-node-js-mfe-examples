/**
 * EXPERIMENT WITH VARIANTS + METRIC TRACKING
 *
 * Unlike a boolean rollout (which only gives true/false), an experiment
 * flag can serve multiple string/JSON variants — each representing a
 * different experience. LaunchDarkly's Experimentation feature then
 * measures which variant performs best.
 *
 * Setup in LD dashboard:
 *   1. Create a flag "exp.checkout.variant" with variations:
 *      - "control"    (default)
 *      - "streamlined"
 *      - "one-click"
 *   2. Create an experiment on this flag.
 *   3. Define a metric (e.g., "checkout-completed") and connect it.
 *   4. LaunchDarkly will assign users to variants and collect stats.
 */
import React, { useEffect } from 'react';
import { useFlags, useLDClient } from 'launchdarkly-react-client-sdk';

export default function CheckoutExperiment() {
  const flags = useFlags();
  const ldClient = useLDClient();

  const variant = flags['exp.checkout.variant'] || 'control';

  function handleCheckoutComplete() {
    // Track the conversion event so LD can measure variant performance.
    // The event name must match the metric configured in the LD dashboard.
    ldClient.track('checkout-completed');
  }

  // Track exposure (the user saw this variant)
  useEffect(() => {
    ldClient.track('checkout-exposure', { variant });
  }, [variant, ldClient]);

  switch (variant) {
    case 'streamlined':
      return (
        <div>
          <h2>Streamlined Checkout</h2>
          <p>Fewer steps, faster completion.</p>
          <button onClick={handleCheckoutComplete}>Complete Purchase</button>
        </div>
      );

    case 'one-click':
      return (
        <div>
          <h2>One-Click Checkout</h2>
          <button onClick={handleCheckoutComplete}>Buy Now</button>
        </div>
      );

    default: // 'control'
      return (
        <div>
          <h2>Standard Checkout</h2>
          <p>Review your order below.</p>
          {/* ... full checkout form ... */}
          <button onClick={handleCheckoutComplete}>Place Order</button>
        </div>
      );
  }
}
