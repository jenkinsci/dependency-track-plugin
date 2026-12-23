/*
 * Copyright 2026 OWASP.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.jenkinsci.plugins.DependencyTrack;

import hudson.model.FreeStyleBuild;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import org.htmlunit.html.DomElement;
import org.htmlunit.html.DomNode;
import org.htmlunit.html.HtmlPage;
import org.jenkinsci.plugins.DependencyTrack.model.Analysis;
import org.jenkinsci.plugins.DependencyTrack.model.Component;
import org.jenkinsci.plugins.DependencyTrack.model.Finding;
import org.jenkinsci.plugins.DependencyTrack.model.FindingParser;
import org.jenkinsci.plugins.DependencyTrack.model.Severity;
import org.jenkinsci.plugins.DependencyTrack.model.SeverityDistribution;
import org.jenkinsci.plugins.DependencyTrack.model.ViolationParser;
import org.jenkinsci.plugins.DependencyTrack.model.Vulnerability;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.jvnet.hudson.test.JenkinsRule;
import org.jvnet.hudson.test.junit.jupiter.WithJenkins;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The pages of the findings and the policy violations of a build show their results in a table, without scripts
 * that a Content Security Policy refuses.
 */
@WithJenkins
class ResultPagesTest {

    private JenkinsRule j;
    private FreeStyleBuild build;

    @BeforeEach
    void setUp(JenkinsRule rule) throws Exception {
        j = rule;
        build = j.buildAndAssertSuccess(j.createFreeStyleProject("p"));

        List<Finding> findings = new ArrayList<>(FindingParser.parse(read("findings.json")));
        Component component = new Component("uuid-x", "<img src=x id=injected>", "group-x", "1.0", "purl-x");
        Vulnerability vulnerability = new Vulnerability("uuid-x", "NVD", "CVE-2026-0001", "<b>title</b>", "subtitle-x",
                "description-x", "recommendation-x", Severity.LOW, 3, 79, "Cross-site Scripting", List.of());
        findings.add(new Finding(component, vulnerability, new Analysis("NOT_AFFECTED", false), null));
        SeverityDistribution distribution = new SeverityDistribution(build.getNumber());
        findings.forEach(finding -> distribution.add(finding.getVulnerability().getSeverity()));
        ResultAction findingsAction = new ResultAction(findings, distribution);
        findingsAction.setProjectName("my-app");
        findingsAction.setProjectId("uuid-1");
        build.addAction(findingsAction);

        ViolationsRunAction violationsAction = new ViolationsRunAction(ViolationParser.parse(read("violations.json")));
        violationsAction.setProjectName("my-app");
        violationsAction.setProjectId("uuid-1");
        build.addAction(violationsAction);
        build.save();
    }

    @Test
    void findingsPageShowsTheFindingsInATable() throws Exception {
        try (JenkinsRule.WebClient wc = createWebClient()) {
            HtmlPage page = wc.goTo(build.getUrl() + "dependency-track-findings/");
            wc.waitForBackgroundJavaScript(5000);

            assertThat(page.querySelectorAll("#findings-table tbody tr")).hasSize(4);
            assertThat(page.querySelectorAll("#findings-bar > span:not([hidden])")).isNotEmpty();
            assertThat(page.getElementById("injected")).isNull();
            assertThat(page.querySelector("#findings-table tbody").getTextContent()).contains("<img src=x id=injected>");
            assertThat((DomNode) page.querySelector("#findings-table a[href='https://nvd.nist.gov/vuln/detail/CVE-2026-0001']")).isNotNull();
            assertThat((DomNode) page.querySelector("#findings-table a[href='https://cwe.mitre.org/data/definitions/79.html']")).isNotNull();
            assertThat(page.querySelector("#findings-table tbody").getTextContent()).contains("Critical");

            DomElement row = rowOf(page, "<img src=x id=injected>");
            ((DomElement) row.querySelector("button.dt-toggle")).click();
            wc.waitForBackgroundJavaScript(1000);
            DomNode details = page.querySelector(".dt-finding-details");
            assertThat(details).isNotNull();
            assertThat(details.getTextContent()).contains("<b>title</b>", "recommendation-x", "NOT_AFFECTED");
            assertThat((DomNode) details.querySelector("b")).isNull();
        }
    }

    @Test
    void violationsPageShowsTheViolationsInATable() throws Exception {
        try (JenkinsRule.WebClient wc = createWebClient()) {
            HtmlPage page = wc.goTo(build.getUrl() + "dependency-track-violations/");
            wc.waitForBackgroundJavaScript(5000);

            assertThat(page.querySelectorAll("#violations-table tbody tr")).hasSize(3);
            assertThat(page.querySelector("#violations-table tbody").getTextContent())
                    .contains("my-rule1", "Warning", "Info");
            assertThat(page.querySelector("#violations-bar").getTextContent()).isNotBlank();
        }
    }

    @Test
    void pagesLoadNoVueOrBootstrap() throws Exception {
        try (JenkinsRule.WebClient wc = j.createWebClient().withJavaScriptEnabled(false)) {
            for (String result : List.of("dependency-track-findings/", "dependency-track-violations/")) {
                String html = wc.goTo(build.getUrl() + result).getWebResponse().getContentAsString();
                assertThat(html).as(result).doesNotContain("vue.min.js", "bootstrap.min.css", "bootstrap-vue");
            }
        }
    }

    /**
     * HtmlUnit can't parse the script of bootstrap5-api, which data-tables-api loads, and the tables don't need it.
     */
    private JenkinsRule.WebClient createWebClient() {
        JenkinsRule.WebClient wc = j.createWebClient();
        wc.getOptions().setThrowExceptionOnScriptError(false);
        return wc;
    }

    private static DomElement rowOf(HtmlPage page, String text) {
        for (DomNode row : page.querySelectorAll("#findings-table tbody tr")) {
            if (row.getTextContent().contains(text)) {
                return (DomElement) row;
            }
        }
        throw new AssertionError("no row with " + text);
    }

    private static String read(String name) throws Exception {
        return Files.readString(new File("src/test/resources/" + name).toPath(), StandardCharsets.UTF_8);
    }
}
