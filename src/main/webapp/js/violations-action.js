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

    const STATE_BADGES = [
        { variant: 'danger', labelKey: 'severity.fail' },
        { variant: 'warning', labelKey: 'severity.warn' },
        { variant: 'info', labelKey: 'severity.info' }
    ];

    /**
     * update severity-bar
     * 
     * @param {object[]} items
     */
    function updateCounter(items) {
        this.countByState.FAIL = items.filter(violation => violation.state === 'FAIL').length;
        this.countByState.WARN = items.filter(violation => violation.state === 'WARN').length;
        this.countByState.INFO = items.filter(violation => violation.state === 'INFO').length;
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
            sortBy: 'stateRank',
            sortDesc: false,
            filter: null,
            filterOn: [],
            fields: [
                { key: 'component.name', label: 'Name', sortable: true },
                { key: 'component.version', label: 'Version', sortable: true },
                { key: 'component.group', label: 'Group', sortable: true },
                { key: 'policyName', label: 'Policy Name', sortable: true },
                { key: 'type', label: 'Type', sortable: true },
                { key: 'stateRank', label: 'State', sortable: true },
            ],
            countByState: {
                FAIL: 0,
                WARN: 0,
                INFO: 0,
            },
            i18n: {
                'searchinput.placeholder': 'Type to Search',
                'searchinput.clear': 'Clear',
                'filter.title': 'Filter on',
                'filter.description': 'Leave all unchecked to filter on all data',
                'filter.value.name': 'Name',
                'filter.value.version': 'Version',
                'filter.value.group': 'Group',
                'filter.value.policyName': 'Policy Name',
                'filter.value.type': 'Type',
                'filter.value.state': 'State',
                'findingsbar.description': '#Violations:',
                'findingsbar.title.fail': '#fail violations',
                'findingsbar.title.warn': '#warn violations',
                'findingsbar.title.info': '#info violations',
                'severity.fail': 'Failure',
                'severity.warn': 'Warning',
                'severity.info': 'Info'
            }
        },
        methods: {
            items(ctx, callback) {
                return window.fetch(`${actionUrl.href}/getViolationsJson`, {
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
                const searchValues = [];
                const accessPaths = { };
                keys.filter(key => key.includes('.')).forEach(key => {
                    const parts = key.split('.');
                    if (accessPaths[parts[0]] === undefined) {
                        accessPaths[parts[0]] = [parts[1]];
                    } else {
                        accessPaths[parts[0]].push(parts[1]);
                    }
                });
                keys.filter(key => !key.includes('.')).forEach(key => {
                   accessPaths[key] = key;
                });
                Object.entries(accessPaths).forEach(p1 => {
                    if (Array.isArray(p1[1])) {
                        p1[1].map(p2 => item[p1[0]][p2].toLowerCase())
                            .filter(value => value.length)
                            .forEach(value => searchValues.push(value));
                    } else {
                        if (p1[0] === 'stateRank' && item['state']) {
                            searchValues.push(item['state'].toLowerCase());
                        } else if (item[p1[0]]) {
                            searchValues.push(item[p1[0]].toLowerCase());
                        }
                    }
                });
                return searchValues.some(value => value.includes(term.trim().toLowerCase()));
            }
        },
        render(h) {
            const self = this;
            const i18n = self.i18n;
            const filterCheckboxes = [
                ['component.name', 'filter.value.name'],
                ['component.version', 'filter.value.version'],
                ['component.group', 'filter.value.group'],
                ['policyName', 'filter.value.policyName'],
                ['type', 'filter.value.type'],
                ['state', 'filter.value.state']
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
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.fail'] }, props: { variant: 'danger', value: self.countByState.FAIL, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.warn'] }, props: { variant: 'warning', value: self.countByState.WARN, showValue: true } }),
                    h('b-progress-bar', { attrs: { title: i18n['findingsbar.title.info'] }, props: { variant: 'info', value: self.countByState.INFO, showValue: true } })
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
                        'cell(stateRank)': data => {
                            const badge = STATE_BADGES[data.value];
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
                        'cell(type)': data => h('b-badge', { props: { pill: true, variant: 'info' } }, data.value)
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

    window.fetch(`${document.head.dataset.rooturl}/i18n/resourceBundle/?baseName=org.jenkinsci.plugins.DependencyTrack.ViolationsRunAction.index`, {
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
        app.fields.find(field => field.key === 'policyName').label = i18n['filter.value.policyName'];
        app.fields.find(field => field.key === 'type').label = i18n['filter.value.type'];
        app.fields.find(field => field.key === 'stateRank').label = i18n['filter.value.state'];
    });
})();
