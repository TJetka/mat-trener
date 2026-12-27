"""Approval boundaries and curriculum invariants for the authored pack."""

import shutil
from pathlib import Path

import pytest

from narzedzia.bank import read_json, write_json
from narzedzia.kangur25 import check_svg, compile_course, validate_plan

ROOT = Path(__file__).resolve().parents[2] / "dane/kangur25"


def test_course_publishes_only_reviewed_content() -> None:
    course, assets = compile_course(ROOT)
    assert course is not None
    assert len(course["items"]) == 736 and len(assets) == 100
    assert all(not {"params", "value", "status"}.intersection(q) for q in course["items"].values())
    plan = read_json(ROOT / "plan.json")
    plan["weeks"][0]["days"][-1]["ids"].reverse()
    with pytest.raises(ValueError, match="mini"):
        validate_plan(plan, course["items"])


def test_partial_review_and_changed_answer(tmp_path: Path) -> None:
    assert compile_course(tmp_path) == (None, {})
    shutil.copytree(ROOT, tmp_path, dirs_exist_ok=True)
    path = tmp_path / "review.json"
    review = read_json(path)
    del review["approved"]["k25-f01-02"]
    write_json(path, review)
    assert compile_course(tmp_path) == (None, {})
    path = tmp_path / "bank.json"
    bank = read_json(path)
    bank["items"][0]["answer"] = "D"
    write_json(path, bank)
    with pytest.raises(ValueError, match="stale approval"):
        compile_course(tmp_path)


def test_svg_tampering(tmp_path: Path) -> None:
    source = next(ROOT.rglob("*.svg"))
    target = tmp_path / source.name
    target.write_bytes(source.read_bytes() + b" ")
    with pytest.raises(ValueError, match="hash"):
        check_svg(target)
    target.write_text('<svg onload="bad()"></svg>')
    with pytest.raises(ValueError, match="unsafe SVG"):
        check_svg(target)
