/**
 * Color Engine — CPU-side color computation for deck.gl polygon layers.
 *
 * Builds a pre-computed color lookup table (Map<zone_id, RGBA>) from raw
 * metric values, so the deck.gl accessor can resolve colors in O(1) without
 * per-frame calculation overhead.
 *
 * The separation of "data -> color" mapping from the rendering layer mirrors
 * production patterns where metric data arrives from a different pipeline
 * than geometry data.
 */

// ---------------------------------------------------------------------------
// AQI breakpoints and their associated colors (EPA standard palette)
// ---------------------------------------------------------------------------
const AQI_BREAKPOINTS = [
  { min: 0,   max: 50,  color: [0, 228, 0] },       // Good — green
  { min: 51,  max: 100, color: [255, 255, 0] },      // Moderate — yellow
  { min: 101, max: 150, color: [255, 126, 0] },      // USG — orange
  { min: 151, max: 200, color: [255, 0, 0] },        // Unhealthy — red
  { min: 201, max: 300, color: [143, 63, 151] },     // Very Unhealthy — purple
  { min: 301, max: 500, color: [126, 0, 35] },       // Hazardous — maroon
];

/** Default fill when a zone has no metric data. */
const DEFAULT_COLOR = [180, 180, 180, 160];

/**
 * Resolve an AQI value to an RGBA color tuple.
 *
 * Walks the EPA breakpoint table and returns the matching bracket color.
 * Values outside the table range are clamped to the nearest bracket.
 *
 * @param {number} value  AQI reading (0-500)
 * @returns {[number, number, number, number]} RGBA color array
 */
export function getAqiColor(value) {
  for (const bp of AQI_BREAKPOINTS) {
    if (value >= bp.min && value <= bp.max) {
      return [...bp.color, 180]; // semi-transparent fill
    }
  }
  // Clamp to the highest bracket for out-of-range values
  const last = AQI_BREAKPOINTS[AQI_BREAKPOINTS.length - 1];
  return [...last.color, 180];
}

/**
 * Build a color lookup Map from a metrics array.
 *
 * This is the core of the "CPU-calculated color map" pattern: we iterate the
 * metrics once on the CPU, produce a Map<zone_id, RGBA>, and hand it to the
 * deck.gl accessor. The accessor then performs a simple Map.get() per feature
 * rather than recomputing the color scale on every render pass.
 *
 * @param {Array<{zone_id: number, aqi_value: number}>} metrics
 * @returns {Map<number, [number, number, number, number]>} zone_id -> RGBA
 */
export function buildColorMap(metrics) {
  const colorMap = new Map();

  for (const entry of metrics) {
    const rgba = getAqiColor(entry.aqi_value);
    colorMap.set(entry.zone_id, rgba);
  }

  return colorMap;
}

/**
 * Retrieve the fill color for a given zone_id, with a safe fallback.
 *
 * @param {Map<number, [number, number, number, number]>} colorMap
 * @param {number} zoneId
 * @returns {[number, number, number, number]}
 */
export function lookupColor(colorMap, zoneId) {
  return colorMap.get(zoneId) || DEFAULT_COLOR;
}
