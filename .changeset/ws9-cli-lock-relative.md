---
'cascivo': patch
---

`cascivo.lock` now records file keys as project-relative POSIX paths, so a committed lock keeps
working after a clone or a move (`doctor --drift` no longer reports every file missing). Older
locks with absolute keys are read and rewritten as relative on the next write. `cascivo update`
now refreshes the lock hashes of the files it writes, keeps the recorded version when it skips a
conflicted file, records the lock on the two-way fallback path too, and exits with code 1 for a
missing or unknown component.
