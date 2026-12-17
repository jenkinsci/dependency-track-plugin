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

import edu.umd.cs.findbugs.annotations.NonNull;
import hudson.Extension;
import hudson.model.Run;
import java.util.List;
import java.util.stream.Stream;
import jenkins.model.details.Detail;
import jenkins.model.details.DetailFactory;
import org.jenkinsci.plugins.DependencyTrack.model.SeverityDistribution;
import org.kohsuke.accmod.Restricted;
import org.kohsuke.accmod.restrictions.NoExternalUse;
import org.kohsuke.stapler.Stapler;
import org.kohsuke.stapler.StaplerRequest2;

/**
 * Shows the vulnerabilities and policy violations of a build in the details of the new build page, each linking to its
 * report. The classic build page shows them in the {@code summary.jelly} of {@link ResultAction} and
 * {@link ViolationsRunAction}.
 */
@Extension
@Restricted(NoExternalUse.class)
public final class ResultDetailFactory extends DetailFactory<Run> {

    @Override
    public Class<Run> type() {
        return Run.class;
    }

    @NonNull
    @Override
    public List<? extends Detail> createFor(@NonNull Run target) {
        Run<?, ?> run = target;
        return Stream.concat(
                run.getActions(ResultAction.class).stream().map(action -> new ResultDetail(run, action, findings(action))),
                run.getActions(ViolationsRunAction.class).stream().map(action -> new ResultDetail(run, action, violations(action)))
        ).toList();
    }

    private static String findings(ResultAction action) {
        int total = action.getFindings() != null ? action.getFindings().size() : 0;
        SeverityDistribution distribution = action.getSeverityDistribution();
        if (distribution != null && distribution.getCritical() + distribution.getHigh() > 0) {
            return Messages.ResultDetail_Findings_Severe(action.getNameOrId(), total, distribution.getCritical(), distribution.getHigh());
        }
        return Messages.ResultDetail_Findings(action.getNameOrId(), total);
    }

    private static String violations(ViolationsRunAction action) {
        int total = action.getViolations() != null ? action.getViolations().size() : 0;
        return Messages.ResultDetail_Violations(action.getNameOrId(), total);
    }

    private static final class ResultDetail extends Detail {

        private final AbstractRunAction action;
        private final String displayName;

        ResultDetail(Run<?, ?> run, AbstractRunAction action, String displayName) {
            super(run);
            this.action = action;
            this.displayName = displayName;
        }

        @Override
        public String getIconClassName() {
            return action.getIconFileName();
        }

        @Override
        public String getDisplayName() {
            return displayName;
        }

        @Override
        public String getLink() {
            StaplerRequest2 req = Stapler.getCurrentRequest2();
            String contextPath = req != null ? req.getContextPath() : "";
            return contextPath + "/" + ((Run<?, ?>) getObject()).getUrl() + action.getUrlName() + "/";
        }
    }
}
