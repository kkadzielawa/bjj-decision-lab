# Stage 4 user guide: Curriculum Coverage

Open **Coverage** inside a local Authoring Studio workspace. Choose the snapshot in **Analyze snapshot**:

- **Workspace candidate** reads the current draft revision.
- **Workspace baseline** reads the immutable dataset saved when that workspace was created.
- **Canonical** reads the current canonical JSON.

The dashboard shows whether all 18 families named by the controlled no-gi profile have an exact active position mapping, which perspectives meet profile targets, graph connectivity, and findings. A family labelled missing has no matching active exact-ID mapping. Coverage results do not make curriculum edits.

Filter findings by search phrase, priority, category, family, perspective, or editorial status. Use **Previous** and **Next** to page through results. Findings include evidence and a suggested review; open the linked state, position, transition, or other entity editor to inspect the existing data. A flagged item is a review cue and does not direct automatic changes.

**Compare baseline and candidate** compares both saved workspace snapshots at the displayed revision. It shows resolved, introduced, and remaining finding signatures alongside per-family state and transition deltas. If the workspace baseline is stale relative to current canonical data, the report labels that state and continues to compare the workspace's actual saved baseline.

**Download JSON** and **Download Markdown** create deterministic exports for the selected snapshot. The JSON includes the profile version, dataset fingerprint, workspace revision where applicable, full state/reaction detail, connectivity results, and findings. The exports are downloads only; they do not publish a candidate, update canonical JSON, or write Neo4j data.

When an analysis reaches a documented state, transition, or recovery-work limit, the dashboard says the analysis is partial and reports the bound. Recovery routes are searched to the profile's configured depth. Read the [coverage explanation](curriculum-coverage.md) and [profile format](coverage-profile-format.md) for metric definitions.
