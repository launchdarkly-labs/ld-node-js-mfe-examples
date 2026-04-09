/**
 * WEBPACK MODULE FEDERATION — shared configuration
 *
 * To ensure the host and all remotes use the SAME React context instance
 * (so FlagContext.Provider in the host is readable by remotes), mark
 * React and the shared flag-context package as singletons.
 */

// --- Host webpack.config.js (relevant section) ---
const hostConfig = {
  plugins: [
    new ModuleFederationPlugin({
      name: 'host',
      remotes: {
        accountApp: 'accountApp@http://localhost:3002/remoteEntry.js',
      },
      shared: {
        react: { singleton: true, requiredVersion: '^18.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^18.0.0' },
        // The shared flag-context package must be a singleton so the
        // host's Provider and the remote's useContext read the same instance.
        'ld-mfe-shared': { singleton: true },
      },
    }),
  ],
};

// --- Remote webpack.config.js (relevant section) ---
const remoteConfig = {
  plugins: [
    new ModuleFederationPlugin({
      name: 'accountApp',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
      },
      shared: {
        react: { singleton: true, requiredVersion: '^18.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^18.0.0' },
        'ld-mfe-shared': { singleton: true },
      },
    }),
  ],
};

module.exports = { hostConfig, remoteConfig };
