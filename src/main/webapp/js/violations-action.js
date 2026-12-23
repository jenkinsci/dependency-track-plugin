'use strict';
// table of the policy violations of a build
(function () {
    const script = document.currentScript;
    const { load, element, escape, fillBar, labelOf, levelBadge, createTable } = window.dependencyTrackResults;

    const table = document.getElementById('violations-table');
    const bar = document.getElementById('violations-bar');
    const text = (value, type) => type === 'display' ? escape(value) : value;

    load(script, 'getViolationsJson').then(violations => {
        fillBar(bar, violations.map(violation => violation.state));
        createTable(table, violations, [
            { data: 'component.name', render: text },
            { data: 'component.version', render: text },
            { data: 'component.group', render: text },
            { data: 'policyName', render: text },
            { data: 'type', render: (value, type) => type === 'display' ? `<span class="dt-source">${escape(value)}</span>` : value },
            {
                data: 'stateRank',
                className: 'dt-left',
                render: (value, type, violation) => {
                    if (type === 'display') {
                        return levelBadge(bar, violation.state);
                    }
                    return type === 'filter' ? labelOf(bar, violation.state) : value;
                },
            },
        ], [[5, 'asc']]);
    }).catch(error => {
        table.replaceWith(element('p', 'dt-error', `${table.dataset.errorLabel} ${error.message}`));
    });
})();
