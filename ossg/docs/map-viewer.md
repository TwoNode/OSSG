# The map viewer

Every map in OSSG is one component, `web/components/map/PlanMap.tsx`. It is built to
work the way Surfboard's map viewer does (`MaplibreMultiPlans.tsx` in Surfboard),
so an officer who knows one knows the other.

## Where it appears

| Map                                                                         | Search and full screen | Basemaps |
| :-------------------------------------------------------------------------- | :--------------------: | :------: |
| Regularization map (`/ossg/regularization/map`)                             |          yes           |   yes    |
| Revocation map (`/ossg/revocation/map`)                                     |          yes           |   yes    |
| Clearance map (`/ossg/clearance-applications/map`)                          |          yes           |   yes    |
| The small map on one plan, on an application, and on the public verify page |           no           |   yes    |

The three full maps set `viewer` on `PlanMap`; the small ones leave it off, because
there is only one plan to find.

## Basemaps

Google Roadmap (the one it opens on, as Surfboard does), Google Satellite, Google
Hybrid, Google Terrain and OpenStreetMap, in the **Basemap** box at the bottom left.
The list is `BASEMAPS` in `domain/mapView.ts`: the same tile addresses as Surfboard.
A hidden basemap fetches nothing.

Google's tiles are fetched without a Google Maps key, exactly as Surfboard does and
as the printed Clearance result already does. Google's terms expect one of its own
APIs for this; the decision about licensing is the same one Surfboard has open
(Surfboard's task list: "Web map tile licensing decision"). If the office wants a
licence, only the addresses in `BASEMAPS` change.

## The Lagos shift

Plan coordinates drawn on Google's imagery sit a few metres off the ground in Lagos.
Surfboard moves them 3.051 m east and 6.999 m south (about 7.6 m) when it draws.
OSSG does the same, in **one place**: `PlanMap` passes every shape through
`shiftShape` (`web/components/map/imagery.ts`), which uses `onImagery` in
`host/geo.ts`. A screen that gives `PlanMap` plans cannot forget it, and cannot do it
twice.

- It is applied on every basemap, as Surfboard applies it, not only on Google's.
- The corners, the pillar numbers and the plan labels move together, so the
  parcel keeps its shape and size.
- **Only the drawing is moved.** The stored coordinates, the numbers printed on the
  result sheet and the Surfboard link carry the original values.
- The value is a constant for Lagos (`LAGOS_SHIFT` in `host/geo.ts`), the one
  Surfboard starts with. Surfboard's admin can change theirs; until OSSG has a
  setting of its own, change both by hand. The printed picture on the Clearance
  result sheet uses the same constant (`imageryPlacer` in `server/services/mapService.ts`).

## Search

In the **Search** box at the top left, on the three full maps:

- **Plan.** Type part of a plan number, a name or stage (what the parcel's popup
  says), or a pillar number. The plans found are listed (the best eight; the exact
  number first) and **all of them glow** on the map while you type. Choosing one
  glows it alone, zooms to it and opens its popup. Searching never hides a plan.
  The search reads what is on the map, so on a map of the newest 2,000 plans it does
  not find an older one.
- **Place.** A street, an estate or a town. Press **Enter**; the answers come from
  OpenStreetMap's Nominatim, kept to Nigeria and leaning toward Lagos State. Choosing
  one flies there. A place is where it really is, so it is not shifted. The search
  asks once per Enter, not on every key: Nominatim's free service does not allow
  search-as-you-type, which is a small difference from Surfboard.

## Coming from a list

A plans list's **View on map** opens the map viewer with `?plan=<id>`: the map goes
to that plan, zooms to it and opens its popup, once, when it first shows it. A plan
not among the newest 2,000 drawn is not found, and the map stays framed on all of
them.

## What a parcel shows

Its plan number and stage when zoomed in, pillar numbers when zoomed in further (a
label that would cover another waits for a closer zoom). Pressing a parcel opens a
popup. The popup has a link to the plan or application for an officer who may open
it, and no link for one who may not (see the Surveyor General below).

## Who sees the Clearance map

The Clearance Charting Officer, the Clearance Officer and the Super Admin (who work
the applications), and the **Surveyor General**, who is not a Clearance officer. The
Surveyor General sees the same parcels in the same places, and the popup says where
the application stands, but there is no link into it: the queue and the application
pages stay closed to them (`maySeeClearanceMap` and `mayReviewApplications` in
`domain/surfboardClearance.ts`; the server refuses everyone else).

### Direct Clearances on the Clearance map

The map also draws every **Clearance approved by the direct route**, one parcel for
each plan, in violet (**Direct Clearance** in the key, which shows only when there is
one to see). A draft is not drawn. Pressing a parcel names the plan number, the
Clearance Number and the surveyor, and **Open the Clearance** goes to it.

It is shown only to those who may read a direct Clearance (`findReadable` in
`server/services/clearanceAccess.ts`): a Clearance Officer with "direct route" on, and
the Super Admin. A Clearance Charting Officer, a Clearance Officer without the direct
route, and the Surveyor General see the map without them, as before. Widening that
(for example to the Surveyor General, without the link) is a change to
`directClearanceShapes` in `server/services/applicationReview.ts`.

The newest 500 are drawn, as the newest 500 applications are.

## Not copied from Surfboard

Its status and type filters, the CSV upload of temporary plans, and the points and
lines display modes. Say so if the office wants any of them.

## Adding a map

Use `PlanMap` with `shapes` as stored (longitude and latitude, never shifted). Do not
shift them yourself. Put `viewer` on it when it shows many plans.
