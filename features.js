/**
 * Single source of truth for Minimal Footprint privacy controls and defaults.
 * Imported by both the background service worker and the popup UI.
 */

export const STORAGE_KEY = "mf_settings";

export const PRIVACY_FEATURES = [
  {
    id: "hyperlinkAuditing",
    namespace: "websites",
    property: "hyperlinkAuditingEnabled",
    hardenedValue: false,
    defaultEnabled: true,
    title: "Block Hyperlink Auditing",
    description: "Stops background <a ping> link-click tracking beacons."
  },
  {
    id: "networkPrediction",
    namespace: "network",
    property: "networkPredictionEnabled",
    hardenedValue: false,
    defaultEnabled: true,
    title: "Disable Network Prefetch",
    description: "Prevents speculative DNS lookups and preconnections."
  },
  {
    id: "topicsApi",
    namespace: "websites",
    property: "topicsEnabled",
    hardenedValue: false,
    defaultEnabled: true,
    title: "Disable Topics API",
    description: "Turns off browser-inferred interest categories."
  },
  {
    id: "adMeasurement",
    namespace: "websites",
    property: "adMeasurementEnabled",
    hardenedValue: false,
    defaultEnabled: true,
    title: "Disable Ad Measurement",
    description: "Blocks cross-site attribution and ad aggregation."
  },
  {
    id: "fledgeApi",
    namespace: "websites",
    property: "fledgeEnabled",
    hardenedValue: false,
    defaultEnabled: true,
    title: "Disable Protected Audience",
    description: "Turns off on-device ad remarketing auctions."
  },
  {
    id: "stripReferrer",
    namespace: "websites",
    property: "referrersEnabled",
    hardenedValue: false,
    defaultEnabled: false,
    title: "Suppress HTTP Referer",
    description: "Omits Referer header (optional; may affect some sites)."
  }
];

/**
 * Creates a fresh copy of default extension settings.
 * @returns {{ enabled: boolean, showBadge: boolean, features: Record<string, boolean> }}
 */
export function buildDefaultSettings() {
  const features = {};
  for (const feature of PRIVACY_FEATURES) {
    features[feature.id] = feature.defaultEnabled;
  }
  return {
    enabled: true,
    showBadge: true,
    features
  };
}

/**
 * Merges raw stored settings with defaults and enforces boolean types.
 * @param {unknown} raw
 * @returns {{ enabled: boolean, showBadge: boolean, features: Record<string, boolean> }}
 */
export function normalizeSettings(raw) {
  const defaults = buildDefaultSettings();
  if (!raw || typeof raw !== "object") {
    return defaults;
  }

  const record = /** @type {Record<string, unknown>} */ (raw);
  const rawFeatures =
    record.features && typeof record.features === "object"
      ? /** @type {Record<string, unknown>} */ (record.features)
      : {};

  for (const feature of PRIVACY_FEATURES) {
    if (typeof rawFeatures[feature.id] === "boolean") {
      defaults.features[feature.id] = rawFeatures[feature.id];
    }
  }

  return {
    enabled: typeof record.enabled === "boolean" ? record.enabled : defaults.enabled,
    showBadge: typeof record.showBadge === "boolean" ? record.showBadge : defaults.showBadge,
    features: defaults.features
  };
}
