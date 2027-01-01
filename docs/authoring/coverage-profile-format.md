# Coverage profile format

A coverage profile is a versioned JSON document validated against the strict Pydantic model and [JSON Schema](schemas/curriculum-coverage-profile.schema.json). Profiles declare rulesets, preferred and excluded family labels, exact existing position IDs, perspectives, metric minima, expected reaction IDs, entry and goal IDs, recovery destinations, editorial required fields, technique-category roles, and movement preferences.

`position_ids` are identifier mappings, not aliases. An empty list means the named family has no position record mapped yet, so the analyzer reports that family as missing. The analyzer never guesses a match from display names, descriptions, or aliases. Reaction expectations likewise use exact reaction IDs. If an expected reaction ID is absent from the dataset, the report retains the ID and reports the missing expectation.

Metric records contain `applicable` and `minimum`. Applicable metrics report `TARGET_MET`, `LIMITED`, `MISSING`, or `UNKNOWN`. `UNKNOWN` is used when the metric cannot be classified because outgoing transitions use technique categories not mapped to profile roles. `NOT_APPLICABLE` is used only when the profile explicitly sets `applicable` to false. Documentation minima are percentages; option and reaction metrics count recorded eligible records or distinct IDs as stated in report evidence.

`technique_roles` maps project category strings to named option families. Categories may map to multiple roles (for example, a recovery action can also be defensive); a category not present in a role map is counted as unclassified. The profile does not rename domain categories.

`movement_preferences` contain descriptive preference text. They do not convert a null rating into an assessed value and they do not represent safety or medical advice. `recovery_search_depth` limits graph traversal. `editorial_required_fields` only checks that selected content fields are populated; it does not infer quality or reviewer approval.

The supplied [controlled no-gi profile](../../backend/app/authoring/profiles/controlled-no-gi.json) is version 1.0.0. It maps the nine existing applicable position IDs and declares nine additional named families without ID mappings. Update this profile through an explicit version change when its targets or semantics change.
