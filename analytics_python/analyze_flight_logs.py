"""Analyze telemetry exported by browser_demo; writes a report and portable SVG plots."""
from __future__ import annotations

import argparse
import csv
from datetime import datetime, timezone
import json
import math
from pathlib import Path


def pick(row: dict[str, str], *names: str) -> str | None:
    lowered = {key.lower().strip(): value for key, value in row.items() if key}
    for name in names:
        value = lowered.get(name.lower())
        if value not in (None, ""):
            return value
    return None


def number(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def timestamp(value: str | None) -> float | None:
    parsed = number(value)
    if parsed is not None:
        return parsed
    if not value:
        return None
    try:
        text = value.strip().replace("Z", "+00:00")
        moment = datetime.fromisoformat(text)
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=timezone.utc)
        return moment.timestamp()
    except ValueError:
        return None


def read_log(source: Path) -> list[dict[str, object]]:
    with source.open("r", newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames:
            raise ValueError("CSV has no header row")
        records = []
        origin = None
        for index, row in enumerate(reader, start=2):
            raw_time = pick(row, "time_s", "time", "timestamp", "sim_time")
            time_value = timestamp(raw_time)
            if raw_time is None:
                raise ValueError(f"row {index} is missing a time value")
            if time_value is not None and raw_time and number(raw_time) is None:
                origin = time_value if origin is None else origin
                time_value -= origin
            raw_altitude = pick(row, "altitude_m", "altitude", "alt_m", "y", "z")
            if raw_altitude is None:
                raise ValueError(f"row {index} is missing altitude_m, altitude, y or z")
            altitude = number(raw_altitude)
            raw_speed = pick(row, "airspeed_m_s", "airspeed", "speed_m_s", "speed")
            speed = number(raw_speed)
            if raw_speed is None:
                velocity = [number(pick(row, axis, "v" + axis)) for axis in ("vx", "vy", "vz")]
                if all(value is not None for value in velocity):
                    speed = math.sqrt(sum(value * value for value in velocity if value is not None))
                else:
                    raise ValueError(f"row {index} is missing airspeed_m_s or velocity components")
            pitch_raw = pick(row, "pitch_deg", "pitch")
            roll_raw = pick(row, "roll_deg", "roll", "bank_deg")
            yaw_raw = pick(row, "yaw_deg", "yaw", "heading_deg")
            fuel_raw = pick(row, "fuel_pct", "fuel")
            records.append({
                "time_s": math.nan if time_value is None else time_value,
                "aircraft_id": pick(row, "aircraft_id", "aircraft", "vehicle_id", "id") or "Flight",
                "altitude_m": math.nan if altitude is None else altitude,
                "airspeed_m_s": math.nan if speed is None else speed,
                "pitch_deg": 0.0 if pitch_raw is None else (number(pitch_raw) if number(pitch_raw) is not None else math.nan),
                "roll_deg": 0.0 if roll_raw is None else (number(roll_raw) if number(roll_raw) is not None else math.nan),
                "yaw_deg": 0.0 if yaw_raw is None else (number(yaw_raw) if number(yaw_raw) is not None else math.nan),
                "fuel_pct": None if fuel_raw is None else (number(fuel_raw) if number(fuel_raw) is not None else math.nan),
                "phase": pick(row, "phase", "flight_phase") or "UNKNOWN",
            })
    if not records:
        raise ValueError("CSV has a header but no flight samples")
    return records


def make_report(records: list[dict[str, object]], args: argparse.Namespace, source: Path) -> dict[str, object]:
    finite = all(math.isfinite(float(row[key])) for row in records
                 for key in ("time_s", "altitude_m", "airspeed_m_s", "pitch_deg", "roll_deg", "yaw_deg"))
    finite = finite and all(row["fuel_pct"] is None or math.isfinite(float(row["fuel_pct"])) for row in records)
    by_aircraft: dict[str, list[dict[str, object]]] = {}
    for row in records:
        by_aircraft.setdefault(str(row["aircraft_id"]), []).append(row)
    monotonic = all(all(float(b["time_s"]) >= float(a["time_s"])
                        for a, b in zip(rows, rows[1:])) for rows in by_aircraft.values())
    speeds = [float(row["airspeed_m_s"]) for row in records]
    banks = [abs(float(row["roll_deg"])) for row in records]
    altitudes = [float(row["altitude_m"]) for row in records]
    checks = {
        "finite": finite,
        "time_monotonic_per_aircraft": monotonic,
        "speed_limit": all(math.isfinite(value) and 0 <= value <= args.max_speed for value in speeds),
        "bank_limit": all(math.isfinite(value) and value <= args.max_bank for value in banks),
        "altitude_limit": all(math.isfinite(value) and value >= args.min_altitude for value in altitudes),
        "fuel_limit": all(row["fuel_pct"] is None or
                           math.isfinite(float(row["fuel_pct"])) and 0 <= float(row["fuel_pct"]) <= 100
                           for row in records),
    }
    return {
        "result": "PASS" if all(checks.values()) else "FAIL",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_file": source.name,
        "samples": len(records),
        "aircraft": list(by_aircraft),
        "checks": checks,
        "limits": {"speed_m_s": args.max_speed, "bank_deg": args.max_bank,
                   "min_altitude_m": args.min_altitude},
        "summary": {"max_speed_m_s": max((v for v in speeds if math.isfinite(v)), default=None),
                    "max_abs_bank_deg": max((v for v in banks if math.isfinite(v)), default=None),
                    "min_altitude_m": min((v for v in altitudes if math.isfinite(v)), default=None),
                    "max_altitude_m": max((v for v in altitudes if math.isfinite(v)), default=None)},
    }


def make_svg(records: list[dict[str, object]]) -> str:
    width, height = 1080, 760
    left, right, panel_h, gap = 78, 1046, 194, 34
    fields = [("altitude_m", "Altitude (m)"), ("airspeed_m_s", "TAS (m/s)"),
              ("pitch_deg", "Pitch / roll / yaw (deg)")]
    groups: dict[str, list[dict[str, object]]] = {}
    for row in records:
        groups.setdefault(str(row["aircraft_id"]), []).append(row)
    colors = ["#d8a42f", "#a7bbb8", "#d27f56", "#9cae79", "#e3ddd0"]
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
             '<rect width="100%" height="100%" fill="#10151b"/>',
             '<text x="78" y="38" fill="#e6e4de" font-family="ui-monospace,monospace" font-size="20">AEROLAB / FLIGHT TEST</text>']
    finite_times = [float(row["time_s"]) for row in records if math.isfinite(float(row["time_s"]))]
    t_min = min(finite_times, default=0.0)
    t_max = max(finite_times, default=1.0)
    for panel, (field, label) in enumerate(fields):
        top = 62 + panel * (panel_h + gap)
        key_list = [field] if panel < 2 else ["pitch_deg", "roll_deg", "yaw_deg"]
        values = [float(row[key]) for row in records for key in key_list
                  if math.isfinite(float(row[key]))]
        if not values:
            continue
        lo, hi = min(values), max(values)
        if hi - lo < 1e-9:
            lo -= 1.0
            hi += 1.0
        pad = (hi - lo) * .12
        lo -= pad
        hi += pad
        parts.extend([f'<rect x="{left}" y="{top}" width="{right-left}" height="{panel_h}" fill="#171d24" stroke="#35404a"/>',
                      f'<text x="{left+10}" y="{top+19}" fill="#d8a42f" font-family="ui-monospace,monospace" font-size="12">{label}</text>'])
        for g in range(5):
            y = top + 28 + (panel_h - 45) * g / 4
            parts.append(f'<path d="M {left} {y:.1f} H {right}" stroke="#2b343d" stroke-width="1"/>')
        for group_index, (aircraft, rows) in enumerate(groups.items()):
            for series_index, key in enumerate(key_list):
                points = []
                for row in rows:
                    t = float(row["time_s"])
                    value = float(row[key])
                    if not math.isfinite(t) or not math.isfinite(value):
                        continue
                    x = left + (t - t_min) / max(1e-9, t_max - t_min) * (right - left)
                    y = top + panel_h - 17 - (value - lo) / (hi - lo) * (panel_h - 42)
                    points.append(f"{x:.1f},{y:.1f}")
                color = colors[(group_index * 3 + series_index) % len(colors)]
                if len(points) >= 2:
                    parts.append(f'<polyline fill="none" stroke="{color}" stroke-width="1.5" points="{" ".join(points)}"/>')
    parts.extend(['<text x="78" y="748" fill="#aab2ba" font-family="ui-monospace,monospace" font-size="11">Time (s) · source: browser_demo CSV</text>', '</svg>'])
    return "\n".join(parts)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="telemetry CSV exported by browser_demo")
    parser.add_argument("--out", type=Path, default=Path("analysis_output"))
    parser.add_argument("--max-speed", type=float, default=350)
    parser.add_argument("--max-bank", type=float, default=60)
    parser.add_argument("--min-altitude", type=float, default=-1)
    args = parser.parse_args()
    source = args.csv.expanduser().resolve()
    try:
        records = read_log(source)
    except (OSError, UnicodeError, csv.Error, ValueError) as error:
        parser.error(str(error))
    output = args.out.expanduser().resolve()
    output.mkdir(parents=True, exist_ok=True)
    report = make_report(records, args, source)
    report_path = output / "flight_test_report.json"
    report_path.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    svg_path = output / "flight_curves.svg"
    svg_path.write_text(make_svg(records), encoding="utf-8")
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        png_path = None
    else:
        figure, axes = plt.subplots(3, 1, figsize=(10, 8), sharex=True, layout="constrained")
        for aircraft, rows in {name: [r for r in records if r["aircraft_id"] == name]
                               for name in report["aircraft"]}.items():
            for axis, fields, title in zip(axes, [["altitude_m"], ["airspeed_m_s"],
                                                  ["pitch_deg", "roll_deg", "yaw_deg"]],
                                           ["Altitude (m)", "TAS (m/s)", "Attitude (deg)"]):
                for field in fields:
                    axis.plot([row["time_s"] for row in rows], [row[field] for row in rows],
                              label=f"{aircraft} · {field}")
                axis.set_ylabel(title)
                axis.grid(alpha=.25)
                axis.legend()
        axes[-1].set_xlabel("Time (s)")
        png_path = output / "flight_curves.png"
        figure.savefig(png_path, dpi=150)
        plt.close(figure)
    plot_paths = [str(svg_path.name)] + ([str(png_path.name)] if png_path else [])
    print(report["result"], report_path, "plots:", ", ".join(plot_paths))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

