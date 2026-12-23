'use strict';
/*
 * Shared parts of the pages of the findings and the policy violations of a build: loading the results from the bound
 * action, the bar of the counts per severity or state, and the table. The table is a DataTables table of the
 * data-tables-api plugin, so the pages work with an enforced Content Security Policy.
 */
window.dependencyTrackResults = (function () {
    /**
     * Returns the URL of the bound action of the given script, refusing anything that isn't a bound object of this
     * Jenkins.
     *
     * @param {HTMLScriptElement} script
     * @returns {URL}
     */
    function actionUrlOf(script) {
        const actionUrl = new URL(script.dataset.actionUrl, window.location.origin);
        if (!(actionUrl.origin === window.location.origin
                && /^https?:$/.test(actionUrl.protocol)
                && actionUrl.pathname.startsWith(`${document.head.dataset.rooturl}/$stapler/bound/`)
        )) {
            throw new Error('malicious URL in data-action-url detected!');
        }
        return actionUrl;
    }

    /**
     * Calls a method of the bound action of the given script.
     *
     * @param {HTMLScriptElement} script
     * @param {string} method
     * @returns {Promise<object[]>}
     */
    function load(script, method) {
        const crumbHeaderName = document.head.dataset.crumbHeader || 'Jenkins-Crumb';
        const crumbValue = document.head.dataset.crumbValue || script.dataset.crumbValue || '';
        return window.fetch(`${actionUrlOf(script).href}/${method}`, {
            method: 'POST',
            mode: 'same-origin',
            credentials: 'same-origin',
            cache: 'default',
            body: '[]',
            headers: new Headers([
                ['Content-Type', 'application/x-stapler-method-invocation;charset=UTF-8'],
                ['Crumb', crumbValue],
                [crumbHeaderName, crumbValue],
            ]),
        }).then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json().then(data => Array.isArray(data) ? data : []);
        });
    }

    /**
     * Creates an element with the given class and text.
     *
     * @param {string} tag
     * @param {string} [className]
     * @param {string} [text]
     * @returns {HTMLElement}
     */
    function element(tag, className, text) {
        const e = document.createElement(tag);
        if (className) {
            e.className = className;
        }
        if (text !== undefined && text !== null) {
            e.textContent = text;
        }
        return e;
    }

    /**
     * Escapes text for the HTML that DataTables renders.
     *
     * @param {*} value
     * @returns {string}
     */
    function escape(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');
    }

    /**
     * Fills the bar of the counts per level. Each level of the bar is an element with a data-level attribute, a
     * data-label attribute and a title.
     *
     * @param {HTMLElement} bar
     * @param {string[]} levels the level of each result
     */
    function fillBar(bar, levels) {
        bar.querySelectorAll('[data-level]').forEach(segment => {
            const count = levels.filter(level => level === segment.dataset.level).length;
            segment.hidden = count === 0;
            segment.style.flexGrow = count;
            segment.textContent = count;
            segment.setAttribute('aria-label', `${segment.dataset.label}: ${count}`);
        });
        bar.hidden = levels.length === 0;
    }

    /**
     * Returns the label of a level of the bar.
     *
     * @param {HTMLElement} bar
     * @param {string} level
     * @returns {string}
     */
    function labelOf(bar, level) {
        return bar.querySelector(`[data-level="${CSS.escape(level)}"]`)?.dataset.label ?? level;
    }

    /**
     * Renders a badge of a level of the bar, with the label of the level.
     *
     * @param {HTMLElement} bar
     * @param {string} level
     * @returns {string}
     */
    function levelBadge(bar, level) {
        return `<span class="dt-level dt-level--${escape(level.toLowerCase())}">${escape(labelOf(bar, level))}</span>`;
    }

    /**
     * Creates the DataTables table.
     *
     * @param {HTMLTableElement} table
     * @param {object[]} rows
     * @param {object[]} columns
     * @param {Array} order
     * @returns {object} the DataTables API of the table
     */
    function createTable(table, rows, columns, order) {
        return new DataTable(table, {
            data: rows,
            columns: columns,
            order: order,
            pageLength: 25,
            autoWidth: false,
            language: {
                emptyTable: table.dataset.emptyLabel,
            },
        });
    }

    return { load, element, escape, fillBar, labelOf, levelBadge, createTable };
})();
