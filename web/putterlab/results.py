"""Result containers."""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from .config import Config


@dataclass
class Phases:
    i_a0: int      # address window start
    i_a1: int      # address window end (integration starts here, velocity zero)
    i_s: int
    i_top: int
    i_imp: int
    i_end: int

    def as_dict(self) -> dict:
        return dict(self.__dict__)


@dataclass
class Track:
    t: np.ndarray
    pos: np.ndarray        # m, target-line frame, origin at address
    vel: np.ndarray        # m/s
    yaw: np.ndarray        # deg, + left of target line
    pitch: np.ndarray      # deg, + adds loft
    a_world: np.ndarray    # m/s^2, gravity removed
    phases: Phases
    quality: dict = field(default_factory=dict)
    roll: np.ndarray | None = None   # deg, rotation about the face normal. + raises the left side (seen from behind)


@dataclass
class StrokeResult:
    head: Track
    grip: Track | None
    metrics: dict
    derived: dict
    flags: list
    quality: dict
    timing: dict
    cfg: Config
