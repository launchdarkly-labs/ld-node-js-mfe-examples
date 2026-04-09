import { useContext } from 'react';

/**
 * In a Module Federation setup the host exposes the FlagContext via a shared
 * singleton (configured in webpack.config.js `shared` section).
 *
 * This hook is a thin wrapper that reads from whatever context the host
 * provides. The remote app never imports or initializes the LD SDK.
 */

// In Module Federation, this import resolves to the host's shared module.
// For demonstration, we import from the local shared package.
import { FlagContext } from '../shared/FlagContext';

export function useSharedFlags() {
  const flags = useContext(FlagContext);
  if (!flags || Object.keys(flags).length === 0) {
    console.warn(
      'useSharedFlags: FlagContext is empty. ' +
      'Ensure the host app wraps the remote in <FlagContext.Provider>.'
    );
  }
  return flags;
}

/**
 * Convenience hook to read a single flag with a default value.
 */
export function useSharedFlag(flagKey, defaultValue = false) {
  const flags = useSharedFlags();
  return flags[flagKey] ?? defaultValue;
}
