"""Refresh the Vercel root folder from the maintained extension demo."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "aero.lab.simulator" / "browser_demo"
TARGET = ROOT / "browser_demo"
FILES = (
    "index.html", "style.css", "app.js", "dynamics.js", "operations.js",
    "mission.js", "world.js", "backend_adapter.js", "flight.js", "README.md", "test-browser.js",
    "test-operations.js", "test-flight.js",
)


def main():
    TARGET.mkdir(exist_ok=True)
    for name in FILES:
        source, target = SOURCE / name, TARGET / name
        if not source.is_file():
            raise FileNotFoundError(source)
        shutil.copy2(source, target)
    shutil.copytree(SOURCE / "vendor", TARGET / "vendor", dirs_exist_ok=True)
    print(f"Synced {len(FILES)} files and vendor assets to {TARGET}")


if __name__ == "__main__":
    main()

