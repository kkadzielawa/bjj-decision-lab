# Stage 3 user guide

## Local Docker preview

The dedicated Stage 3 Compose project uses the `bjjdl-stage3-acceptance` project name and its own Neo4j and workspace volumes. Its preview is available at `http://127.0.0.1:5183`; its GraphQL endpoint is `http://127.0.0.1:28080/graphql`. The operator enables local authoring and provides a private token in the environment file. Enter that token in the Studio connection form. The token stays in page memory.

Start or refresh the stack with `docker compose --project-name bjjdl-stage3-acceptance --env-file /path/to/private-stage3.env -f docker-compose.yml -f docker-compose.stage3.yml up -d --build`. Stop its containers with the same arguments and `down`; without `-v`, its draft workspaces and Neo4j data remain in their Stage 3 volumes. Never use the Stage 3 project name with another environment file if you intend to preserve that preview.

## Open a workspace graph

Connect to the local Authoring Studio, choose a workspace, and open **Draft Graph**. The heading shows the current workspace revision. The baseline panel shows the snapshot's canonical version and fingerprint. If canonical content has changed since the workspace began, the panel warns that the snapshot is stale.

Choose a starting state, direction, and movement depth. The candidate mode is selected by default. The first view expands the chosen root and keeps the projection small. Use the state inspector's **Expand branch** control to explore a selected state's neighbors. Double-clicking a canvas state also expands it. Use **Reset branches** to return to the root neighborhood.

## Compare a saved proposal

Choose **Baseline and candidate comparison** to see content changes. Read the legend before interpreting the edges: historical edges are dashed and unavailable in the candidate, while a proposed edge has its own instance when endpoints changed. Select the edge to inspect its previous and proposed endpoint values.

Turn off **Show unchanged** to focus the comparison view on changed records and their displayed edge endpoints. Choose **Workspace baseline snapshot** to inspect the original snapshot by itself or **Saved draft candidate** to inspect only currently eligible candidate movement.

## Filter the movement map

Open **Graph filters** and choose one or more values. Filters constrain which paths the traversal can follow, so they can reduce the connected neighborhood. Use **Clear filters** to restore the unfiltered view. Inversion `Unknown`, inversion `No`, and numeric ratings are separate values.

## Inspect or edit records

Select a state or transition in the canvas or the accessible record list. The inspector lists details and structural validation findings for that entity. Use its editor link to open the existing editor. Use **Create outgoing transition** or **Create incoming transition** to open the transition editor with the state preselected. Complete the required technique and destination fields and save in the editor.

The transition editor displays a local form summary for unsaved values and a separate saved graph preview for the current workspace revision. Unsaved form values do not alter the saved graph. After a successful save, the Studio returns to the graph and highlights the updated record.

## Understand limits and validation

The default view uses depth 2, up to 50 states, and up to 100 transitions. The largest request allows depth 4, 150 states, and 300 transitions. If the response is truncated, the message identifies the limiting budget. Narrow filters or expand a visible state to explore another neighborhood.

Validation markers identify structural findings such as missing outgoing movement or unavailable dependencies. They are not a claim that an instructor has reviewed or verified the instructional content.
