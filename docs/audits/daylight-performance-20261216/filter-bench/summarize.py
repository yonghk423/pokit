"""Validate the iOS filter benchmark and compare median times in milliseconds."""
from collections import defaultdict
from pathlib import Path
import json
import math
from statistics import median
import sys


def summarize(report):
    assert report["status"] == "done" and report["dev"] is False
    assert report["size"] == [1536, 2048]
    versions, order, films = (report[k] for k in ("commits", "order", "films"))
    assert len(order) == 18 and all(order.count(i) == 6 for i in range(3))
    assert len(films) == len(set(films)) == 6
    rows = report["rows"]
    assert len(rows) == len(order) * len(films) == 108
    lengths = defaultdict(set)
    for n, row in enumerate(rows):
        block, i = divmod(n, len(films))
        assert (row["block"], row["index"], row["film"]) == (block, i, films[i])
        assert row["commit"] == versions[order[block]]
        assert 0 < row["fullReadyMs"] <= row["fullDisplayMs"]
        assert row["fullLength"] > 0
        lengths[films[i]].add(row["fullLength"])
        if order[block] == 0:
            assert "previewDisplayMs" not in row
        else:
            assert 0 < row["previewReadyMs"] <= row["previewDisplayMs"] < row["fullDisplayMs"]
            assert 0 < row["previewLength"] < row["fullLength"]
        row["firstDisplayMs"] = row.get("previewDisplayMs", row["fullDisplayMs"])
        row["firstReadyMs"] = row.get("previewReadyMs", row["fullReadyMs"])
    print("Full PNG data URI lengths per film:", dict(lengths))
    for first in (True, False):
        group = [r for r in rows if (r["index"] == 0) == first]
        print("First selection" if first else "Switching filters")
        for metric in ("firstReadyMs", "firstDisplayMs", "fullReadyMs", "fullDisplayMs"):
            print(metric, "commit, count, median, p95, min, max, median drop vs baseline, ratio")
            for version in versions:
                values = sorted(r[metric] for r in group if r["commit"] == version)
                m = median(values)
                if version == versions[0]:
                    baseline = m
                p95 = values[math.ceil(.95 * len(values)) - 1]
                print(version, len(values), f"{m:.3f}", p95, values[0], values[-1],
                      f"{100 * (1 - m / baseline):.2f}%", f"{baseline / m:.2f}x")
    for film in films:
        print(film, *(round(median(r["firstDisplayMs"] for r in rows
                                   if r["film"] == film and r["commit"] == v), 2) for v in versions))


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("results.json")
    summarize(json.loads(path.read_text()))
