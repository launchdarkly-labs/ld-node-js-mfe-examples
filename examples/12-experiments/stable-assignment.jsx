/**
 * STABLE VARIANT ASSIGNMENT IN REACT MFEs
 *
 * Problem: If a component re-reads the flag on every render or navigation,
 * and the SDK hasn't finished initializing, the user might flash between
 * variants.
 *
 * Solution: Read the variant once after SDK initialization, store it in
 * state or context, and use that stable value for the rest of the session.
 */
import React, { useState, useEffect, createContext, useContext } from 'react';
import { useFlags, useLDClient } from 'launchdarkly-react-client-sdk';

const ExperimentContext = createContext({});

export function ExperimentProvider({ children }) {
  const flags = useFlags();
  const ldClient = useLDClient();
  const [variants, setVariants] = useState(null);

  useEffect(() => {
    if (!ldClient) return;

    // Capture the assignment once after the SDK is ready.
    // Subsequent flag changes (e.g., via streaming) can still update,
    // but the initial assignment is stable for the session.
    setVariants({
      checkoutVariant: flags['exp.checkout.variant'] || 'control',
      onboardingFlow: flags['exp.onboarding.flow'] || 'default',
    });
  }, [ldClient]); // intentionally only depend on ldClient readiness

  if (!variants) return null;

  return (
    <ExperimentContext.Provider value={variants}>
      {children}
    </ExperimentContext.Provider>
  );
}

export function useExperiment(key) {
  const variants = useContext(ExperimentContext);
  return variants[key];
}

// Usage in a remote MFE:
//   const checkoutVariant = useExperiment('checkoutVariant');
