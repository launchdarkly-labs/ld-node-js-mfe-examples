/**
 * KILL-SWITCH BEHAVIOR
 *
 * When a flag is toggled OFF in the LD dashboard, the streaming SDK
 * delivers the update to connected clients within seconds.
 *
 * The component should handle the transition gracefully — e.g., show a
 * message rather than abruptly removing content mid-interaction.
 */
import React, { useRef, useEffect, useState } from 'react';
import { useFlags } from 'launchdarkly-react-client-sdk';

export default function FeatureWithKillSwitch() {
  const flags = useFlags();
  const isEnabled = flags['rel.portfolio.redesign'];

  const wasEnabled = useRef(isEnabled);
  const [showDisabledNotice, setShowDisabledNotice] = useState(false);

  useEffect(() => {
    if (wasEnabled.current && !isEnabled) {
      // Flag just flipped from true → false (kill switch activated)
      setShowDisabledNotice(true);
      const timer = setTimeout(() => setShowDisabledNotice(false), 5000);
      return () => clearTimeout(timer);
    }
    wasEnabled.current = isEnabled;
  }, [isEnabled]);

  if (showDisabledNotice) {
    return (
      <div>
        <p>This feature has been temporarily disabled. Returning to the classic view...</p>
      </div>
    );
  }

  if (!isEnabled) {
    return <div><h2>Portfolio — Classic</h2></div>;
  }

  return <div><h2>Portfolio — Redesign</h2></div>;
}
