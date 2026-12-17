import { describe, expect, it } from "vitest";
import {
  BASEMAPS,
  DEFAULT_BASEMAP,
  MOST_SUGGESTIONS,
  placeSearchUrl,
  placesFrom,
  planMatches,
} from "../mapView";

const plan = (
  id: string,
  title: string,
  detail = "",
  pillars: string[] = []
) => ({
  id,
  label: `${title}\nStage`,
  popup: { title, detail },
  pillars: pillars.map((label) => ({ label })),
});

describe("basemaps", () => {
  it("are Surfboard's five, opening on Google Roadmap", () => {
    expect(BASEMAPS.map((b) => b.id)).toEqual([
      "roadmap",
      "satellite",
      "hybrid",
      "terrain",
      "osm",
    ]);
    expect(DEFAULT_BASEMAP).toBe("roadmap");
  });

  it("use Google's road, satellite, hybrid and terrain layers", () => {
    const layer = (id: string) =>
      BASEMAPS.find((b) => b.id === id)!.tiles.match(/lyrs=(\w)/)?.[1];
    expect(layer("roadmap")).toBe("m");
    expect(layer("satellite")).toBe("s");
    expect(layer("hybrid")).toBe("y");
    expect(layer("terrain")).toBe("t");
  });

  it("each name where the tile goes", () => {
    for (const b of BASEMAPS) {
      expect(b.tiles).toMatch(/\{z\}/);
      expect(b.tiles).toMatch(/\{x\}/);
      expect(b.tiles).toMatch(/\{y\}/);
      expect(b.attribution).not.toBe("");
    }
  });
});

describe("planMatches", () => {
  const shapes = [
    plan("a", "LAG/2026/00012", "Approved · Ada", ["P101", "P102"]),
    plan("b", "LAG/2026/00120", "Returned · Bayo", ["P201"]),
    plan("c", "No plan number", "Zonal · Chidi"),
  ];

  it("finds nothing for an empty or blank word", () => {
    expect(planMatches(shapes, "")).toEqual([]);
    expect(planMatches(shapes, "   ")).toEqual([]);
  });

  it("finds a plan by part of its number, ignoring case and spacing", () => {
    expect(planMatches(shapes, " lag/2026/0012 ").map((s) => s.id)).toEqual([
      "b",
    ]);
    expect(planMatches(shapes, "LAG/2026/000").map((s) => s.id)).toEqual(["a"]);
    expect(planMatches(shapes, "lag/2026").map((s) => s.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("finds a plan by the name or stage in its popup", () => {
    expect(planMatches(shapes, "bayo").map((s) => s.id)).toEqual(["b"]);
    expect(planMatches(shapes, "approved").map((s) => s.id)).toEqual(["a"]);
  });

  it("finds a plan by any of its pillar numbers", () => {
    expect(planMatches(shapes, "p102").map((s) => s.id)).toEqual(["a"]);
    expect(planMatches(shapes, "P201").map((s) => s.id)).toEqual(["b"]);
  });

  it("puts the exact number first, then those it begins, then the rest", () => {
    const list = [
      plan("late", "XLAG/1", "ends with it"),
      plan("start", "LAG/10", ""),
      plan("exact", "LAG/1", ""),
    ];
    expect(planMatches(list, "lag/1").map((s) => s.id)).toEqual([
      "exact",
      "start",
      "late",
    ]);
  });

  it("reads the label when a plan has no popup, and survives one with neither", () => {
    expect(
      planMatches([{ id: "x", label: "AB/1\nStage" }], "ab/1").map((s) => s.id)
    ).toEqual(["x"]);
    expect(planMatches([{ id: "y" }], "anything")).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const copy = JSON.stringify(shapes);
    planMatches(shapes, "lag");
    expect(JSON.stringify(shapes)).toBe(copy);
  });
});

describe("place search", () => {
  it("asks Nominatim, kept to Nigeria and leaning to Lagos, with the word encoded", () => {
    const url = new URL(placeSearchUrl("  Admiralty Way & 1st "));
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.searchParams.get("q")).toBe("Admiralty Way & 1st");
    expect(url.searchParams.get("countrycodes")).toBe("ng");
    expect(url.searchParams.get("viewbox")).toBeTruthy();
    expect(url.searchParams.get("bounded")).toBeNull();
  });

  it("reads the places in an answer, with their numbers made numbers", () => {
    expect(
      placesFrom([
        { display_name: "Ikeja, Lagos, Nigeria", lat: "6.6016", lon: "3.3516" },
      ])
    ).toEqual([{ name: "Ikeja, Lagos, Nigeria", lat: 6.6016, lon: 3.3516 }]);
  });

  it("drops what is not a place with a position", () => {
    expect(
      placesFrom([
        null,
        "text",
        { display_name: 5, lat: "6", lon: "3" },
        { display_name: "No position" },
        { display_name: "Not numbers", lat: "x", lon: "y" },
        { display_name: "Off the globe", lat: "123", lon: "3" },
        { display_name: "Good", lat: "6.5", lon: "3.4" },
      ])
    ).toEqual([{ name: "Good", lat: 6.5, lon: 3.4 }]);
  });

  it("is empty for an answer that is not a list, and is capped", () => {
    expect(placesFrom({ error: "limit" })).toEqual([]);
    expect(placesFrom(undefined)).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => ({
      display_name: `Place ${i}`,
      lat: "6.5",
      lon: "3.4",
    }));
    expect(placesFrom(many)).toHaveLength(MOST_SUGGESTIONS);
  });
});
