`land-110m.json` contains only the polygon geometries from Natural Earth's
`ne_110m_land.geojson`, retrieved 2026-11-16 from:
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson

Natural Earth data is public domain: https://www.naturalearthdata.com/about/terms-of-use/

Used only for illustrative vehicle changes along photo-to-photo timeline lines.
The 1:110m coastline omits small islands and has coastal approximations. A water
stretch must exceed 24 km on a leg of at least 35 km before showing a plane.
This does not identify actual travel mode, actual roads, flights, or a navigable route.
Loaded lazily only when a timeline includes a long leg; never sent to an external API.
