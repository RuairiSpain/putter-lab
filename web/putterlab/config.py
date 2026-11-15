"""Every tunable lives here. Nothing in the analysis hard-codes a threshold."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field

G = 9.80665
FT = 0.3048
CUP_DIAMETER_M = 0.1080     # 4.25 in
BALL_DIAMETER_M = 0.04267   # 1.68 in, minimum legal


@dataclass
class Putter:
    static_loft_deg: float = 3.5
    # Vector from the head sensor to the face centre, in the SENSOR frame (metres).
    # Sensor mounted behind the head with X along the face normal: (distance, 0, 0).
    # Measure it. A wrong value biases path angle by roughly (omega * lever) / speed.
    sensor_to_face_m: tuple = (0.08, 0.0, 0.0)


@dataclass
class Green:
    stimp_ft: float = 10.0
    # Ball speed leaving a Stimpmeter. USGA toolkit quotes 6.4 ft/s. Some sources use 6 ft/s.
    release_speed_m_s: float = 1.95


@dataclass
class Shot:
    distance_m: float = 3.0
    # Ball speed / head speed. Published centre-strike values for putters are about 1.6 to 1.7.
    # Calibrate with video ball speed for your putter.
    impact_ratio: float = 1.65
    # Share of start direction set by face angle. Sources range from 0.80 to 0.92.
    face_weight: float = 0.83


@dataclass
class Detect:
    still_gyro_dps: float = 4.0
    still_acc_g: float = 0.04
    min_still_s: float = 0.5
    onset_pad_s: float = 0.05
    end_still_s: float = 0.2
    end_gyro_dps: float = 4.0
    end_acc_m_s2: float = 0.35


@dataclass
class Bands:
    tempo: tuple = (1.8, 2.2)             # tour putting range, backswing:forward
    dynamic_loft_deg: tuple = (3.0, 4.0)  # commonly quoted impact loft window
    decel_at_impact_m_s2: float = -0.5    # more negative than this = decelerating through the ball
    pace_tolerance_m: float = 0.5
    grip_gap_warn_deg: float = 1.5       # head and grip rotation disagree by more than this = loose sensor
    handle_loss_warn_pct: float = 15.0   # handle slows by more than this before impact


@dataclass
class Config:
    rate_hz: float = 200.0
    kp: float = 0.0                 # gravity correction gain. 0 = pure gyro. See REVIEW.md.
    use_lever_arm: bool = True
    robust_time: bool = True
    putter: Putter = field(default_factory=Putter)
    green: Green = field(default_factory=Green)
    shot: Shot = field(default_factory=Shot)
    detect: Detect = field(default_factory=Detect)
    bands: Bands = field(default_factory=Bands)

    def to_dict(self) -> dict:
        return asdict(self)


def apply_overrides(cfg: Config, overrides: dict, _path: str = "") -> Config:
    """Set values from a nested dict such as {"shot": {"face_weight": 0.9}, "kp": 0.0}.

    Lists become tuples where the default is a tuple. Unknown names raise ValueError, so a typo cannot pass silently.
    """
    for k, v in overrides.items():
        if not hasattr(cfg, k) or k.startswith("_"):
            raise ValueError(f"Unknown setting: {_path}{k}")
        cur = getattr(cfg, k)
        if isinstance(v, dict):
            if not hasattr(cur, "__dataclass_fields__"):
                raise ValueError(f"Setting {_path}{k} does not take a group of values")
            apply_overrides(cur, v, f"{_path}{k}.")
        elif isinstance(cur, tuple):
            if not isinstance(v, (list, tuple)) or len(v) != len(cur):
                raise ValueError(f"Setting {_path}{k} needs {len(cur)} numbers")
            setattr(cfg, k, tuple(float(x) for x in v))
        elif isinstance(cur, bool):
            setattr(cfg, k, bool(v))
        elif isinstance(cur, (int, float)):
            if isinstance(v, bool) or not isinstance(v, (int, float)):
                raise ValueError(f"Setting {_path}{k} needs a number")
            setattr(cfg, k, float(v))
        else:
            raise ValueError(f"Setting {_path}{k} cannot be changed")
    return cfg
