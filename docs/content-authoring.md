# Content authoring

Edit the JSON dataset, keep IDs stable, and run `python -m app.cli validate` before import. Each transition has exactly one source state, destination state and technique, and zero or one reaction. Attach prerequisite and concept IDs only when the referenced records exist. Keep unassessed ratings null. Mark new records DRAFT. Use `DEPRECATED` through an explicit content edit or the importer's explicit deprecate-removed option; do not remove graph data with broad deletion.

Do not add an instructional URL, attribution, license or VERIFIED status without checking the source. Illustrations should have descriptive alt text and distinguish generated diagrams from verified instructional photographs.
