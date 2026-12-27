"""
/borrowing (etl/borrowing.py): borrowing so far this year against the OBR's monthly path, from committed
observations. No network. Two bundles:

    pinned   the ONS release of 22 December 2026 (PSF-2026-12) against the OBR's October 2026 profiles
             (EFO-2026-10), whatever is committed after them: exact figures, checked with the ONS bulletin
    live     what the site shows now, from the newest committed editions: checked for consistency only, so a
             new ONS or OBR release does not fail the nightly data pull request
"""

from __future__ import annotations

import json
from datetime import date, datetime, timezone

import pytest

from etl import build
from etl.borrowing import assemble_borrowing, edition_label, span
from etl.build import BUILD_DIR, Run
from etl.core import Observation, Release
from etl.sources import obr_efo, obr_monthly_profiles, ons_psf

SOURCES = (ons_psf, obr_monthly_profiles, obr_efo)


def committed_run() -> tuple[dict[str, list[Observation]], Run, list[dict]]:
    """What the offline build has: every committed edition, and each source as the last online build recorded it."""
    from etl.assemble import source_entries

    run = Run(build_id="test", started_at="2026-10-12T00:00:00+00:00", trigger="test")
    recorded = build.manifest_sources()
    for mod in SOURCES:
        run.sources[mod.SOURCE.id] = build.recorded_source(mod.SOURCE, recorded)
    by_source = {mod.SOURCE.id: build.read_committed(mod.SOURCE.id) for mod in SOURCES}
    return by_source, run, source_entries(run)


PINNED = {"ons_psf": "PSF-2026-12", "obr_monthly_profiles": "EFO-2026-10", "obr_efo": "EFO-2026-10"}
PINNED_RELEASE = Release(
    title="Public sector finances, UK: November 2026",
    url="https://www.ons.gov.uk/economy/governmentpublicsectorandtaxes/publicsectorfinance/bulletins/publicsectorfinances/november2026",
    calendar_url="https://www.ons.gov.uk/releases/publicsectorfinancesuknovember2026",
    released_at=datetime(2026, 12, 22, 7, tzinfo=timezone.utc),
    next_on=date(2027, 1, 22),
    next_at=datetime(2027, 1, 22, 7, tzinfo=timezone.utc),
)
# The OBR publishes the monthly profiles some weeks after each forecast (50 days for October 2026).
PROFILE_LAG_DAYS = 75


@pytest.fixture(scope="module")
def bundle() -> dict:
    """The pinned editions."""
    by_source, run, sources = committed_run()
    by_source = {sid: [o for o in obs if o.vintage == PINNED[sid]] for sid, obs in by_source.items()}
    run.sources["ons_psf"] = run.sources["ons_psf"].model_copy(update={"published_on": date(2026, 12, 22), "release": PINNED_RELEASE})
    run.sources["obr_monthly_profiles"] = run.sources["obr_monthly_profiles"].model_copy(update={"published_on": date(2026, 12, 17)})
    out = assemble_borrowing(by_source, run, sources)
    assert not [c for c in run.checks if c.level != "info"], run.checks
    return out


@pytest.fixture(scope="module")
def live() -> tuple[dict, Run]:
    """The newest committed editions."""
    by_source, run, sources = committed_run()
    return assemble_borrowing(by_source, run, sources), run


# ------------------------------------------------------------------ the newest editions: consistency


def test_committed_file_is_up_to_date(live):
    # CI's offline rebuild writes the same bundle; this catches a change to etl/borrowing.py merged without one.
    assert json.loads((BUILD_DIR / "borrowing.json").read_text()) == json.loads(json.dumps(live[0]))


def test_live_checks_are_clean(live):
    # In a new financial year the first ONS release can come before the OBR's profile for that year.
    allowed = "no OBR monthly profile covering"
    assert not [c for c in live[1].checks if c.level != "info" and allowed not in c.message], live[1].checks


def test_live_figures_agree_with_each_other(live):
    b = live[0]
    s, out, n = b["so_far"], b["outturn"], len(b["outturn"]["values"])
    assert len(b["months"]) == 12 and 1 <= n <= 12 and b["months"][n - 1] == b["through"]
    assert len(out["cumulative"]) == n and out["cumulative"][-1] == s["outturn"]["bn"] == pytest.approx(sum(out["values"]), abs=0.01)
    assert len(b["last_year"]["values"]) == 12 and b["last_year"]["cumulative"][n - 1] == s["last_year"]["bn"]
    if prof := b["profile"]:
        assert len(prof["values"]) == len(prof["cumulative"]) == 12 and prof["cumulative"][n - 1] == s["profile"]["bn"]
        assert prof["cumulative"][-1] == pytest.approx(prof["year_bn"], abs=0.01)
        assert s["difference"]["bn"] == pytest.approx(s["outturn"]["bn"] - s["profile"]["bn"], abs=2e-3)


def test_live_release_is_the_edition_used(live):
    r = live[0]["release"]
    assert r is not None and r["title"] == f"Public sector finances, UK: {span(live[0]['through'], live[0]['through'])}"


def profile_is_stuck(b: dict, efo_published: date, ons_published: date) -> bool:
    """The monthly path is older than the newest OBR forecast, long after the OBR should have replaced it."""
    prof, year = b["profile"], b["year_forecast"]
    behind = bool(prof and year) and build.edition_rank(prof["provenance"]["vintage"]) < build.edition_rank(year["vintage"])
    return behind and (ons_published - efo_published).days > PROFILE_LAG_DAYS


def test_live_profile_is_not_stuck_on_an_old_forecast(live):
    # A parse failure leaves the old profile in place with only a warning, and ONS compares with the newest one.
    b, run = live
    assert not profile_is_stuck(b, run.sources["obr_efo"].published_on, run.sources["ons_psf"].published_on), (
        "The OBR's monthly profiles are still an older edition than its newest forecast: check etl/sources/obr_monthly_profiles.py")


def test_a_stuck_profile_is_noticed():
    b = {"profile": {"provenance": {"vintage": "EFO-2026-03"}}, "year_forecast": {"vintage": "EFO-2026-10"}}
    assert not profile_is_stuck(b, date(2026, 10, 28), date(2026, 12, 22))
    assert profile_is_stuck(b, date(2026, 10, 28), date(2027, 1, 22))


# ------------------------------------------------------------------ the pinned editions: exact figures


def test_so_far_matches_the_ons_bulletin(bundle):
    # ONS, 22 December 2026: "Borrowing in the financial year (FY) to November 2026 was £117.1 billion. This was
    # £10.8 billion (8.4%) less than in the FY to November 2025 and £8.5 billion below the latest Office for Budget
    # Responsibility (OBR) forecast."
    s = bundle["so_far"]
    assert (bundle["fiscal_year"], bundle["through"]) == ("2026-27", "2026-11")
    assert round(s["outturn"]["bn"], 1) == 117.1
    assert round(s["last_year"]["bn"] - s["outturn"]["bn"], 1) == 10.8
    assert round(s["difference"]["bn"], 1) == -8.5
    assert s["difference"]["bn"] == pytest.approx(s["outturn"]["bn"] - s["profile"]["bn"], abs=1e-3)
    assert round(s["profile"]["bn"], 1) == 125.6


def test_paths(bundle):
    assert len(bundle["months"]) == 12 and bundle["months"][0] == "2026-04" and bundle["months"][-1] == "2027-03"
    out, prof, last = bundle["outturn"], bundle["profile"], bundle["last_year"]
    assert len(out["values"]) == len(out["cumulative"]) == 8
    assert len(prof["values"]) == len(prof["cumulative"]) == len(last["values"]) == 12
    assert out["cumulative"][-1] == bundle["so_far"]["outturn"]["bn"]
    assert prof["cumulative"][7] == bundle["so_far"]["profile"]["bn"]
    assert prof["cumulative"][-1] == pytest.approx(prof["year_bn"], abs=1e-3)
    assert bundle["year_forecast"]["edition"] == prof["edition"] and bundle["year_forecast"]["bn"] == pytest.approx(prof["year_bn"], abs=1e-3)
    assert (prof["edition"], prof["published_on"], prof["range"]) == ("October 2026", "2026-12-17", "point")
    assert last["fiscal_year"] == "2025-26" and last["cumulative"][-1] == pytest.approx(130.691, abs=1e-3)  # as revised in the release of 22 December 2026


def test_provenance(bundle):
    every = [bundle["outturn"]["provenance"], bundle["profile"]["provenance"], bundle["last_year"]["provenance"], bundle["year_forecast"],
             *bundle["so_far"].values()]
    for p in every:
        assert p["quality"] == "sourced" and p["source_id"] and p["vintage"] and p["method_note"]
    assert bundle["so_far"]["outturn"]["vintage"] == "PSF-2026-12"
    assert bundle["so_far"]["profile"]["vintage"] == "EFO-2026-10"
    assert {s["id"] for s in bundle["sources"]} == {"ons_psf", "obr_monthly_profiles", "obr_efo"}


def test_release_is_the_one_used(bundle):
    r = bundle["release"]
    assert r["title"] == "Public sector finances, UK: November 2026"
    assert r["released_at"] == "2026-12-22T07:00:00Z" and (r["next_on"], r["next_at"]) == ("2027-01-22", "2027-01-22T07:00:00Z")


# ------------------------------------------------------------------ cases the committed data does not cover


def _o(source: str, series: str, period: str, value: float, vintage: str, kind: str = "outturn") -> Observation:
    return Observation(series_id=series, period=period, value=value, unit="gbp_bn", kind=kind, source_id=source, vintage=vintage, quality="sourced")


def _months(start: int) -> list[str]:
    return [f"{start}-{m:02d}" for m in range(4, 13)] + [f"{start + 1}-{m:02d}" for m in range(1, 4)]


def _run(release: Release | None = None, published: date | None = date(2027, 1, 22)) -> Run:
    run = Run(build_id="test", started_at="", trigger="test")
    run.sources["ons_psf"] = ons_psf.SOURCE.model_copy(update={"published_on": published, "release": release})
    return run


def _ons(through: str, vintage: str = "PSF-2027-01") -> list[Observation]:
    return [_o("ons_psf", "psf.psnb_ex", p, 10.0, vintage) for p in _months(2025) + _months(2026) if p <= through]


def test_a_year_running_into_january():
    run = _run()
    out = assemble_borrowing({"ons_psf": _ons("2026-12")}, run, [])
    assert out["through"] == "2026-12" and len(out["outturn"]["values"]) == 9
    assert "April to December 2026" in out["so_far"]["outturn"]["method_note"]
    assert out["profile"] is None and "difference" not in out["so_far"]
    assert ("coverage", "warning") in {(c.check_id, c.level) for c in run.checks}
    assert span("2026-04", "2027-01") == "April 2026 to January 2027" and span("2026-04", "2026-04") == "April 2026"


def test_newest_complete_profile_and_newer_forecast():
    march = [_o("obr_monthly_profiles", "psf.psnb_ex", p, 9.0, "EFO-2026-03", "forecast") for p in _months(2026)]
    # A later file that covers only part of the year is not used: a path must be one edition from April to March.
    partial = [_o("obr_monthly_profiles", "psf.psnb_ex", p, 8.0, "EFO-2026-11", "forecast") for p in _months(2026)[7:]]
    efo = [_o("obr_efo", "fiscal.psnb", "2026-27", 108.0, "EFO-2026-03", "forecast"), _o("obr_efo", "fiscal.psnb", "2026-27", 120.0, "EFO-2026-11", "forecast")]
    run = _run()
    out = assemble_borrowing({"ons_psf": _ons("2026-08"), "obr_monthly_profiles": march + partial, "obr_efo": efo}, run, [])
    assert out["profile"]["edition"] == "March 2026" and out["profile"]["values"] == [9.0] * 12
    assert out["profile"]["year_bn"] == 108.0  # no year row in this edition: the months' sum
    assert (out["year_forecast"]["bn"], out["year_forecast"]["edition"]) == (120.0, "November 2026")
    assert out["so_far"]["difference"]["bn"] == pytest.approx(5 * (10.0 - 9.0))


def test_a_release_from_another_edition_is_left_out():
    other = Release(title="Public sector finances, UK: July 2026", url="https://example.org/b", calendar_url="https://example.org/c",
                    released_at=datetime(2026, 8, 21, 6, tzinfo=timezone.utc))
    run = _run(other, published=date(2026, 8, 21))
    out = assemble_borrowing({"ons_psf": _ons("2026-08", "PSF-2026-09")}, run, [])
    assert out["release"] is None
    assert any("not the edition used" in c.message for c in run.checks)


def test_no_monthly_borrowing_is_an_error():
    run = _run()
    assert assemble_borrowing({}, run, []) == {}
    assert [(c.check_id, c.level) for c in run.checks] == [("coverage", "error")]


def test_edition_label():
    assert edition_label("EFO-2026-03") == "March 2026"
