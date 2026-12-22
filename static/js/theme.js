(function() {
    'use strict';

    var STORAGE_KEY = 'bookstark-theme';
    var DEFAULT_LIGHT_THEME = 'light';
    var DEFAULT_DARK_THEME = 'nvidia';
    var THEMES = {
        light: { scheme: 'light' },
        'nvidia': { scheme: 'dark' },
        apple: { scheme: 'light' },
        glass: { scheme: 'light' },
        hud: { scheme: 'dark' },
        'hud-light': { scheme: 'light' }
    };

    function normalizeTheme(theme) {
        return Object.prototype.hasOwnProperty.call(THEMES, theme) ? theme : DEFAULT_LIGHT_THEME;
    }

    function isDarkTheme(theme) {
        var next = normalizeTheme(theme);
        return THEMES[next].scheme === 'dark';
    }

    function themeScheme(theme) {
        return isDarkTheme(theme) ? 'dark' : 'light';
    }

    function getDefaultTheme() {
        var meta = document.querySelector('meta[name="bookstark-default-theme"]');
        return normalizeTheme(meta ? meta.content : DEFAULT_LIGHT_THEME);
    }

    function getPreferredTheme() {
        try {
            var stored = localStorage.getItem(STORAGE_KEY);
            if (Object.prototype.hasOwnProperty.call(THEMES, stored)) return stored;
            if (stored) localStorage.removeItem(STORAGE_KEY);
        } catch (_) { /* Private browsing can deny storage; retain the server default. */ }
        return getDefaultTheme();
    }

    function applyTheme(theme) {
        var next = normalizeTheme(theme);
        var scheme = themeScheme(next);
        // Keep the user's 2D preference in the profile form, independent of
        // the desk lamp. HUD and glass overrides must not leak onto the paper.
        var room = document.documentElement.hasAttribute('data-world-room');
        if (room) scheme = document.documentElement.dataset.roomLight || 'light';
        document.documentElement.setAttribute('data-theme', scheme);
        document.documentElement.setAttribute('data-theme-style', room ? 'voxel' : next);
        var select = document.getElementById('profile-theme');
        if (select) select.value = next;
        updateToggleIcon(next);
        syncCherryTheme(next);
        if (window.BookStarkExcalidraw) { window.BookStarkExcalidraw.setTheme(scheme); }
        // Refresh Chart.js charts on dashboard for dark/light theme colors
        if (typeof renderChart === 'function' && typeof trendChartData !== 'undefined') {
            // Chart.js keeps ownership of the canvas. Destroy the existing
            // instance before rebuilding gradients for the new theme.
            if (typeof trendChart !== 'undefined' && trendChart) {
                trendChart.destroy();
                trendChart = null;
            }
            renderChart(trendChartData);
        }
    }

    function updateToggleIcon(theme) {
        var icon = document.getElementById('theme-icon');
        if (!icon) return;
        if (isDarkTheme(theme)) {
            icon.className = 'fa-solid fa-sun';
        } else {
            icon.className = 'fa-solid fa-moon';
        }
    }

    function syncCherryTheme(pageThemeStyle) {
        var pageTheme = themeScheme(pageThemeStyle);
        // Determine Cherry main theme: dark page → dark, light page → github or vue (never dark)
        var saved = localStorage.getItem('cherry-theme');
        var cherryTheme;
        if (pageTheme === 'dark') {
            cherryTheme = 'dark';
        } else {
            cherryTheme = (saved === 'vue') ? 'vue' : 'github';
        }
        var codeTheme = cherryTheme === 'dark' ? 'one-dark' : 'one-light';

        // Update CSS classes on all Cherry DOM elements
        var cherryEls = document.querySelectorAll('.cherry');
        cherryEls.forEach(function(el) {
            el.classList.remove('theme__default', 'theme__github', 'theme__vue', 'theme__dark');
            el.classList.add('theme__' + cherryTheme);
            el.setAttribute('data-code-block-theme', codeTheme);
        });

        // Use Cherry's API to properly switch themes (updates internal state + re-renders)
        if (window.BookStarkEditor && typeof window.BookStarkEditor.getCherryInstances === 'function') {
            window.BookStarkEditor.getCherryInstances().forEach(function(instance) {
                if (!instance) return;
                try { if (typeof instance.setTheme === 'function') instance.setTheme(cherryTheme); } catch(e) {}
                try { if (typeof instance.setCodeBlockTheme === 'function') instance.setCodeBlockTheme(codeTheme); } catch(e) {}
            });
        }

        // Persist non-dark cherry preference so light mode can restore it
        if (cherryTheme !== 'dark') {
            localStorage.setItem('cherry-theme', cherryTheme);
        }
    }

    function toggleTheme() {
        var current = document.documentElement.getAttribute('data-theme-style') || getPreferredTheme();
        var next = isDarkTheme(current) ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
        localStorage.setItem(STORAGE_KEY, next);
        applyTheme(next);
    }

    function setTheme(theme) {
        var next = normalizeTheme(theme);
        localStorage.setItem(STORAGE_KEY, next);
        applyTheme(next);
    }

    // Theme choices are explicit; OS dark mode must not replace the default.

    // Observe Cherry Markdown theme changes to sync when user uses Cherry's own toggle
    var cherryObserver = null;
    function observeCherryTheme() {
        var cherryEl = document.querySelector('.cherry');
        if (!cherryEl || cherryObserver) return;
        cherryObserver = new MutationObserver(function() {
            var pageTheme = document.documentElement.getAttribute('data-theme') || 'light';
            if (pageTheme === 'dark') {
                // If page is dark and user switched Cherry to a light theme, stay on dark
                var hasDark = cherryEl.classList.contains('theme__dark');
                if (!hasDark) {
                    // User toggled away from dark in Cherry — switch page to light too
                    localStorage.setItem(STORAGE_KEY, 'light');
                    applyTheme('light');
                }
            }
        });
        cherryObserver.observe(cherryEl, { attributes: true, attributeFilter: ['class'] });
    }

    window.addEventListener('storage', function(e) {
        if (e.key === STORAGE_KEY) {
            applyTheme(Object.prototype.hasOwnProperty.call(THEMES, e.newValue) ? e.newValue : getDefaultTheme());
        }
    });

    // Public API
    window.BookStarkTheme = {
        toggle: toggleTheme,
        set: setTheme,
        apply: applyTheme,
        get: function() {
            if (document.documentElement.hasAttribute('data-world-room')) return getPreferredTheme();
            return document.documentElement.getAttribute('data-theme-style') || getPreferredTheme();
        },
        normalize: normalizeTheme,
        isDark: isDarkTheme,
        observeCherry: observeCherryTheme
    };
})();
