#!/usr/bin/env python3
"""Minimal zero-dependency progress reporter for Chaos theme CLI tools.

Writes to stderr so stdout remains clean for pipes and scripts.
Supports three modes via `add_progress_args(parser)`:
  - auto   (default): live single-line bar on interactive TTYs (silent in CI / pipes)
  - always (--progress): live bar on TTY, clean newline milestones on non-TTY
  - never  (--no-progress): silent
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from typing import Iterable, Iterator, TextIO, TypeVar

T = TypeVar("T")


def add_progress_args(parser: argparse.ArgumentParser) -> None:
    """Register --progress[=auto|always|never] and --no-progress on `parser`."""
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--progress",
        nargs="?",
        const="always",
        default="auto",
        choices=("auto", "always", "never"),
        help="progress display: auto (TTY only, default), always, or never",
    )
    group.add_argument(
        "--no-progress",
        dest="progress",
        action="store_const",
        const="never",
        help="disable progress display (alias for --progress=never)",
    )


def format_elapsed(seconds: float) -> str:
    seconds = max(0.0, seconds)
    ms = int(round(seconds * 1000))
    if ms < 1000:
        return f"{ms}ms"
    if seconds < 9.995:
        return f"{seconds:.2f}s"
    if seconds < 59.95:
        return f"{seconds:.1f}s"
    mins, secs = divmod(int(round(seconds)), 60)
    if mins < 60:
        return f"{mins}m{secs:02d}s"
    hours, mins = divmod(mins, 60)
    return f"{hours}h{mins:02d}m{secs:02d}s"


def report_elapsed(start: float, stream: TextIO | None = None) -> None:
    """Print total wall-clock duration since `start` (from `time.monotonic()`)."""
    out = stream or sys.stderr
    out.write(f"Elapsed: {format_elapsed(time.monotonic() - start)}\n")
    out.flush()


class Progress:
    """Throttled progress bar (TTY) / milestone logger (non-TTY) on stderr."""

    def __init__(
        self,
        label: str,
        total: int = 0,
        mode: str = "auto",
        unit: str = "",
        stream: TextIO | None = None,
        bar_width: int = 20,
    ) -> None:
        self.label = label
        self.total = max(0, int(total))
        self.unit = unit
        self.stream = stream or sys.stderr
        self.bar_width = bar_width
        self.current = 0
        self._start = time.monotonic()
        self._last_render = 0.0
        self._last_pct_step = -1
        self._dirty = False

        env_mode = os.environ.get("CHAOS_PROGRESS", "").strip().lower()
        effective = mode if mode != "auto" or env_mode not in ("always", "never") else env_mode

        is_tty = bool(getattr(self.stream, "isatty", lambda: False)())
        in_ci = bool(os.environ.get("CI"))
        if effective == "never":
            self.enabled = False
        elif effective == "always":
            self.enabled = True
        else:
            self.enabled = is_tty and not in_ci
        self.interactive = self.enabled and is_tty

    def __enter__(self) -> Progress:
        self._start = time.monotonic()
        if self.interactive:
            self._render(force=True)
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    def set_detail(self, detail: str) -> None:
        if self.interactive:
            self._render(force=True, detail=detail)

    def update(self, n: int = 1, detail: str = "") -> None:
        self.current += n
        if not self.enabled:
            return
        self._render(force=False, detail=detail)

    def iter(self, iterable: Iterable[T], total: int | None = None) -> Iterator[T]:
        if total is not None:
            self.total = max(0, int(total))
        elif self.total == 0:
            try:
                self.total = len(iterable)  # type: ignore[arg-type]
            except TypeError:
                pass
        for item in iterable:
            yield item
            self.update(1)

    def close(self) -> None:
        if not self.enabled:
            return
        if self.interactive:
            if self._dirty:
                self.stream.write("\r\x1b[K")
                self.stream.flush()
                self._dirty = False
        elif self.current > 0:
            self.stream.write(self._format_line(with_bar=False) + "\n")
            self.stream.flush()

    def _format_line(self, detail: str = "", with_bar: bool = True) -> str:
        elapsed = format_elapsed(time.monotonic() - self._start)
        unit_suffix = f" {self.unit}" if self.unit else ""
        if self.total > 0:
            ratio = min(1.0, self.current / self.total)
            pct = int(ratio * 100)
            if with_bar:
                filled = int(round(ratio * self.bar_width))
                bar = "#" * filled + "-" * (self.bar_width - filled)
                line = f"{self.label} [{bar}] {self.current}/{self.total}{unit_suffix} ({pct}%) {elapsed}"
            else:
                line = f"{self.label}: {self.current}/{self.total}{unit_suffix} ({pct}%) [{elapsed}]"
        else:
            sep = " " if with_bar else ": "
            ts = elapsed if with_bar else f"[{elapsed}]"
            line = f"{self.label}{sep}{self.current}{unit_suffix} {ts}"
        return f"{line} {detail}" if detail else line

    def _render(self, force: bool = False, detail: str = "") -> None:
        now = time.monotonic()
        if self.interactive:
            if not force and (now - self._last_render) < 0.08:
                return
            self._last_render = now
            self.stream.write(f"\r\x1b[K{self._format_line(detail, with_bar=True)}")
            self.stream.flush()
            self._dirty = True
        else:
            # Non-TTY fallback (--progress=always): emit clean newline milestones
            # every 20% or 2s without carriage returns.
            pct_step = int((self.current * 5) // self.total) if self.total > 0 else -1
            if not force and pct_step <= self._last_pct_step and (now - self._last_render) < 2.0:
                return
            if self.total > 0 and self.current >= self.total:
                return  # Emitted once in close()
            self._last_render = now
            if pct_step > self._last_pct_step:
                self._last_pct_step = pct_step
            self.stream.write(self._format_line(detail, with_bar=False) + "\n")
            self.stream.flush()
