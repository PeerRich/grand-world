# World: territories, sectors and factions

Read [`/AGENTS.md`](../AGENTS.md) first. This file covers everything in `/world`.

## Units

| Term | Meaning |
| --- | --- |
| **Territory** | A city or region with one entry in `territories.json` |
| **Sector** | 250 × 250 m of real ground. The unit you claim, build and get paid for |
| **Cell** | One square on the website's world map. It stands for many sectors |

- 1 unit is 1 metre. Y is up, X is east, Z is south.
- A sector's origin is its north-west corner, stored as WGS 84 latitude and longitude with six decimals.
- Heights are metres above the local ground, taken from open elevation data.

## Fog of war

Fog of war shows how much of the planet has been built. It belongs to map creation, not to gameplay: it marks land nobody has modeled yet, and it never hides anything from somebody who is playing.

A sector is in one of three states.

| State | On the world map | Enters when |
| --- | --- | --- |
| `fog` | Grey | default |
| `claimed` | Outlined | a claim issue is accepted |
| `modeled` | Full color, playable | the pull request is merged |

Fog clears when the work is merged, never because a player drove there, waited or paid. Do not add personal exploration fog to the game: its maps show every modeled block from the start. A sector that borders unmodeled land needs an ending that makes sense: haze, a hill, a closed gate, water. No invisible walls.

## Truth and overrides

The real place is the default. Work from the most reliable source to the least:

1. Open survey data: OpenStreetMap footprints, national elevation and building data. Credit it as its licence asks. OpenStreetMap is ODbL, which is share-alike: keep data derived from it in the sector's `data/` folder with an ODbL notice and an OpenStreetMap credit, separate from the MIT code that reads it.
2. Your own photographs and measurements.
3. Google Street View, as a visual reference. See the licence rule in [`/AGENTS.md`](../AGENTS.md#texture-pipeline).

| Property | Allowed error |
| --- | --- |
| Building footprint | 0.5 m |
| Building height | 5% |
| Street and pavement width | 0.3 m |
| Facade rhythm (floors, window bays) | exact count |
| Material and color | recognizable to a local |

**Manual overrides** are allowed when the result is still photorealistic and one of these is true:

- the source is wrong, outdated or blocked by a parked van;
- the real layout breaks play, for example a dead end that traps a car;
- privacy, security or IP requires a change.

Record each one in the sector's `overrides` list with a reason. "Looks better" is not a reason.

### Leave out

- Faces, licence plates, names on doorbells, and the contents of private homes.
- Interiors and security details of military sites, prisons, power stations and airports.
- Current memorials and scenes of recent tragedy.

## Territory record

`territories.json` drives the site's map. Run `bun run map` after changing it.

```json
{
  "id": "lisbon",
  "lat": 38.72,
  "lon": -9.14,
  "size": 13,
  "modeled": 72,
  "contributors": 214,
  "faction": "lamplighters",
  "status": "held",
  "bounty": 1.1
}
```

| Field | Rule |
| --- | --- |
| `id` | lowercase, no spaces, never changes. Add the name to `world.places` in all five languages |
| `size` | map cells, 8 to 20 |
| `modeled` | merged sectors ÷ planned sectors × 100. Calculated, never estimated |
| `contributors` | people with at least one merged pull request here |
| `faction` | a key from `factions`, or `null` |
| `status` | `held`, `contested` or `open` |
| `challenger` | required when `contested`, absent otherwise |
| `bounty` | 1 to 2 |

While the file says `"status": "sample"`, the numbers are placeholders and the site labels them that way. Remove the label only when every number is real.

## Sector record

The loader is not written yet. This is the proposed format, and feedback on it is a useful first contribution.

```json
{
  "id": "lisbon/alfama-014",
  "origin": [38.711842, -9.130275],
  "generator": "sector.ts",
  "seed": 14,
  "taxi": [{ "x": 122.4, "z": 60.1, "heading": 90, "name": "Upper steps" }],
  "overrides": [{ "what": "Widened the lower landing by 0.6 m", "why": "A car could get stuck" }],
  "sources": [{ "what": "Building footprints", "from": "OpenStreetMap", "licence": "ODbL 1.0" }]
}
```

## Factions and turf wars

- A faction holds a sector when its members wrote most of the merged work in it.
- A pull request that replaces more than 20% of a held sector sets the territory to `contested` and opens a turf war.
- The council scores the current and the new version with the same cameras, hours and hardware. Ties go to the holder.
- One open challenge per sector. The holder has seven days to answer with an improvement.
- Turf wars are won by better work. Reporting, brigading or deleting a rival's work is grounds for a ban.
- New factions need an original name, a color that differs clearly from the others on the map, and no link to a real group.

## Taxi stops

Taxis are the fast travel, so every sector needs them.

- At least one stop per sector, and no point more than 200 m from one on foot.
- The stop is beside a road a car can reach, with 6 m of clear kerb.
- The player arrives on their feet, facing something worth seeing. The browser prototype is an exception for now: it sets the player down in their own car, in the lane.
- Rides can always be skipped, and there is always another way to get there.

## Accepted and rejected

| Accepted | Rejected |
| --- | --- |
| Footprints that line up with open map data | Buildings placed by eye |
| Generator code plus a small data file | A single baked mesh of the whole sector |
| Neighbouring edges that meet within 5 cm | Seams, floating kerbs, gaps in the road |
| Overrides with a reason | Silent changes to the real layout |
| Working doors, stairs and ramps where the player expects them | Dead ends that trap a player or a car |
| Invented shop names or plain signs | Real shop names |
