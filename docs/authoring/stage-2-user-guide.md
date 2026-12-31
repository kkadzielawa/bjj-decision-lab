# Authoring Studio user guide

## Connect and choose a workspace

Open **Authoring Studio** from the app navigation. When authoring is enabled, enter the local API token and choose **Connect**. The token stays in page memory. If authoring is disabled, the screen explains that the local API operator must enable it.

Create a named workspace or select an existing one from **Active draft workspace**. Workspace details show the base canonical content version and fingerprint, revision, and timestamps. The Overview page shows entity counts, validation status and change totals. Use **Edit details** to rename a workspace. **Discard workspace** asks for confirmation and removes that draft workspace.

If the canonical dataset has changed since the workspace was created, the Studio displays a stale-baseline warning. Review the candidate and its baseline before continuing; the Studio does not rebase it automatically.

## Browse and edit records

Choose a section for Positions, States, Reactions, Techniques, Transitions, Prerequisites, Concepts, Media or Sources. Search by identifier, name or alias and narrow results by category, editorial status or lifecycle. Use the page controls to move through server-paged results.

Open a record to edit its domain fields and references. The identifier is shown as immutable for existing records. Cancel returns to the list; save writes a new workspace revision. Unknown ratings and nullable values remain explicit. Editorial review and runtime lifecycle are separate values.

For a lifecycle change, open the dependency panel and review affected records. The confirmation names the lifecycle action and its dependency impact. A revision conflict preserves the current form. Choose **Reload latest** to discard local form changes, or review the latest state and explicitly confirm a retry.

## Author a transition

Open **Transitions**, choose **New transition**, and enter a suggested or custom identifier. Search for the source state, technique and conditional destination. You may add an opponent reaction or mark the action practitioner initiated. Add applicable prerequisites, concepts, media and source references. Use the movement characteristics as subjective tactical descriptors; an Unknown value means it has not been assessed.

Review the relationship summary before saving. It presents the destination as a conditional outcome and does not promise success against resistance. The related-transition panel lists contextual alternatives when available.

## Import a knowledge package

Open **Import and Export**. Select a JSON package file or paste JSON into the editor, then choose **Preview package**. The preview shows metadata, additions, updates, deprecations, reactivations, unchanged rows, conflicts and backend findings. Preview does not change the workspace. A package with errors or conflicts cannot be applied.

For a valid preview, choose **Confirm and apply package** and confirm the prompt. The server checks the preview revision before applying. If the draft changes in between, preview it again against the latest revision. Incremental package imports are supported; full canonical dataset replacement is deferred.

## Validate, review and export

The **Validation** page groups backend findings into errors, warnings and information. Each finding links to its affected record when possible. Structural validity does not mean instructional content has been reviewed or verified.

The **Change Set** page compares the draft with its base snapshot. Filter by entity type and change category. Open a change to compare field values; the relationship section names added and removed references. This page has no publication action.

When backend validation passes, **Import and Export** can download a deterministic canonical candidate JSON file. The page displays the workspace revision, base fingerprint and content version. The download does not change canonical files or the active runtime graph. The reference catalog and incremental package schema are also downloadable there.

## If something fails

- **Authoring disabled:** ask the local API operator to enable the authoring service.
- **Unauthorized or expired token:** reconnect using the configured local token.
- **Validation or reference error:** follow the backend finding and keep the saved workspace revision unchanged until a valid edit is submitted.
- **Revision conflict:** reload the latest workspace or explicitly retry after reviewing the current revision.
- **Package error:** correct the package or resolve its conflict, then preview it again. Invalid previews do not alter the workspace.
- **Transport failure:** retain the form content and retry after the API is available.

## Screenshots

- [Workspace overview](screenshots/authoring-overview.png) and [mobile overview](screenshots/authoring-overview-mobile.png)
- [Entity list](screenshots/authoring-entity-list.png) and [state editor with dependencies](screenshots/authoring-state-editor.png)
- [Transition editor](screenshots/authoring-transition-editor.png)
- [Import and export](screenshots/authoring-import-export.png)
- [Validation findings](screenshots/authoring-validation.png)
- [Change set](screenshots/authoring-change-set.png)
