"""Wire contract between the engine and any UI. The JSON Schema in schema/ is generated from here."""
from __future__ import annotations

from pydantic import BaseModel as _Base
from pydantic import ConfigDict, Field


class BaseModel(_Base):
    model_config = ConfigDict(extra="forbid")


class Series(BaseModel):
    """Time series for one stroke. Time is in ms relative to impact, so strokes overlay directly."""
    t_ms: list[float]
    speed_m_s: list[float]
    accel_m_s2: list[float] = Field(description="Along-path acceleration from the speed profile, smoothed")
    jerk_m_s3: list[float] = Field(description="Along-path jerk from the speed profile, smoothed")
    face_yaw_deg: list[float] = Field(description="+ is left of the target line, zero at address")
    face_pitch_deg: list[float] = Field(description="+ adds loft, zero at address")
    face_roll_deg: list[float] = Field(description="Twist about the face normal, zero at address. + raises the left side seen from behind")
    x_mm: list[float] = Field(description="Position along the target line, from address")
    y_mm: list[float] = Field(description="Position across the target line, + left")
    z_mm: list[float] | None = Field(default=None, description="Head height above the set-up position, + up. Estimated from the accelerometer, about 3 mm of error")
    grip_x_mm: list[float] | None = Field(default=None, description="Handle position along the target line, from address. Only with a grip sensor")
    grip_y_mm: list[float] | None = Field(default=None, description="Handle position across the target line, + left. Only with a grip sensor")


class PhaseTimes(BaseModel):
    start_ms: float
    top_ms: float
    impact_ms: float
    end_ms: float


class Flag(BaseModel):
    code: str = Field(description="Stable machine name, such as start_line, tempo, loft, decel, pace")
    level: str = Field(description="info, warn or error")
    text: str


class Stroke(BaseModel):
    id: str
    valid: bool
    metrics: dict[str, float]
    derived: dict[str, float]
    flags: list[Flag]
    phases: PhaseTimes
    series: Series
    quality: dict[str, float | bool | str] = {}


class Setup(BaseModel):
    distance_m: float
    stimp_ft: float
    face_weight: float
    make_tolerance_deg: float
    cup_diameter_mm: float
    ball_diameter_mm: float
    pace_tolerance_m: float
    tempo_band: list[float] = Field(min_length=2, max_length=2)
    dynamic_loft_band_deg: list[float] = Field(min_length=2, max_length=2)


class SessionOut(BaseModel):
    setup: Setup
    units: dict[str, str]
    strokes: list[Stroke]


class StrokeSummary(BaseModel):
    """A stroke without its time series. Used for history, where only scalars are needed."""
    id: str
    valid: bool
    metrics: dict[str, float]
    derived: dict[str, float]


class HistorySession(BaseModel):
    label: str
    setup: Setup
    strokes: list[StrokeSummary]


class HistoryOut(BaseModel):
    sessions: list[HistorySession]


class Player(BaseModel):
    id: str
    name: str
    sessions: list[HistorySession]


class RosterOut(BaseModel):
    players: list[Player]


class Contract(BaseModel):
    """Root of the schema file. Only exists so every wire type is generated into TypeScript."""
    session: SessionOut
    history: HistoryOut
    roster: RosterOut
