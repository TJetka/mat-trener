"""Published class-IV collections, source integrity and archive pairing."""

from pathlib import Path

import pytest

from narzedzia.bank import (
    compile_bank,
    compile_kangur_archive,
    read_club_guides,
    read_json,
    write_json,
)
from narzedzia.latex import LatexError, parse_latex

ROOT = Path(__file__).resolve().parents[2] / "dane"


def test_club_has_every_number_and_self_contained_diagrams() -> None:
    bank, _, assets = compile_bank(ROOT)
    club = bank["club"]
    assert [s["number"] for s in club["series"]] == list(range(1, 32))
    assert len({q["id"] for q in club["tasks"]}) == len(club["tasks"]) == 354
    assert {q["topic"] for q in club["tasks"]} == set(club["topics"])
    for q in club["tasks"]:
        assert q["page"] in (3, 4)
        assert any(n["type"] == "text" for n in q["stem"])
        for node in q["stem"]:
            if node["type"] == "image":
                assert assets[node["file"]].is_file() and node["alt"]
    assert len([q for q in club["tasks"] if q["series"] == 31]) == 16


def test_all_club_topics_have_authored_worked_examples() -> None:
    club = compile_bank(ROOT)[0]["club"]
    assert {q["topic"] for q in club["tasks"]} == set(club["guides"])
    for guide in club["guides"].values():
        assert guide["intro"] and 1 <= len(guide["examples"]) <= 2
        for example in guide["examples"]:
            assert example["question"] != example["solution"]
    kakuro = club["guides"]["kakuro"]["examples"][0]["grid"]["rows"]
    grid = [[int(cell) for cell in row] for row in kakuro]
    assert list(map(sum, grid)) == [7, 11]
    assert list(map(sum, zip(*grid, strict=True))) == [4, 14]
    magic = club["guides"]["kwadraty-magiczne"]["examples"][0]["grid"]["rows"]
    square = [[int(cell) for cell in row] for row in magic]
    assert sorted(n for row in square for n in row) == list(range(11, 20))
    assert all(sum(line) == 45 for line in [*square, *zip(*square, strict=True)])
    assert sum(square[i][i] for i in range(3)) == sum(square[i][2 - i] for i in range(3)) == 45


def test_incomplete_topic_guides_cannot_be_published(tmp_path: Path) -> None:
    path = tmp_path / "guides.json"
    topics = {"test": "Test"}
    write_json(path, {})
    with pytest.raises(ValueError, match="coverage"):
        read_club_guides(path, topics)
    example = {"question": "Pytanie", "solution": "Wynik"}
    guide = {"intro": "Wskazówka", "examples": [example]}
    example["grid"] = {"caption": "Plansza", "rows": [["1"], ["2", "3"]]}
    write_json(path, {"test": guide})
    with pytest.raises(ValueError, match="grid"):
        read_club_guides(path, topics)


def test_open_questions_and_contest_questions_cannot_be_confused() -> None:
    stem = r"\begin{tresc}Oblicz \(2+2\).\end{tresc}"
    assert parse_latex(stem, open_question=True)["stem"][1]["text"] == "2+2"
    with pytest.raises(LatexError):
        parse_latex(stem)
    with pytest.raises(LatexError):
        parse_latex(stem + r"\begin{wariant}{A}4\end{wariant}", open_question=True)


def test_kangur_import_matches_archive_column_and_page_for_every_number() -> None:
    bank, _, _ = compile_bank(ROOT)
    archive = bank["kangurArchive"]
    assert [e["year"] for e in archive["editions"]] == list(range(2010, 2027))
    native = [e for e in bank["editions"] if e["profileId"] == "kangur/maluch"]
    assert [e["year"] for e in native] == [2024, 2025, 2026]
    for e in native:
        source = next(a for a in archive["editions"] if a["year"] == e["year"])
        tasks = [q for q in bank["tasks"] if q["editionId"] == e["id"]]
        assert e["complete"] and e["startQuarters"] == 96 and e["durationSeconds"] == 4500
        assert [q["points"] for q in tasks] == [3] * 8 + [4] * 8 + [5] * 8
        assert "".join(q["answer"] for q in tasks) == source["answers"]
        for q in tasks:
            assert q["source"]["paper"]["strony"] == [
                next(i for i, end in enumerate(source["ends"], 1) if end >= q["number"])
            ]
            assert q["explanation"]["text"]


def test_stale_archive_key_is_excluded(tmp_path: Path) -> None:
    path = tmp_path / "archiwum.json"
    data = read_json(ROOT / "kangur" / "archiwum.json")
    data["editions"][0]["answers"] = "A" * 24
    write_json(path, data)
    with pytest.raises(ValueError, match="stale archive review"):
        compile_kangur_archive(path)
