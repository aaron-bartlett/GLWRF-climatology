"""Stores: one per (coupling, scenario), labeled correctly, built from the right files, interchangeable for the frontend."""

import json

import numpy as np
import pytest
import xarray as xr

from build_stores import COUPLINGS, PINNED, SCENARIOS, STORES, VARIABLES, source_path


def test_source_files_match_scenario():
    """Each store's source files declare its scenario (+ coupling suffix) and first year (guards against swapped files).

    A re-run (file suffix `<scenario>_rerun_<years>`) is tagged `<scenario>_rerun` by the producer."""
    for cpl, scn in STORES:
        meta = SCENARIOS[scn]
        expected = meta.get("ssp", "historical") + ("" if cpl == "uncoupled" else f"_{cpl}")
        if "_rerun_" in COUPLINGS[cpl]["sources"][scn]:
            expected += "_rerun"
        for kind in {v["kind"] for v in VARIABLES.values()}:
            attrs = xr.open_dataset(source_path(kind, cpl, scn), drop_variables=["lat", "lon"]).attrs
            assert attrs["scenario"] == expected, (cpl, scn, kind)
            assert str(attrs["start_year"]) == meta["years"][:4], (cpl, scn, kind)


def test_store_attrs_label_scenario(stores, catalog):
    ref = stores["uncoupled/historical"]
    for (cpl, scn), ds in zip(STORES, stores.values()):
        assert ds.attrs["coupling"] == cpl and ds.attrs["scenario"] == scn
        assert ds.attrs["years"] == catalog["scenarios"][scn]["years"]
        for k in ("crs", "west", "south", "east", "north"):
            assert ds.attrs[k] == ref.attrs[k], (cpl, scn, k)


def test_same_variables_shapes_and_encoding(out_dir):
    """Switching store never hits a missing variable or a different decoding (tech_stack.md §2.3)."""
    raws = {(cpl, scn): xr.open_zarr(out_dir / cpl / f"{scn}.zarr", mask_and_scale=False) for cpl, scn in STORES}
    ref = raws[("uncoupled", "historical")]
    for key, ds in raws.items():
        assert set(ds.data_vars) == set(VARIABLES), key
        for var in VARIABLES:
            assert ds[var].dims == ref[var].dims and ds[var].shape == ref[var].shape, (key, var)
            for k in ("scale_factor", "add_offset", "units", "long_name"):
                assert ds[var].attrs[k] == ref[var].attrs[k], (key, var, k)


def test_scenarios_differ_and_warm(stores):
    """Every store holds its own data, and late-century SSP5-8.5 is warmer than historical."""
    t = {key: float(ds.mean_T2.mean()) for key, ds in stores.items()}
    assert len(set(t.values())) == len(t)
    assert t["uncoupled/ssp585_late"] > t["uncoupled/historical"] + 2


@pytest.mark.parametrize("cpl", ["offline", "glsea"])
def test_coupled_differs_from_uncoupled(stores, cpl):
    """A coupled lake model changes the lake surface; the drainage basins are the same."""
    a, b = stores["uncoupled/historical"], stores[f"{cpl}/historical"]
    assert not np.allclose(a.TLAKE_sfc_mean.values, b.TLAKE_sfc_mean.values, equal_nan=True)
    assert np.array_equal(a.lake_basin.values, b.lake_basin.values, equal_nan=True)


def test_pinned_encoding_is_used(raw):
    """A rebuild reuses the published version's int16 encoding, so its existing chunks don't change."""
    if not PINNED.exists():
        pytest.skip("no pinned encoding for this version")
    for var, (scale, offset) in json.loads(PINNED.read_text()).items():
        assert (raw[var].attrs["scale_factor"], raw[var].attrs["add_offset"]) == (scale, offset), var
