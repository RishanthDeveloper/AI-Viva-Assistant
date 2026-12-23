// Apply persisted theme before first paint to prevent light/dark flicker.
// Loaded as an external script to stay compliant with strict CSP (no inline scripts).
(function () {
    try {
        var saved = localStorage.getItem('vivax_theme');
        if (saved === 'dark' || saved === 'light') {
            document.documentElement.setAttribute('data-theme', saved);
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.setAttribute('data-theme', 'light');
        }
    } catch (_) {
        document.documentElement.setAttribute('data-theme', 'light');
    }
})();
