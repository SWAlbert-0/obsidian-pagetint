  (function patchVaultProtocol() {
    const C = globalThis.PageTint;
    const A = globalThis.PageTintActivation;
    const origPageKey = C.pageKey;
    C.pageKey = function vaultPageKey(url) {
      const mapped = resolveVaultPageUrl(url);
      if (mapped) return mapped;
      return origPageKey(url);
    };

    const origHostname = A.hostname;
    const origIsLocalHost = A.isLocalHost;
    A.hostname = function vaultHostname(url) {
      const mapped = resolveVaultPageUrl(url);
      if (mapped) return 'vault.local';
      return origHostname(url);
    };
    A.isLocalHost = function vaultIsLocalHost(host) {
      if (host === 'vault.local') return false;
      return origIsLocalHost(host);
    };
    A.resolve = function vaultResolve(doc, url, settings = {}) {
      const globalEnabled = settings[A.ENABLED] !== false;
      const key = C.pageKey(url);
      const rules = settings[A.RULES];
      const pageMode = rules && typeof rules === 'object' && Object.hasOwn(rules, key) ? rules[key] : 'on';
      if (!globalEnabled) {
        return { enabled: false, globalEnabled: false, mode: pageMode, hostname: 'vault.local', reason: 'Annotations paused' };
      }
      if (pageMode === 'off') {
        return { enabled: false, globalEnabled: true, mode: 'off', hostname: 'vault.local', reason: 'Disabled on this page' };
      }
      return { enabled: true, globalEnabled: true, mode: 'on', hostname: 'vault.local', reason: 'Enabled for local HTML' };
    };
  })();
