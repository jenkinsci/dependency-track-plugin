'use strict';
// create vue.js based table
(function () {
    const actionUrl = new URL(document.currentScript.dataset.actionUrl, window.location.origin);
    if (!(actionUrl.origin === window.location.origin
            && /^https?:$/.test(actionUrl.protocol)
            && actionUrl.pathname.startsWith(`${document.head.dataset.rooturl}/$stapler/bound/`)
    )) {
        throw new Error('malicious URL in data-action-url detected!');
    }

    const crumbHeaderName = document.head.dataset.crumbHeader || 'Jenkins-Crumb';
    const crumbValue = document.head.dataset.crumbValue || document.currentScript.dataset.crumbValue || '';

    const VULN_LINK_PROVIDERS = {
        NVD: { base: 'https://nvd.nist.gov/vuln/detail/', label: 'NVD' },
        OSSINDEX: { base: 'https://ossindex.sonatype.org/vuln/', label: 'Sonatype OSS INDEX' },
        NPM: { base: 'https://www.npmjs.com/advisories/', label: 'npm' },
        GITHUB: { base: 'https://github.com/advisories/', label: 'GitHub Advisories' },
        VULNDB: { base: 'https://vulndb.cyberriskanalytics.com/vulnerabilities/', label: 'VulnDB' },
        SNYK: { base: 'https://security.snyk.io/vuln/', label: 'Snyk' },
        OSV: { base: 'https://osv.dev/vulnerability/', label: 'Open Source Vulnerabilities' },
        GSD: { base: 'https://gsd.id/', label: 'Global Security Database' }
    };

    const SEVERITY_BADGES = [
        { variant: 'danger', labelKey: 'severity.critical' },
        { variant: 'warning', labelKey: 'severity.high' },
        { variant: 'primary', labelKey: 'severity.medium' },
        { variant: 'success', labelKey: 'severity.low' },
        { variant: 'info', labelKey: 'severity.info' },
        { variant: 'secondary', labelKey: 'severity.unassigned' }
    ];

    /**
     * update severity-bar
     * 
     * @param {object[]} items
     */
    function updateCounter(items) {
        this.countBySeverity.CRITICAL = items.filter(finding => finding.vulnerability.severity === 'CRITICAL').length;
        this.countBySeverity.HIGH = items.filter(finding => finding.vulnerability.severity === 'HIGH').length;
        this.countBySeverity.MEDIUM = items.filter(finding => finding.vulnerability.severity === 'MEDIUM').length;
        this.countBySeverity.LOW = items.filter(finding => finding.vulnerability.severity === 'LOW').length;
        this.countBySeverity.INFO = items.filter(finding => finding.vulnerability.severity === 'INFO').length;
        this.countBySeverity.UNASSIGNED = items.filter(finding => finding.vulnerability.severity === 'UNASSIGNED').length;
    }

    /**
     * Trigger pagination to update the number of buttons/pages due to filtering
     * 
     * @param {object[]} items
     */
    function updatePaging(items) {
        this.rows = items.length;
        this.currentPage = 1;
    }

    const app = new Vue({
        el: '#app',
        data: {
            rows: 0,
            perPage: 10,
            currentPage: 1,
            isBusy: false,
            sortBy: 'vulnerability.severityRank',
            sortDesc: false,
            filter: null,
            filterOn: [],
            fields: [
                { key: 'component.name', label: 'Name', sortable: true },
                { key: 'component.version', label: 'Version', sortable: true },
                { key: 'component.group', label: 'Group', sortable: true },
                { key: 'vulnerability.vulnId', label: 'Vulnerability', sortable: true },
                { key: 'vulnerability.aliases', label: 'Aliases', sortable: false },
                { key: 'vulnerability.severityRank', label: 'Severity', sortable: true },
                { key: 'vulnerability.cweId', label: 'CWE', sortable: true },
            ],
            countBySeverity: {
                CRITICAL: 0,
                HIGH: 0,
                MEDIUM: 0,
                LOW: 0,
                INFO: 0,
                UNASSIGNED: 0
            },
            i18n: {
                'searchinput.placeholder': 'Type to Search',
                'searchinput.clear': 'Clear',
                'filter.title': 'Filter on',
                'filter.description': 'Leave all unchecked to filter on all data',
                'filter.value.name': 'Name',
                'filter.value.version': 'Version',
                'filter.value.group': 'Group',
                'filter.value.vuln': 'Vulnerability',
                'filter.value.severity': 'Severity',
                'filter.value.aliases': 'Aliases',
                'filter.value.cwe': 'CWE',
                'link.title': 'View Details on {0}',
                'findingsbar.description': '#Findings:',
                'findingsbar.title.critical': '#critical findings',
                'findingsbar.title.high': '#high findings',
                'findingsbar.title.medium': '#medium findings',
                'findingsbar.title.low': '#low findings',
                'findingsbar.title.info': '#info findings',
                'findingsbar.title.unassigned': '#unassigned findings',
                'recommendation.title': 'Recommendation',
                'analysis.state.title': 'Analysis state',
                'severity.critical': 'Critical',
                'severity.high': 'High',
                'severity.medium': 'Medium',
                'severity.low': 'Low',
                'severity.info': 'Info',
                'severity.unassigned': 'Unassigned'
            }
        },
        methods: {
            items(ctx, callback) {
                return window.fetch(`${actionUrl.href}/getFindingsJson`, {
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
                })
                .then(response => {
                    if (response.ok) {
                        return response.json().then(data => Array.isArray(data) ? data : []);
                    } else {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }
                }).then(items => {
                    updatePaging.call(this, items);
                    updateCounter.call(this, items);
                    return items;
                });
            },
            onFiltered(filteredItems) {
                updatePaging.call(this, filteredItems);
                updateCounter.call(this, filteredItems);
            },
            matchesFilter(item, term) {
                const keys = this.filterOn.length ? this.filterOn : this.fields.map(field => field.key);
                const accessPaths = { };
                keys.forEach(key => {
                    const parts = key.split('.');
                    if (accessPaths[parts[0]] === undefined) {
                        accessPaths[parts[0]] = [parts[1]];
                    } else {
                        accessPaths[parts[0]].push(parts[1]);
                    }
                });
                const searchValues = [];
                Object.entries(accessPaths).forEach(p1 => {
                    p1[1].forEach(p2 => {
                        let searchValue;
                        if (p1[0] === 'vulnerability' && p2 === 'severityRank') {
                            searchValue = item.vulnerability.severity;
                        } else {
                            searchValue = item[p1[0]][p2].toString();
                        }
                        if (searchValue) {
                            searchValues.push(searchValue.toLowerCase());
                        }
                    });
                });
                return searchValues.some(value => value.includes(term.trim().toLowerCase()));
            },
            linkTitle(providerLabel) {
                return (this.i18n['link.title'] || 'View Details on {0}').replace('{0}', providerLabel);
            }
        },
        render(h) {
            const self = this;
            const i18n = self.i18n;
            const filterCheckboxes = [
                ['component.name', 'filter.value.name'],
                ['component.version', 'filter.value.version'],
                ['component.group', 'filter.value.group'],
                ['vulnerability.vulnId', 'filter.value.vuln'],
                ['vulnerability.severityRank', 'filter.value.severity'],
                ['vulnerability.aliases', 'filter.value.aliases'],
                ['vulnerability.cweId', 'filter.value.cwe']
            ];

            return h('div', { attrs: { id: 'app' } }, [
                h('b-form-group', {
                    class: 'mb-1',
                    props: {
                        labelColsSm: 1,
                        labelAlignSm: 'right',
                        labelSize: 'sm',
                        labelFor: 'filterInput'
                    }
                }, [
                    h('b-input-group', { props: { size: 'sm' } }, [
                        h('b-form-input', {
                            attrs: { id: 'filterInput', placeholder: i18n['searchinput.placeholder'] },
                            props: { value: self.filter, type: 'search', debounce: '500' },
                            on: { update: val => { self.filter = val; } }
                        }),
                        h('b-input-group-append', [
                            h('b-button', {
                                props: { disabled: !self.filter },
                                on: { click: () => { self.filter = ''; } }
                            }, i18n['searchinput.clear']),
                            h('b-dropdown', {
                                props: { text: i18n['filter.title'], size: 'sm', dropleft: true }
                            }, [
                                h('b-dropdown-form', [
                                    h('b-form-group', { props: { description: i18n['filter.description'] } }, [
                                        h('b-form-checkbox-group', {
                                            props: { checked: self.filterOn },
                                            on: { input: val => { self.filterOn = val; } }
                                        }, filterCheckboxes.map(entry =>
                                            h('b-form-checkbox', { props: { value: entry[0] } }, i18n[entry[1]])
                                        ))
                                    ])
                                ])
                            ])
                        ])
                    ])
                ]),
                h('span', { class: 'sr-only' }, i18n['findingsbar.description']),
                h('b-progress', { class: 'mb-1', props: { max: self.rows } }, [
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.critical'] }, props: { variant: 'danger', value: self.countBySeverity.CRITICAL, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.high'] }, props: { variant: 'warning', value: self.countBySeverity.HIGH, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.medium'] }, props: { variant: 'primary', value: self.countBySeverity.MEDIUM, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.low'] }, props: { variant: 'success', value: self.countBySeverity.LOW, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.info'] }, props: { variant: 'info', value: self.countBySeverity.INFO, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.unassigned'] }, props: { variant: 'secondary', value: self.countBySeverity.UNASSIGNED, showValue: true } })
                ]),
                h('b-table', {
                    attrs: { id: 'findings-table' },
                    props: {
                        striped: true,
                        hover: true,
                        responsive: true,
                        showEmpty: true,
                        items: self.items,
                        fields: self.fields,
                        filter: self.filter,
                        filterIncludedFields: self.filterOn,
                        sortBy: self.sortBy,
                        sortDesc: self.sortDesc,
                        perPage: self.perPage,
                        currentPage: self.currentPage,
                        busy: self.isBusy,
                        noProviderPaging: true,
                        noProviderSorting: true,
                        noProviderFiltering: true,
                        filterFunction: self.matchesFilter
                    },
                    on: {
                        'update:sortBy': val => { self.sortBy = val; },
                        'update:sortDesc': val => { self.sortDesc = val; },
                        'update:busy': val => { self.isBusy = val; },
                        filtered: self.onFiltered
                    },
                    scopedSlots: {
                        'cell(component.name)': data => [
                            h('b-icon', {
                                props: { icon: data.detailsShowing ? 'dash-square' : 'plus-square' },
                                on: { click: data.toggleDetails }
                            }),
                            ' ' + (data.value != null ? data.value : '')
                        ],
                        'cell(vulnerability.vulnId)': data => {
                            const source = data.item.vulnerability.source;
                            const provider = VULN_LINK_PROVIDERS[source];
                            const valueText = data.value != null ? String(data.value) : '';
                            return [
                                h('b-badge', { props: { pill: true, variant: 'info' } }, source || ''),
                                ' ',
                                provider
                                    ? h('a', {
                                        class: 'font-weight-normal',
                                        attrs: {
                                            href: provider.base + valueText,
                                            title: self.linkTitle(provider.label),
                                            rel: 'noopener noreferrer',
                                            referrerpolicy: 'no-referrer'
                                        }
                                    }, valueText)
                                    : valueText
                            ];
                        },
                        'cell(vulnerability.severityRank)': data => {
                            const badge = SEVERITY_BADGES[data.value];
                            if (!badge) {
                                return null;
                            }
                            return [
                                h('b-badge', { props: { variant: badge.variant } }, [
                                    h('b-icon', { props: { icon: 'bug-fill', fontScale: '1.5' } })
                                ]),
                                ' ',
                                h('span', i18n[badge.labelKey])
                            ];
                        },
                        'cell(vulnerability.cweId)': data => {
                            if (!data.value) {
                                return null;
                            }
                            return h('a', {
                                class: 'font-weight-normal',
                                attrs: {
                                    href: 'https://cwe.mitre.org/data/definitions/' + data.value + '.html',
                                    title: self.linkTitle('MITRE'),
                                    rel: 'noopener noreferrer',
                                    referrerpolicy: 'no-referrer'
                                }
                            }, 'CWE-' + data.value + ' ' + (data.item.vulnerability.cweName || ''));
                        },
                        'cell(vulnerability.aliases)': data => {
                            if (!(data.value && data.value.length)) {
                                return null;
                            }
                            return h('ul', { class: 'list-unstyled' },
                                data.value.map(alias => h('li', alias))
                            );
                        },
                        'row-details': row => {
                            const vuln = row.item.vulnerability;
                            const analysis = row.item.analysis;
                            const children = [
                                h('b-card-text', vuln.description)
                            ];
                            if (vuln.recommendation) {
                                children.push(h('h6', i18n['recommendation.title']));
                                children.push(h('b-card-text', vuln.recommendation));
                            }
                            if (analysis && analysis.state) {
                                children.push(h('b-card-footer', [
                                    h('b', i18n['analysis.state.title'] + ':'),
                                    ' ' + analysis.state
                                ]));
                            }
                            return h('b-card', {
                                props: {
                                    title: vuln.title,
                                    subTitle: vuln.subtitle,
                                    borderVariant: 'info'
                                }
                            }, children);
                        }
                    }
                }),
                h('b-pagination', {
                    attrs: { 'aria-controls': 'findings-table' },
                    props: {
                        value: self.currentPage,
                        totalRows: self.rows,
                        perPage: self.perPage,
                        align: 'center'
                    },
                    on: { input: val => { self.currentPage = val; } }
                })
            ]);
        }
    });

    window.fetch(`${document.head.dataset.rooturl}/i18n/resourceBundle/?baseName=org.jenkinsci.plugins.DependencyTrack.ResultAction.index`, {
        mode: 'same-origin',
        credentials: 'same-origin',
        cache: 'default',
        headers: new Headers([
            ['Content-Type', 'application/json'],
            ['Crumb', crumbValue],
            [crumbHeaderName, crumbValue],
        ]),
    })
    .then(response => response.ok ? response.json().then(json => json.data) : {})
    .then(i18n => {
        if (!i18n) {
            return;
        }
        Object.assign(app.i18n, i18n);
        app.fields.find(field => field.key === 'component.name').label = i18n['filter.value.name'];
        app.fields.find(field => field.key === 'component.version').label = i18n['filter.value.version'];
        app.fields.find(field => field.key === 'component.group').label = i18n['filter.value.group'];
        app.fields.find(field => field.key === 'vulnerability.vulnId').label = i18n['filter.value.vuln'];
        app.fields.find(field => field.key === 'vulnerability.aliases').label = i18n['filter.value.aliases'];
        app.fields.find(field => field.key === 'vulnerability.severityRank').label = i18n['filter.value.severity'];
        app.fields.find(field => field.key === 'vulnerability.cweId').label = i18n['filter.value.cwe'];
    });
})();
