'use strict';
// table of the findings of a build
(function () {
    const script = document.currentScript;
    const { load, element, escape, fillBar, labelOf, levelBadge, createTable } = window.dependencyTrackResults;

    const LINKS = {
        NVD: { name: 'NVD', url: 'https://nvd.nist.gov/vuln/detail/' },
        OSSINDEX: { name: 'Sonatype OSS INDEX', url: 'https://ossindex.sonatype.org/vuln/' },
        NPM: { name: 'npm', url: 'https://www.npmjs.com/advisories/' },
        GITHUB: { name: 'GitHub Advisories', url: 'https://github.com/advisories/' },
        VULNDB: { name: 'VulnDB', url: 'https://vulndb.cyberriskanalytics.com/vulnerabilities/' },
        SNYK: { name: 'Snyk', url: 'https://security.snyk.io/vuln/' },
        OSV: { name: 'Open Source Vulnerabilities', url: 'https://osv.dev/vulnerability/' },
        GSD: { name: 'Global Security Database', url: 'https://gsd.id/' },
    };

    /**
     * Renders a link to a page of another site, or the text if there is no page.
     *
     * @param {HTMLTableElement} table
     * @param {string|null} href
     * @param {string} site
     * @param {string} text
     * @returns {string}
     */
    function link(table, href, site, text) {
        if (!href) {
            return escape(text);
        }
        const title = table.dataset.linkTitle.replace('{0}', site);
        return `<a href="${escape(href)}" title="${escape(title)}" rel="noopener noreferrer" referrerpolicy="no-referrer">${escape(text)}</a>`;
    }

    /**
     * Creates the details of a finding, shown below its row.
     *
     * @param {HTMLTableElement} table
     * @param {object} finding
     * @returns {HTMLElement}
     */
    function details(table, finding) {
        const vulnerability = finding.vulnerability;
        const container = element('div', 'dt-finding-details');
        if (vulnerability.title) {
            container.append(element('h3', 'dt-finding-details__title', vulnerability.title));
        }
        if (vulnerability.subtitle) {
            container.append(element('p', 'dt-finding-details__subtitle', vulnerability.subtitle));
        }
        if (vulnerability.description) {
            container.append(element('p', 'dt-finding-details__text', vulnerability.description));
        }
        if (vulnerability.recommendation) {
            container.append(element('h4', 'dt-finding-details__heading', table.dataset.recommendationLabel));
            container.append(element('p', 'dt-finding-details__text', vulnerability.recommendation));
        }
        if (finding.analysis?.state) {
            const state = element('p', 'dt-finding-details__state');
            state.append(element('strong', null, `${table.dataset.analysisStateLabel}: `), finding.analysis.state);
            container.append(state);
        }
        return container;
    }

    const table = document.getElementById('findings-table');
    const bar = document.getElementById('findings-bar');

    load(script, 'getFindingsJson').then(findings => {
        fillBar(bar, findings.map(finding => finding.vulnerability.severity));
        const api = createTable(table, findings, [
            {
                data: null,
                orderable: false,
                searchable: false,
                className: 'dt-control-cell',
                render: () => `<button type="button" class="jenkins-button jenkins-button--tertiary dt-toggle" aria-expanded="false" aria-label="${escape(table.dataset.detailsLabel)}">+</button>`,
            },
            { data: 'component.name', render: (value, type) => type === 'display' ? escape(value) : value },
            { data: 'component.version', render: (value, type) => type === 'display' ? escape(value) : value },
            { data: 'component.group', render: (value, type) => type === 'display' ? escape(value) : value },
            {
                data: 'vulnerability.vulnId',
                render: (value, type, finding) => {
                    if (type !== 'display') {
                        return type === 'sort' ? value : `${value} ${finding.vulnerability.source}`;
                    }
                    const source = finding.vulnerability.source;
                    const site = LINKS[source];
                    const href = site ? site.url + encodeURIComponent(value) : null;
                    return `<span class="dt-source">${escape(source)}</span> ${link(table, href, site?.name, value)}`;
                },
            },
            {
                data: 'vulnerability.aliases',
                orderable: false,
                render: (value, type) => {
                    const aliases = Array.isArray(value) ? value : [];
                    return type === 'display' ? aliases.map(escape).join('<br>') : aliases.join(' ');
                },
            },
            {
                data: 'vulnerability.severityRank',
                className: 'dt-left',
                render: (value, type, finding) => {
                    const severity = finding.vulnerability.severity;
                    if (type === 'display') {
                        return levelBadge(bar, severity);
                    }
                    return type === 'filter' ? labelOf(bar, severity) : value;
                },
            },
            {
                data: 'vulnerability.cweId',
                className: 'dt-left',
                render: (value, type, finding) => {
                    if (!value) {
                        return '';
                    }
                    const text = `CWE-${value} ${finding.vulnerability.cweName ?? ''}`.trim();
                    if (type !== 'display') {
                        return type === 'sort' ? value : text;
                    }
                    return link(table, `https://cwe.mitre.org/data/definitions/${encodeURIComponent(value)}.html`, 'MITRE', text);
                },
            },
        ], [[6, 'asc']]);

        table.querySelector('tbody').addEventListener('click', event => {
            const button = event.target.closest('button.dt-toggle');
            if (!button) {
                return;
            }
            const row = api.row(button.closest('tr'));
            if (row.child.isShown()) {
                row.child.hide();
                button.textContent = '+';
                button.setAttribute('aria-expanded', 'false');
            } else {
                row.child(details(table, row.data())).show();
                button.textContent = '−';
                button.setAttribute('aria-expanded', 'true');
            }
        });
    }).catch(error => {
        table.replaceWith(element('p', 'dt-error', `${table.dataset.errorLabel} ${error.message}`));
    });
})();
