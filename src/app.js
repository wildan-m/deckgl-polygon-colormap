/**
 * Urban Air Quality Monitor — main application entry point.
 *
 * Loads zone geometries and air-quality metrics from separate data sources,
 * builds a CPU-side color lookup table, and renders the polygons on a deck.gl
 * map using a custom getFillColor accessor that resolves colors from the
 * pre-computed Map.
 */

import { buildColorMap, lookupColor } from './color-engine.js';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const BASEMAP_STYLE =
  'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';

const INITIAL_VIEW = {
  latitude: 40.745,
  longitude: -73.970,
  zoom: 11.5,
  pitch: 0,
  bearing: 0,
};

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

/**
 * Fetch both datasets in parallel. The zone geometry and AQI metrics are
 * intentionally kept in separate files to mirror real-world pipelines where
 * spatial data and telemetry arrive through different channels.
 */
async function loadData() {
  const [zonesResponse, metricsResponse] = await Promise.all([
    fetch('./data/zones.geojson'),
    fetch('./data/metrics.json'),
  ]);

  const zones = await zonesResponse.json();
  const metrics = await metricsResponse.json();

  return { zones, metrics };
}

// ---------------------------------------------------------------------------
// Tooltip
// ---------------------------------------------------------------------------

/** Build an index for fast tooltip lookups. */
function buildMetricsIndex(metrics) {
  const index = new Map();
  for (const m of metrics) {
    index.set(m.zone_id, m);
  }
  return index;
}

function renderTooltip({ object }, metricsIndex) {
  if (!object) return null;

  const { zone_id, zone_name } = object.properties;
  const metric = metricsIndex.get(zone_id);

  if (!metric) {
    return { text: `${zone_name}\nNo data available` };
  }

  return {
    html: `
      <div style="font-family: sans-serif; padding: 4px 0;">
        <strong>${zone_name}</strong><br/>
        AQI: <strong>${metric.aqi_value}</strong><br/>
        <span style="font-size: 12px; color: #666;">${metric.category}</span>
      </div>
    `,
    style: {
      backgroundColor: 'rgba(255,255,255,0.95)',
      borderRadius: '6px',
      padding: '8px 12px',
      fontSize: '14px',
    },
  };
}

// ---------------------------------------------------------------------------
// Layer construction
// ---------------------------------------------------------------------------

/**
 * Create the GeoJsonLayer with a custom getFillColor accessor.
 *
 * KEY PATTERN: The colorMap is computed once on the CPU (via buildColorMap),
 * producing a Map<zone_id, [R, G, B, A]>. The accessor closes over this Map
 * and performs a simple lookup per feature. deck.gl then uploads the resolved
 * color array to the GPU for rendering.
 *
 * This "CPU-calculated color map + GPU rendering via accessor" approach is
 * used when colors are derived from an external data source that doesn't
 * live inside the GeoJSON properties, or when the color logic is too complex
 * for a simple attribute-based scale.
 *
 * @param {object} zones      GeoJSON FeatureCollection
 * @param {Map}    colorMap   Pre-computed zone_id -> RGBA lookup
 * @param {Map}    metricsIndex  zone_id -> metric object (for tooltips)
 */
function createAirQualityLayer(zones, colorMap, metricsIndex) {
  return new deck.GeoJsonLayer({
    id: 'air-quality-zones',
    data: zones,

    // Fill: look up the pre-computed color by zone_id.
    // This accessor is called once per feature. It extracts the zone_id from
    // the GeoJSON properties and resolves the RGBA value from the color Map.
    // If the zone_id has no entry (data gap), lookupColor returns a neutral
    // gray fallback.
    getFillColor: (feature) => {
      const zoneId = feature.properties.zone_id;
      return lookupColor(colorMap, zoneId);
    },

    // Stroke styling
    getLineColor: (feature) => {
      const zoneId = feature.properties.zone_id;
      // Darken the fill color for the outline
      const fill = lookupColor(colorMap, zoneId);
      return [
        Math.max(0, fill[0] - 40),
        Math.max(0, fill[1] - 40),
        Math.max(0, fill[2] - 40),
        220,
      ];
    },
    getLineWidth: 2,
    lineWidthUnits: 'pixels',

    stroked: true,
    filled: true,
    pickable: true,

    // Smooth transitions when data updates
    transitions: {
      getFillColor: 600,
    },

    // Tooltip handler
    onHover: (info) => {
      const tooltip = document.getElementById('tooltip');
      if (!info.object) {
        tooltip.style.display = 'none';
        return;
      }
      const result = renderTooltip(info, metricsIndex);
      if (result && result.html) {
        tooltip.innerHTML = result.html;
        tooltip.style.display = 'block';
        tooltip.style.left = `${info.x + 12}px`;
        tooltip.style.top = `${info.y + 12}px`;
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Initialization
// ---------------------------------------------------------------------------

async function init() {
  const { zones, metrics } = await loadData();

  // Step 1: Build the CPU-side color lookup from metrics data.
  // This decouples color computation from the render loop — colors are
  // resolved once when data arrives, not on every animation frame.
  const colorMap = buildColorMap(metrics);

  // Step 2: Build a metrics index for tooltip lookups.
  const metricsIndex = buildMetricsIndex(metrics);

  // Step 3: Create the deck.gl instance with the colored polygon layer.
  new deck.DeckGL({
    container: 'map',
    mapStyle: BASEMAP_STYLE,

    initialViewState: INITIAL_VIEW,
    controller: true,

    layers: [
      createAirQualityLayer(zones, colorMap, metricsIndex),
    ],
  });
}

init();
