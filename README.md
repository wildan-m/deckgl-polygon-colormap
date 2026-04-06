# Urban Air Quality Monitor

Real-time air quality zone visualization for urban environments, built with deck.gl.

Ingests AQI telemetry from monitoring stations and renders color-coded polygons over a MapLibre basemap. A custom color mapping engine translates raw AQI values into EPA-standard color brackets, producing a pre-computed lookup table that deck.gl polygon accessors consume at render time. Supports hover inspection for per-zone AQI readings and category labels.

## Stack

- **deck.gl** GeoJsonLayer with custom `getFillColor` / `getLineColor` accessors
- **MapLibre GL** basemap (CARTO Positron)
- Decoupled geometry + metrics data pipeline

## Run

```
npm start
```
