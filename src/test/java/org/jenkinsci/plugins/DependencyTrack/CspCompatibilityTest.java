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
import hudson.model.FreeStyleProject;
import java.util.List;
import jenkins.model.GlobalConfiguration;
import org.htmlunit.html.HtmlPage;
import org.jenkinsci.plugins.DependencyTrack.model.Analysis;
import org.jenkinsci.plugins.DependencyTrack.model.Component;
import org.jenkinsci.plugins.DependencyTrack.model.Finding;
import org.jenkinsci.plugins.DependencyTrack.model.Severity;
import org.jenkinsci.plugins.DependencyTrack.model.SeverityDistribution;
import org.jenkinsci.plugins.DependencyTrack.model.Violation;
import org.jenkinsci.plugins.DependencyTrack.model.ViolationState;
import org.jenkinsci.plugins.DependencyTrack.model.ViolationType;
import org.junit.jupiter.api.Test;
import org.jvnet.hudson.test.JenkinsRule;
import org.jvnet.hudson.test.junit.jupiter.WithJenkins;

import static org.assertj.core.api.Assertions.assertThat;

@WithJenkins
class CspCompatibilityTest {

    @Test
    void findingsAndViolationsPagesRenderWithVueRuntimeUnderEnforcedCsp(JenkinsRule j) throws Exception {
        GlobalConfiguration cspConfig = j.jenkins.getExtensionList(GlobalConfiguration.class).stream()
                .filter(c -> c.getClass().getName().equals("jenkins.security.csp.impl.CspConfiguration"))
                .findFirst()
                .orElseThrow();
        cspConfig.getClass().getMethod("setEnforce", boolean.class).invoke(cspConfig, true);

        FreeStyleProject project = j.createFreeStyleProject("dt-csp-test");
        FreeStyleBuild build = j.buildAndAssertSuccess(project);

        Component component = new Component("comp-1", "demo-lib", "org.example", "1.2.3", "pkg:maven/org.example/demo-lib@1.2.3");
        org.jenkinsci.plugins.DependencyTrack.model.Vulnerability vuln =
                new org.jenkinsci.plugins.DependencyTrack.model.Vulnerability(
                        "vuln-1", "NVD", "CVE-2026-0001", "Test Vulnerability", "Subtitle",
                        "Detailed description", "Upgrade component", Severity.CRITICAL, 0, 79, "XSS", List.of("GHSA-test-1234"));
        Finding finding = new Finding(component, vuln, new Analysis("EXPLOITABLE", false), "proj:comp-1:vuln-1");
        ResultAction resultAction = new ResultAction(List.of(finding), new SeverityDistribution(1));
        build.addAction(resultAction);

        Violation violation = new Violation("viol-1", ViolationType.SECURITY, ViolationState.FAIL, "No Critical", component);
        ViolationsRunAction violationsAction = new ViolationsRunAction(List.of(violation));
        build.addAction(violationsAction);
        build.save();

        try (JenkinsRule.WebClient webClient = j.createWebClient()) {
            HtmlPage findingsPage = webClient.getPage(build, "dependency-track-findings/");
            webClient.waitForBackgroundJavaScript(5000);

            String findingsCsp = findingsPage.getWebResponse().getResponseHeaderValue("Content-Security-Policy");
            assertThat(findingsCsp).isNotNull().doesNotContain("'unsafe-eval'");
            assertThat(findingsPage.getWebResponse().getContentAsString())
                    .contains("vue.runtime.min.js")
                    .doesNotContain("/vue.min.js");
            String findingsTableText = findingsPage.getHtmlElementById("findings-table").asNormalizedText();
            assertThat(findingsTableText)
                    .contains("demo-lib")
                    .contains("1.2.3")
                    .contains("CVE-2026-0001")
                    .contains("CWE-79 XSS")
                    .contains("Critical");

            HtmlPage violationsPage = webClient.getPage(build, "dependency-track-violations/");
            webClient.waitForBackgroundJavaScript(5000);

            String violationsCsp = violationsPage.getWebResponse().getResponseHeaderValue("Content-Security-Policy");
            assertThat(violationsCsp).isNotNull().doesNotContain("'unsafe-eval'");
            assertThat(violationsPage.getWebResponse().getContentAsString())
                    .contains("vue.runtime.min.js")
                    .doesNotContain("/vue.min.js");
            String violationsTableText = violationsPage.getHtmlElementById("findings-table").asNormalizedText();
            assertThat(violationsTableText)
                    .contains("demo-lib")
                    .contains("No Critical")
                    .contains("SECURITY")
                    .contains("Failure");
        }
    }
}
