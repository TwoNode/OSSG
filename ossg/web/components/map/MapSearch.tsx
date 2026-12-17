"use client";

/**
 * Two searches over a map, as Surfboard's viewer has: a plan on this map (by its
 * number, the name or stage in its popup, or a pillar number), and a place
 * (a street, an estate, a town). Plans that match glow on the map while you type.
 */
import { ChevronDown, ChevronUp, Loader2, Search } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import {
  MOST_SUGGESTIONS,
  placeSearchUrl,
  placesFrom,
  planMatches,
  type Place,
  type Searchable,
} from "@/ossg/domain/mapView";
import { Input, Label } from "@/ossg/host/web/ui";

type Found = "none" | "failed" | "ok";

export function MapSearch<T extends Searchable>({
  shapes,
  onHighlight,
  onPickPlan,
  onPickPlace,
}: {
  shapes: T[];
  /** The plans to make glow: those matching the typed word, or the one chosen. */
  onHighlight: (ids: string[]) => void;
  onPickPlan: (shape: T) => void;
  onPickPlace: (place: Place) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(true);

  const [planWord, setPlanWord] = useState("");
  const [planFocus, setPlanFocus] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const matches = useMemo(
    () => planMatches(shapes, planWord),
    [shapes, planWord]
  );
  useEffect(() => {
    onHighlight(picked ? [picked] : matches.map((m) => m.id));
  }, [matches, picked, onHighlight]);

  const [placeWord, setPlaceWord] = useState("");
  const [placeFocus, setPlaceFocus] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [found, setFound] = useState<Found | null>(null);
  const [looking, setLooking] = useState(false);

  /** Asked on Enter, not on every key: the free place service does not allow search-as-you-type. */
  async function lookUp(event: React.FormEvent) {
    event.preventDefault();
    const word = placeWord.trim();
    if (!word) return;
    setLooking(true);
    setPlaces([]);
    try {
      const response = await fetch(placeSearchUrl(word));
      if (!response.ok) throw new Error(String(response.status));
      const list = placesFrom(await response.json());
      setPlaces(list);
      setFound(list.length ? "ok" : "none");
    } catch {
      setFound("failed");
    }
    setLooking(false);
  }

  return (
    <div className="absolute left-2 top-2 z-10 w-[min(20rem,calc(100%-4.5rem))] rounded-lg border border-border bg-background/95 p-2 text-sm text-foreground shadow-md backdrop-blur">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="flex w-full items-center justify-between font-semibold"
      >
        <span className="flex items-center gap-1.5">
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div className="mt-2 space-y-3">
          <div className="relative">
            <Label
              htmlFor={`${id}-plan`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Plan
            </Label>
            <Input
              id={`${id}-plan`}
              value={planWord}
              placeholder="Plan number, name or pillar"
              autoComplete="off"
              className="h-8"
              onFocus={() => setPlanFocus(true)}
              onBlur={() => setPlanFocus(false)}
              onChange={(e) => {
                setPicked(null);
                setPlanWord(e.target.value);
              }}
            />
            {/* Shown only while typing here, so it never covers the place box; pressing it keeps the focus. */}
            {planFocus && planWord.trim() && picked === null && (
              <ul
                onMouseDown={(e) => e.preventDefault()}
                className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-border bg-background shadow-md"
              >
                {matches.slice(0, MOST_SUGGESTIONS).map((shape) => (
                  <li key={shape.id}>
                    <button
                      type="button"
                      className="block w-full px-2.5 py-1.5 text-left hover:bg-muted"
                      onClick={() => {
                        setPicked(shape.id);
                        setPlanWord(
                          shape.popup?.title ??
                            shape.label?.split("\n")[0] ??
                            ""
                        );
                        onPickPlan(shape);
                      }}
                    >
                      <span className="block font-medium">
                        {shape.popup?.title ?? shape.label?.split("\n")[0]}
                      </span>
                      {shape.popup?.detail && (
                        <span className="block text-xs text-muted-foreground">
                          {shape.popup.detail}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
                {matches.length === 0 && (
                  <li className="px-2.5 py-1.5 text-muted-foreground">
                    No plan on this map matches.
                  </li>
                )}
                {matches.length > MOST_SUGGESTIONS && (
                  <li className="px-2.5 py-1 text-xs text-muted-foreground">
                    {matches.length} plans match; all glow on the map.
                  </li>
                )}
              </ul>
            )}
          </div>
          <form onSubmit={lookUp} className="relative">
            <Label
              htmlFor={`${id}-place`}
              className="mb-1 block text-xs text-muted-foreground"
            >
              Place
            </Label>
            <div className="relative">
              <Input
                id={`${id}-place`}
                value={placeWord}
                placeholder="Street, estate or town, then Enter"
                autoComplete="off"
                className="h-8 pr-8"
                onFocus={() => setPlaceFocus(true)}
                onBlur={() => setPlaceFocus(false)}
                onChange={(e) => {
                  setPlaceWord(e.target.value);
                  setFound(null);
                  setPlaces([]);
                }}
              />
              {looking && (
                <Loader2
                  className="absolute right-2 top-2 h-4 w-4 animate-spin text-muted-foreground"
                  aria-label="Searching"
                />
              )}
            </div>
            {placeFocus && places.length > 0 && (
              <ul
                onMouseDown={(e) => e.preventDefault()}
                className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-md border border-border bg-background shadow-md"
              >
                {places.map((place, i) => (
                  <li key={`${place.lon}-${place.lat}-${i}`}>
                    <button
                      type="button"
                      className="block w-full px-2.5 py-1.5 text-left hover:bg-muted"
                      onClick={() => {
                        setPlaces([]);
                        setPlaceWord(place.name);
                        onPickPlace(place);
                      }}
                    >
                      {place.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {found === "none" && (
              <p className="mt-1 text-xs text-muted-foreground">
                No place found. Try another spelling.
              </p>
            )}
            {found === "failed" && (
              <p
                className="mt-1 text-xs text-red-700 dark:text-red-300"
                role="alert"
              >
                The place search is not answering. Try again in a moment.
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
