# Curriculum coverage analysis

The Coverage dashboard analyzes one complete canonical or workspace JSON snapshot. It does not use the bounded Draft Graph projection and it does not read or write Neo4j. Candidate, baseline, and canonical modes are labelled with their dataset fingerprint and workspace revision. Workspace requests require the expected revision; a stale request returns the existing revision conflict response.

## Coverage layers

- **Structural integrity** uses the shared domain validator and reports errors separately from coverage findings.
- **Profile coverage** checks declared position families and perspectives against numeric minima for offense, defense, retention, reaction response, chaining, recovery, and documentation. A family without a canonical position ID remains a visible missing family. State categories and profile category mappings are exact; unclassified transition categories remain unknown.
- **Editorial readiness** checks only the fields declared in the profile. It measures field presence and does not claim that an instructor verified the content.
- **Connectivity** reports weak and strong components, entry reachability, goal reachability, isolated states, dead ends, recovery routes, and high-degree states. Recovery paths are bounded to the declared profile depth. Hubs include depth-four reachable family counts; other degree rows leave that expensive value null.
- **Reuse observations** identify unused ontology records, exact-signature transition duplicates, normalized name collisions, and unreferenced media or sources. These are review cues, not automatic merge or deletion decisions.

Findings use stable semantic signatures, deterministic ordering, profile priority, evidence, expectation text, and suggested review actions. JSON keys and array ordering are stable for an identical snapshot. Markdown and JSON exports include the selected dataset fingerprint. Coverage findings do not mutate data.

## API and artifacts

The protected GraphQL API exposes profile listing, full dashboard reports, paged state and finding results, state detail, connectivity, workspace baseline/candidate comparison, and deterministic JSON or Markdown export. Dashboard filters cover query text, priority, category, position family, perspective, entity type, and editorial status. The exported report shape is described by [the report schema](schemas/curriculum-coverage-report.schema.json); the profile contract is described by [the profile schema](schemas/curriculum-coverage-profile.schema.json).

The initial controlled no-gi profile lives at [`backend/app/authoring/profiles/controlled-no-gi.json`](../../backend/app/authoring/profiles/controlled-no-gi.json). Its format and exact-ID rules are documented in [coverage profile format](coverage-profile-format.md). The current canonical run is captured in the [baseline JSON report](../audits/controlled-no-gi-coverage-baseline.json) and [human-readable summary](../audits/controlled-no-gi-coverage-baseline.md).

Regenerate authoring schemas and the reference catalog after domain or canonical changes:

```bash
cd backend
.venv/bin/python scripts/generate_authoring_artifacts.py
.venv/bin/python scripts/generate_coverage_report.py
```

The synthetic scalability harness can be run with:

```bash
cd backend
.venv/bin/python scripts/benchmark_curriculum_coverage.py
```

## Interpretation limits

The profile defines this project's intended coverage targets. It is not a universal BJJ curriculum, a medical or safety judgment, or an instructor certification. A missing expected family means the profile's explicit identifiers do not resolve to an active canonical position; it does not authorize the tool to invent that position. Unknown movement values and unmapped technique categories are kept distinct from negative values and unmet numeric targets.
