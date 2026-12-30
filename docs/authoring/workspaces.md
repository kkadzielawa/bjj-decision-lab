# Workspace persistence

The workspace store writes one JSON document per workspace. IDs are generated as `ws-` followed by 32 lowercase hexadecimal characters. The API accepts an ID, never a path; malformed IDs and symlink workspace files are rejected.

The document includes the name, description, creation and modification times, base content version and fingerprint, a base dataset snapshot, a candidate dataset snapshot, the revision, and package provenance. Workspace files use mode `0600`; the store directory and lock directory use `0700`.

Each workspace has a separate OS file lock, which coordinates threads and processes on the local Linux host. Updates compare the caller's expected revision while holding the lock, write a complete replacement to a temporary file in the same directory, flush it, call `fsync`, atomically replace the prior file, and sync the directory. A stale expected revision returns a conflict. Failed replacement leaves the prior workspace file intact.

The Docker Compose service mounts the named `authoring_workspaces` volume at `/var/lib/bjjdl/workspaces`. Back up that volume separately from canonical JSON and Neo4j. Removing a workspace requires its current revision. No workspace operation edits the canonical file.
