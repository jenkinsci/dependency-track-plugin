/*
 * This file is part of Dependency-Track Jenkins plugin.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.jenkinsci.plugins.DependencyTrack;

import hudson.model.FreeStyleBuild;
import hudson.model.FreeStyleProject;
import hudson.model.User;
import java.util.List;
import java.util.Map;
import jenkins.model.experimentalflags.UserExperimentalFlagsProperty;
import org.htmlunit.html.DomElement;
import org.htmlunit.html.DomNode;
import org.htmlunit.html.HtmlPage;
import org.jenkinsci.plugins.DependencyTrack.model.Finding;
import org.jenkinsci.plugins.DependencyTrack.model.Severity;
import org.jenkinsci.plugins.DependencyTrack.model.SeverityDistribution;
import org.jenkinsci.plugins.DependencyTrack.model.Violation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.jvnet.hudson.test.JenkinsRule;
import org.jvnet.hudson.test.junit.jupiter.WithJenkins;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The results of a build are details of the new build page, and the trends stay on the job page unless both new pages
 * are on.
 */
@WithJenkins
class NewPagesTest {

    private JenkinsRule j;

    @BeforeEach
    void setUp(JenkinsRule rule) throws Exception {
        j = rule;
        j.jenkins.setSecurityRealm(j.createDummySecurityRealm());
        User.getById("classic", true);
        User.getById("newbuild", true)
                .addProperty(new UserExperimentalFlagsProperty(Map.of("new-build-page.flag", "true")));
        User.getById("newjob", true)
                .addProperty(new UserExperimentalFlagsProperty(Map.of("new-job-page.flag", "true")));
        User.getById("both", true)
                .addProperty(new UserExperimentalFlagsProperty(
                        Map.of("new-build-page.flag", "true", "new-job-page.flag", "true")));
    }

    @Test
    void newBuildPageShowsResultsAsDetails() throws Exception {
        FreeStyleBuild b = buildWithResults();

        try (JenkinsRule.WebClient wc = webClient("newbuild")) {
            HtmlPage page = wc.goTo(b.getUrl());
            assertThat(legacyContent(page)).isEmpty();
            DomElement findings = page.querySelector("a.jenkins-details__item[href$='/" + b.getUrl() + "dependency-track-findings/']");
            assertThat(findings).isNotNull();
            assertThat(findings.getTextContent().strip()).isEqualTo("my-app: 3 vulnerabilities (1 critical, 1 high)");
            DomElement violations = page.querySelector("a.jenkins-details__item[href$='/" + b.getUrl() + "dependency-track-violations/']");
            assertThat(violations).isNotNull();
            assertThat(violations.getTextContent().strip()).isEqualTo("my-app: 1 policy violation");
        }
    }

    @Test
    void classicBuildPageShowsSummaries() throws Exception {
        FreeStyleBuild b = buildWithResults();

        try (JenkinsRule.WebClient wc = webClient("classic")) {
            HtmlPage page = wc.goTo(b.getUrl());
            assertThat(page.asNormalizedText())
                    .contains("Summary of Vulnerabilities for Project \"my-app\"")
                    .contains("Summary of Policy Violations for Project \"my-app\"");
            assertThat((DomNode) page.querySelector("a.jenkins-details__item[href$='dependency-track-findings/']")).isNull();
        }
    }

    @Test
    void resultPagesAreTabsOfTheNewBuildPage() throws Exception {
        FreeStyleBuild b = buildWithResults();

        for (String result : List.of("dependency-track-findings/", "dependency-track-violations/")) {
            try (JenkinsRule.WebClient wc = webClient("newbuild")) {
                HtmlPage page = wc.goTo(b.getUrl() + result);
                assertThat((DomNode) page.querySelector(".app-build-bar__tabs")).as(result).isNotNull();
                assertThat((DomNode) page.querySelector("#side-panel")).as(result).isNull();
                assertThat(page.querySelector("h2").getTextContent().strip()).as(result).endsWith("Project \"my-app\"");
            }
            try (JenkinsRule.WebClient wc = webClient("classic")) {
                HtmlPage page = wc.goTo(b.getUrl() + result);
                assertThat((DomNode) page.querySelector(".app-build-bar__tabs")).as(result).isNull();
                assertThat((DomNode) page.querySelector("#side-panel a[href$='/" + b.getUrl() + "console']")).as(result).isNotNull();
                assertThat(page.querySelector("h1").getTextContent().strip()).as(result).endsWith("for p#1");
            }
        }
    }

    @Test
    void jobPageHidesTrendsOnlyWhenBothNewPagesAreOn() throws Exception {
        FreeStyleBuild b = buildWithResults();
        String job = b.getParent().getUrl();

        try (JenkinsRule.WebClient wc = webClient("both")) {
            HtmlPage page = wc.goTo(job);
            assertThat((DomNode) page.querySelector("figure[id$='-history-chart']")).isNull();
            assertThat((DomNode) page.querySelector("figure[id$='-history-chart-violations']")).isNull();
        }
        for (String user : List.of("classic", "newjob", "newbuild")) {
            try (JenkinsRule.WebClient wc = webClient(user)) {
                HtmlPage page = wc.goTo(job);
                assertThat((DomNode) page.querySelector("figure[id$='-history-chart']")).as(user).isNotNull();
                assertThat((DomNode) page.querySelector("figure[id$='-history-chart-violations']")).as(user).isNotNull();
            }
        }
    }

    private FreeStyleBuild buildWithResults() throws Exception {
        FreeStyleProject project = j.createFreeStyleProject("p");
        FreeStyleBuild b = j.buildAndAssertSuccess(project);
        SeverityDistribution distribution = new SeverityDistribution(b.getNumber());
        distribution.add(Severity.CRITICAL);
        distribution.add(Severity.HIGH);
        distribution.add(Severity.LOW);
        Finding finding = new Finding(null, null, null, "");
        ResultAction findings = new ResultAction(List.of(finding, finding, finding), distribution);
        findings.setProjectName("my-app");
        findings.setProjectId("uuid-1");
        b.addAction(findings);
        ViolationsRunAction violations = new ViolationsRunAction(List.of(new Violation("v1", null, null, "policy", null)));
        violations.setProjectName("my-app");
        violations.setProjectId("uuid-1");
        b.addAction(violations);
        b.save();
        return b;
    }

    /**
     * The text of the Legacy card, empty if there is none. Older cores show the card even when nothing is in it.
     */
    private static String legacyContent(HtmlPage page) {
        return page.<DomElement>getByXPath("//div[@class='jenkins-card__title' and normalize-space(.)='Legacy']/following-sibling::div[@class='jenkins-card__content']").stream()
                .map(DomNode::asNormalizedText)
                .findFirst()
                .orElse("")
                .strip();
    }

    private JenkinsRule.WebClient webClient(String user) throws Exception {
        return j.createWebClient().withJavaScriptEnabled(false).login(user);
    }
}
