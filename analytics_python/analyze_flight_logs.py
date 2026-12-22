"""Analyze AeroLab simulation CSVs. PASS refers to configured demo limits only."""
import argparse
import json
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("csv", type=Path)
    parser.add_argument("--out", type=Path, default=Path("analysis_output"))
    parser.add_argument("--max-speed", type=float, default=350)
    parser.add_argument("--max-bank", type=float, default=60)
    parser.add_argument("--min-altitude", type=float, default=-1)
    args = parser.parse_args()
    df = pd.read_csv(args.csv)
    columns = ["time_s", "altitude_m", "airspeed_m_s", "pitch_deg", "roll_deg", "yaw_deg"]
    missing = set(columns) - set(df.columns)
    if missing or df.empty:
        parser.error(f"Empty log or missing columns: {sorted(missing)}")
    values = df[columns].apply(pd.to_numeric, errors="coerce")
    checks = {
        "finite": bool(np.isfinite(values.to_numpy()).all()),
        "time_monotonic": bool(values.time_s.is_monotonic_increasing),
        "speed_limit": bool(values.airspeed_m_s.between(0, args.max_speed).all()),
        "bank_limit": bool(values.roll_deg.abs().le(args.max_bank).all()),
        "altitude_limit": bool(values.altitude_m.ge(args.min_altitude).all()),
    }
    result = {"result": "PASS" if all(checks.values()) else "FAIL",
              "checks": checks, "samples": len(df),
              "limits": {"speed_m_s": args.max_speed, "bank_deg": args.max_bank,
                         "min_altitude_m": args.min_altitude}}
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "safety_report.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    fig, axes = plt.subplots(3, 1, figsize=(10, 8), sharex=True, layout="constrained")
    for ax, fields, title in zip(axes, [["altitude_m"], ["airspeed_m_s"],
                                      ["pitch_deg", "roll_deg", "yaw_deg"]],
                                 ["Altitude (m)", "Airspeed (m/s)", "Attitude (deg)"]):
        groups = df.groupby("aircraft_id", sort=False).groups if "aircraft_id" in df else {"Flight": df.index}
        for aircraft, indices in groups.items():
            for field in fields:
                ax.plot(values.loc[indices, "time_s"], values.loc[indices, field],
                        label=f"{aircraft} · {field}")
        ax.set_ylabel(title)
        ax.grid(alpha=.3)
        ax.legend()
    axes[-1].set_xlabel("Time (s)")
    fig.savefig(args.out / "flight_curves.png", dpi=150)
    plt.close(fig)
    print(result["result"], args.out / "safety_report.json")


if __name__ == "__main__":
    main()
