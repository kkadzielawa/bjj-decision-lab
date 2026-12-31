#!/usr/bin/env python3
"""Measure bounded authoring graph projections without writing draft data to Neo4j."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import statistics
import sys
import time
import tracemalloc
from typing import Any

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.authoring.graph import GRAPH_DEFAULT_DEPTH, GRAPH_DEFAULT_NODES, GRAPH_DEFAULT_TRANSITIONS
from app.authoring.graph import GRAPH_MAX_DEPTH, GRAPH_MAX_NODES, GRAPH_MAX_TRANSITIONS
from app.authoring.graph import GraphFilters, WorkspaceGraphProjectionService
from app.authoring.models import WorkspaceDocument
from app.authoring.validation import dataset_fingerprint, normalized_dataset
from app.domain.models import KnowledgeDataset, Position, State, Technique, Transition
from app.services.knowledge_importer import load_dataset


def synthetic_dataset(state_count: int = 500, transition_count: int = 3_000) -> KnowledgeDataset:
    states = [
        State(
            id=f"benchmark-state-{index:04d}",
            name=f"Benchmark State {index:04d}",
            position_id="benchmark-position",
            perspective="NEUTRAL",
            category="STABLE_POSITION",
            terminal=False,
        )
        for index in range(state_count)
    ]
    transitions: list[Transition] = []
    for index in range(transition_count):
        source_index = 0 if index < min(200, transition_count) else index % state_count
        destination_index = (index + 1 + index // state_count) % state_count
        if destination_index == source_index:
            destination_index = (destination_index + 1) % state_count
        transitions.append(
            Transition(
                id=f"benchmark-transition-{index:05d}",
                source_state_id=states[source_index].id,
                destination_state_id=states[destination_index].id,
                technique_id="benchmark-technique",
                execution_notes="Synthetic performance measurement only.",
            )
        )
    return KnowledgeDataset(
        schema_version="1.0.0",
        content_version="benchmark-synthetic-v1",
        positions=[
            Position(
                id="benchmark-position",
                name="Benchmark position",
                category="GUARD",
            )
        ],
        states=states,
        reactions=[],
        techniques=[
            Technique(
                id="benchmark-technique",
                name="Benchmark movement",
                category="SWEEP",
            )
        ],
        transitions=transitions,
    )


def workspace(dataset: KnowledgeDataset, identifier: str, revision: int = 1) -> WorkspaceDocument:
    fingerprint = dataset_fingerprint(dataset)
    from datetime import UTC, datetime

    now = datetime.now(UTC)
    return WorkspaceDocument(
        id=f"ws-{identifier:0<32}"[:35],
        name="Graph benchmark",
        description="In-memory performance fixture.",
        base_content_version=dataset.content_version,
        base_fingerprint=fingerprint,
        base_dataset=dataset,
        candidate_dataset=dataset,
        revision=revision,
        created_at=now,
        modified_at=now,
    )


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    return ordered[max(0, math.ceil(fraction * len(ordered)) - 1)]


def sample_projection(
    service: WorkspaceGraphProjectionService,
    draft: WorkspaceDocument,
    *,
    mode: str,
    depth: int,
    expanded: list[str],
    filters: GraphFilters | None,
    repeats: int,
) -> dict[str, Any]:
    durations: list[float] = []
    peak_bytes = 0
    last: dict[str, Any] | None = None
    errors = 0
    for _ in range(repeats):
        tracemalloc.start()
        started = time.perf_counter()
        try:
            last = service.project(
                draft,
                mode=mode,
                direction="BOTH",
                root_state_id=draft.candidate_dataset.states[0].id,
                expanded_state_ids=expanded,
                max_depth=depth,
                node_limit=GRAPH_MAX_NODES,
                transition_limit=GRAPH_MAX_TRANSITIONS,
                filters=filters,
            )
        except Exception:
            errors += 1
            raise
        finally:
            durations.append((time.perf_counter() - started) * 1_000)
            _, peak = tracemalloc.get_traced_memory()
            peak_bytes = max(peak_bytes, peak)
            tracemalloc.stop()
    assert last is not None
    return {
        "mode": mode,
        "depth": depth,
        "expanded_state_count": len(expanded),
        "filters": filters.__dict__ if filters else {},
        "returned_states": len(last["states"]),
        "returned_transitions": len(last["transitions"]),
        "truncated": last["truncated"],
        "truncation_reason": last["truncation_reason"],
        "samples": repeats,
        "errors": errors,
        "median_ms": round(statistics.median(durations), 3),
        "p95_ms": round(percentile(durations, 0.95), 3),
        "max_ms": round(max(durations), 3),
        "tracemalloc_peak_bytes": peak_bytes,
    }


def sample_runtime(url: str, repeats: int) -> list[dict[str, Any]]:
    operations = {
        "runtime_outgoing_transitions": (
            '{ outgoingTransitions(stateId:"closed-guard-bottom") { id } }',
            "outgoingTransitions",
        ),
        "runtime_neighborhood_depth_two": (
            '{ graphNeighborhood(stateId:"closed-guard-bottom",depth:2,direction:"BOTH") '
            "{ states { id } transitions { transition { id } } truncated } }",
            "graphNeighborhood",
        ),
    }
    results: list[dict[str, Any]] = []
    with httpx.Client(timeout=20) as client:
        for name, (query, response_key) in operations.items():
            durations: list[float] = []
            errors = 0
            count: int | None = None
            for _ in range(repeats):
                started = time.perf_counter()
                try:
                    response = client.post(url, json={"query": query})
                    response.raise_for_status()
                    payload = response.json()
                    if payload.get("errors"):
                        raise RuntimeError(json.dumps(payload["errors"]))
                    data = payload["data"][response_key]
                    count = (
                        len(data) if isinstance(data, list) else len(data.get("transitions", []))
                    )
                except Exception:
                    errors += 1
                    raise
                finally:
                    durations.append((time.perf_counter() - started) * 1_000)
            results.append(
                {
                    "operation": name,
                    "returned_count": count,
                    "samples": repeats,
                    "errors": errors,
                    "median_ms": round(statistics.median(durations), 3),
                    "p95_ms": round(percentile(durations, 0.95), 3),
                    "max_ms": round(max(durations), 3),
                }
            )
    return results


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--canonical",
        type=Path,
        default=Path(__file__).parents[1] / "knowledge" / "curriculum.json",
    )
    parser.add_argument("--repeats", type=int, default=20)
    parser.add_argument("--runtime-url", default="")
    arguments = parser.parse_args()
    if arguments.repeats < 3 or arguments.repeats > 100:
        parser.error("--repeats must be between 3 and 100")

    datasets = {
        "canonical": normalized_dataset(load_dataset(arguments.canonical)),
        "synthetic_500_states_3000_transitions": synthetic_dataset(),
    }
    service = WorkspaceGraphProjectionService()
    benchmarks: list[dict[str, Any]] = []
    for name, dataset in datasets.items():
        draft = workspace(
            dataset, "benchmark-canonical" if name == "canonical" else "benchmark-synthetic"
        )
        root = dataset.states[0].id
        eligible = sorted(item.id for item in dataset.transitions if item.source_state_id == root)
        neighbors = [
            item.destination_state_id
            for item in sorted(dataset.transitions, key=lambda row: row.id)
            if item.source_state_id == root
        ]
        expanded = list(dict.fromkeys([root, *neighbors[:9]]))
        for label, depth, expansion, mode, filters in (
            ("depth_one", 1, [root], "CANDIDATE", None),
            ("depth_two_expansion", 2, expanded, "CANDIDATE", None),
            ("maximum_depth_expansion", GRAPH_MAX_DEPTH, expanded, "CANDIDATE", None),
            ("comparison", GRAPH_DEFAULT_DEPTH, expanded, "COMPARISON", None),
            (
                "filtered",
                GRAPH_DEFAULT_DEPTH,
                expanded,
                "CANDIDATE",
                GraphFilters(technique_category="SWEEP", practitioner_initiated=True),
            ),
            (
                "revision_refresh",
                GRAPH_DEFAULT_DEPTH,
                expanded,
                "CANDIDATE",
                None,
            ),
        ):
            if label == "revision_refresh":
                draft = draft.model_copy(update={"revision": draft.revision + 1})
            measured = sample_projection(
                service,
                draft,
                mode=mode,
                depth=depth,
                expanded=expansion,
                filters=filters,
                repeats=arguments.repeats,
            )
            measured["scenario"] = label
            measured["dataset"] = name
            measured["dataset_states"] = len(dataset.states)
            measured["dataset_transitions"] = len(dataset.transitions)
            measured["eligible_transitions"] = len(eligible)
            benchmarks.append(measured)

    result: dict[str, Any] = {
        "measurements": benchmarks,
        "limits": {
            "default_depth": GRAPH_DEFAULT_DEPTH,
            "maximum_depth": GRAPH_MAX_DEPTH,
            "default_nodes": GRAPH_DEFAULT_NODES,
            "maximum_nodes": GRAPH_MAX_NODES,
            "default_transitions": GRAPH_DEFAULT_TRANSITIONS,
            "maximum_transitions": GRAPH_MAX_TRANSITIONS,
        },
        "runtime_graphql": sample_runtime(arguments.runtime_url, arguments.repeats)
        if arguments.runtime_url
        else [],
        "resource_measurement": "Python tracemalloc peak per measured projection, not total process RSS.",
    }
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
