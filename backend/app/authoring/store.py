from __future__ import annotations

from contextlib import contextmanager
import fcntl
import os
from pathlib import Path
import re
import tempfile
from typing import Callable, Iterator

from app.authoring.models import WorkspaceDocument


WORKSPACE_ID_RE = re.compile(r"^ws-[0-9a-f]{32}$")


class WorkspaceNotFound(LookupError):
    pass


class RevisionConflict(RuntimeError):
    def __init__(self, expected: int, actual: int):
        self.expected = expected
        self.actual = actual
        super().__init__(f"workspace revision conflict: expected {expected}, current {actual}")


class InvalidWorkspaceId(ValueError):
    pass


class WorkspaceStore:
    """JSON workspace persistence with process locks and atomic replacement."""

    def __init__(self, root: str | Path):
        self.root = Path(root).expanduser().resolve()
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(self.root, 0o700)
        self.lock_dir = self.root / ".locks"
        self.lock_dir.mkdir(mode=0o700, exist_ok=True)
        os.chmod(self.lock_dir, 0o700)

    @staticmethod
    def _validate_id(workspace_id: str) -> None:
        if not WORKSPACE_ID_RE.fullmatch(workspace_id):
            raise InvalidWorkspaceId("invalid workspace identifier")

    def _path(self, workspace_id: str) -> Path:
        self._validate_id(workspace_id)
        return self.root / f"{workspace_id}.json"

    @contextmanager
    def _locked(self, workspace_id: str) -> Iterator[None]:
        self._validate_id(workspace_id)
        lock_path = self.lock_dir / f"{workspace_id}.lock"
        fd = os.open(lock_path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            yield
        finally:
            fcntl.flock(fd, fcntl.LOCK_UN)
            os.close(fd)

    def _read_unlocked(self, workspace_id: str) -> WorkspaceDocument:
        path = self._path(workspace_id)
        if path.is_symlink():
            raise InvalidWorkspaceId("workspace path must not be a symlink")
        try:
            payload = path.read_text(encoding="utf-8")
        except FileNotFoundError as exc:
            raise WorkspaceNotFound(workspace_id) from exc
        return WorkspaceDocument.model_validate_json(payload)

    def _atomic_write(self, document: WorkspaceDocument) -> None:
        path = self._path(document.id)
        fd, temp_name = tempfile.mkstemp(prefix=f".{document.id}.", suffix=".tmp", dir=self.root)
        temp_path = Path(temp_name)
        try:
            os.fchmod(fd, 0o600)
            payload = document.model_dump_json(indent=2).encode("utf-8") + b"\n"
            with os.fdopen(fd, "wb") as stream:
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temp_path, path)
            dir_fd = os.open(self.root, os.O_RDONLY | getattr(os, "O_DIRECTORY", 0))
            try:
                os.fsync(dir_fd)
            finally:
                os.close(dir_fd)
        except BaseException:
            try:
                temp_path.unlink(missing_ok=True)
            except OSError:
                pass
            raise

    def create(self, document: WorkspaceDocument) -> WorkspaceDocument:
        with self._locked(document.id):
            path = self._path(document.id)
            if path.exists() or path.is_symlink():
                raise FileExistsError(document.id)
            self._atomic_write(document)
        return document

    def get(self, workspace_id: str) -> WorkspaceDocument:
        with self._locked(workspace_id):
            return self._read_unlocked(workspace_id)

    def list(self, limit: int = 100, offset: int = 0) -> list[WorkspaceDocument]:
        if not 0 <= limit <= 100 or offset < 0:
            raise ValueError("limit must be 0..100 and offset must be non-negative")
        ids = sorted(path.stem for path in self.root.glob("ws-*.json") if path.is_file())
        results = []
        for workspace_id in ids[offset : offset + limit]:
            try:
                results.append(self.get(workspace_id))
            except WorkspaceNotFound:
                continue
        return sorted(results, key=lambda item: (item.created_at, item.id))

    def update(
        self,
        workspace_id: str,
        expected_revision: int,
        mutate: Callable[[WorkspaceDocument], WorkspaceDocument],
    ) -> WorkspaceDocument:
        with self._locked(workspace_id):
            current = self._read_unlocked(workspace_id)
            if current.revision != expected_revision:
                raise RevisionConflict(expected_revision, current.revision)
            updated = mutate(current)
            if updated.id != current.id:
                raise ValueError("workspace id is immutable")
            if updated.revision != current.revision + 1:
                raise ValueError("workspace mutation must increment revision exactly once")
            self._atomic_write(updated)
            return updated

    def discard(self, workspace_id: str, expected_revision: int) -> None:
        with self._locked(workspace_id):
            current = self._read_unlocked(workspace_id)
            if current.revision != expected_revision:
                raise RevisionConflict(expected_revision, current.revision)
            self._path(workspace_id).unlink()
            dir_fd = os.open(self.root, os.O_RDONLY | getattr(os, "O_DIRECTORY", 0))
            try:
                os.fsync(dir_fd)
            finally:
                os.close(dir_fd)
