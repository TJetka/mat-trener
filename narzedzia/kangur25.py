"""Review and publish the separate, authored Trening 25 collection."""

from __future__ import annotations

import argparse
import re
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

from narzedzia.bank import (
    digest,
    file_hash,
    local_file,
    read_json,
    require,
    validate_image,
    write_json,
)

TOOL = "mat-trener/k25-v1"
MODES = ["traps", "pace", "judge", "hard", "mini"]
SIZES = [8, 10, 6, 5, 8]
VERDICTS = ["lucky", "valid", "wrong"]


def check_svg(path: Path) -> str:
    """Accept the static drawing vocabulary and content-addressed file names of the pack."""
    raw = path.read_bytes()
    require(b"<!" not in raw and b"<?" not in raw, "invalid SVG declaration")
    validate_image(path)
    svg = ET.fromstring(raw)
    width, height = int(svg.attrib["width"]), int(svg.attrib["height"])
    require(0 < width <= 1024 and 0 < height <= 1024, "invalid SVG size")
    require(svg.attrib["viewBox"] == f"0 0 {width} {height}", "invalid viewBox")
    allowed = {
        "svg": {"viewBox", "width", "height"},
        "g": {"stroke", "fill", "font-size", "font-family", "stroke-linejoin", "stroke-width"},
        "path": {"d", "fill", "stroke-dasharray"},
        "text": {"x", "y"},
        "circle": {"cx", "cy", "r", "fill", "stroke"},
    }
    for node in svg.iter():
        tag = node.tag.removeprefix("{http://www.w3.org/2000/svg}")
        require(tag in allowed and node.attrib.keys() <= allowed[tag], "unsupported SVG markup")
        for key in ("fill", "stroke"):
            require(
                re.fullmatch(r"none|#[a-fA-F0-9]{6}|white", node.get(key, "none")), "unsafe paint"
            )
    checksum = file_hash(path)
    require(path.stem == checksum[:16], "diagram hash mismatch")
    return checksum


def item_images(root: Path, item: dict) -> dict[str, str]:
    """Check all visible text, choices and local asset references."""
    require(re.fullmatch(r"k25-[fj]\d{2}-\d{2}", item["id"]), "invalid item id")
    require(item["family"] == item["id"].split("-")[1].upper(), "family mismatch")
    for key in ("tag", "solution", "check", "version"):
        require(isinstance(item[key], str) and item[key].strip(), f"missing {key}")
    parts = [item["stem"]]
    if item["kind"] == "solve":
        options = item["options"]
        require(list(options) == list("ABCDE") and item["answer"] in options, "invalid options")
        require(len({digest(opt) for opt in options.values()}) == 5, "duplicate option")
        require(item["points"] in (3, 4, 5), "invalid level")
        require(
            item["trap"] is None or isinstance(item["trap"], str) and item["trap"].strip(),
            "invalid trap",
        )
        parts.extend(options.values())
    else:
        require(item["kind"] == "judge" and item["verdict"] in VERDICTS, "invalid verdict")
        require(isinstance(item["claim"], str) and item["claim"].strip(), "missing claim")
    images = {}
    for part in parts:
        require(isinstance(part, list) and part, "missing content")
        for node in part:
            if node["type"] == "text":
                require(
                    set(node) == {"type", "text"}
                    and isinstance(node["text"], str)
                    and node["text"].strip(),
                    "invalid text",
                )
            else:
                require(
                    node["type"] == "image"
                    and set(node) == {"type", "file", "alt"}
                    and node["alt"].strip(),
                    "invalid drawing",
                )
                name = node["file"]
                require(
                    re.fullmatch(r"rysunki/kangur25/[a-f0-9]{16}\.svg", name),
                    "invalid drawing path",
                )
                images[name] = check_svg(local_file(root, name))
    return images


def validate_plan(plan: dict, items: dict[str, dict]) -> None:
    """Require a complete, disjoint curriculum with the specified day compositions."""
    require(
        plan["schema"] == "kangur25.plan.v1"
        and plan["seconds"] == {"solve": 1080, "review": 300, "discuss": 120},
        "invalid plan",
    )
    require(len(plan["weeks"]) == 12, "incomplete plan")
    seen = []
    for number, week in enumerate(plan["weeks"], 1):
        days = week["days"]
        require(week["week"] == number and [d["mode"] for d in days] == MODES, "invalid week")
        for day, size in zip(days, SIZES, strict=True):
            ids = day["ids"]
            questions = [items[i] for i in ids]
            require(len(ids) == len({q["family"] for q in questions}) == size, "invalid day")
            mode = day["mode"]
            kind = "judge" if mode == "judge" else "solve"
            require(all(q["kind"] == kind for q in questions), "wrong kind")
            if mode == "judge":
                require(
                    sorted(q["verdict"] for q in questions) == sorted(VERDICTS * 2),
                    "unbalanced judge",
                )
            elif mode == "traps":
                require(sum(q["trap"] is None for q in questions) == 2, "wrong control count")
            else:
                levels = [q["points"] for q in questions]
                if mode == "mini":
                    require(levels == [3, 3, 3, 4, 4, 4, 5, 5], "invalid mini")
                if mode == "hard":
                    require(levels == [5] * 5, "invalid hard day")
                if mode == "pace" and number % 2 == 0:
                    require(
                        levels.count(5) == 1 and 5 in levels[1:4], "missing early hard question"
                    )
            seen.extend(ids)
    require(
        len(seen) == 444
        and len(plan["reserve"]) == 292
        and sorted(seen + plan["reserve"]) == sorted(items),
        "invalid reserve",
    )


def signature(item: dict, images: dict[str, str], review: dict) -> str:
    return digest(
        [
            TOOL,
            review["source"],
            review["version"],
            item,
            images,
            review["families"][item["family"]],
        ]
    )


def approve_family(root: Path, family: str, reviewer: str, note: str) -> None:
    """Bind the reviewer’s decision for one inspected pattern to every variant and diagram."""
    bank = read_json(root / "bank.json")
    path = root / "review.json"
    review = read_json(path)
    rows = [q for q in bank["items"] if q["family"] == family]
    require(
        rows and reviewer.strip() and note.strip(), "provide a family, reviewer and review note"
    )
    review["families"][family] = {
        "reviewer": reviewer,
        "note": note,
        "date": date.today().isoformat(),
    }
    for item in rows:
        images = item_images(root, item)
        review["images"].update(images)
        review["approved"][item["id"]] = signature(item, images, review)
    write_json(path, review)


def compile_course(root: Path) -> tuple[dict | None, dict[str, Path]]:
    """Withhold unreviewed curricula. Fail closed on tampering with a reviewed release."""
    if not (root / "review.json").exists():
        return None, {}
    review = read_json(root / "review.json")
    bank = read_json(root / "bank.json")
    plan = read_json(root / "plan.json")
    require(bank["schema"] == "kangur25.bank.v1" and bank["origin"] == "authored", "wrong bank")
    require(
        review["tool"] == TOOL and review["version"] == plan["bankVersion"] == bank["version"],
        "version mismatch",
    )
    require(review["plan"] == digest(plan), "plan review is stale")
    items, assets = {}, {}
    for item in bank["items"]:
        identity = item["id"]
        require(identity not in items, "duplicate training ID")
        images = item_images(root, item)
        if identity not in review["approved"]:
            return None, {}
        require(
            review["approved"][identity] == signature(item, images, review),
            f"stale approval: {identity}",
        )
        for name, checksum in images.items():
            require(review["images"].get(name) == checksum, "missing diagram approval")
            assets[name] = local_file(root, name)
        keys = ["id", "kind", "family", "version", "tag", "stem", "solution", "check"]
        keys += (
            ["options", "answer", "points", "trap"]
            if item["kind"] == "solve"
            else ["claim", "verdict"]
        )
        items[identity] = {key: item[key] for key in keys}
    validate_plan(plan, items)
    course = {"schema": 1, "items": items, "weeks": plan["weeks"], "reserve": plan["reserve"]}
    course["version"] = digest(course)
    return course, assets


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Review one authored Kangur 25 family")
    parser.add_argument("--family", required=True)
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--note", required=True)
    parser.add_argument("--root", type=Path, default=Path("dane/kangur25"))
    args = parser.parse_args()
    approve_family(args.root, args.family, args.reviewer, args.note)
