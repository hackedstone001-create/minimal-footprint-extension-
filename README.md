# Minimal Footprint

A lightweight, privacy-focused Google Chrome extension (Manifest V3) for macOS that hardens native Chrome privacy settings without injecting scripts, touching webpage DOMs, or requesting host permissions.

## Features

All protections operate strictly through Chrome's built-in `chrome.privacy` API (`ChromeSetting` controls). When toggled off or paused, the extension calls `.clear({})` so Chrome reverts cleanly to your own browser preferences.

| Feature | Chrome Setting | Default | Purpose |
| --- | --- | --- | --- |
| Block Hyperlink Auditing | `privacy.websites.hyperlinkAuditingEnabled` | Enabled | Prevents background `<a ping>` link-click tracking beacons. |
| Disable Network Prefetch | `privacy.network.networkPredictionEnabled` | Enabled | Stops speculative DNS lookups and preconnections. |
| Disable Topics API | `privacy.websites.topicsEnabled` | Enabled | Turns off browser-inferred interest topics. |
| Disable Ad Measurement | `privacy.websites.adMeasurementEnabled` | Enabled | Disables cross-site attribution and private aggregation APIs. |
| Disable Protected Audience | `privacy.websites.fledgeEnabled` | Enabled | Turns off on-device ad remarketing auctions (FLEDGE). |
| Suppress HTTP Referer | `privacy.websites.referrersEnabled` | Disabled (optional) | Omits the `Referer` HTTP header on requests. |

### Interface & Settings
- **Dark-theme popup** with live status indicator (`Protection Active` / `Protection Paused`).
- **Master switch** to pause or resume all configured protections at once.
- **Per-feature toggles** with automatic detection of Chrome Enterprise policies or conflicting extensions (`Policy managed`, `Other extension`).
- **Toolbar badge toggle** to show or hide the count of enforced rules on the extension icon.
- **Reset to Defaults** button to restore default settings.

## Architecture & Security Model

```text
minimal-footprint-extension/
├── manifest.json       # MV3 manifest (permissions: privacy, storage)
├── features.js         # Shared declarative feature registry & settings normalizer
├── background.js       # MV3 service worker (applies settings, updates badge)
├── popup.html          # Popup markup
├── popup.css           # Minimal dark theme styles
├── popup.js            # Popup UI controller (communicates only with background.js)
├── icons/              # 16, 32, 48, 128 px PNG icons
└── README.md
```

- **Permissions**: Only `"privacy"` and `"storage"`. No `host_permissions`, no `tabs`, no `history`, no `webRequest`, no `scripting`, and no `content_scripts`.
- **Isolated Data**: Settings are saved only in `chrome.storage.local` under `mf_settings`. Webpage JavaScript cannot read or modify Chrome extension storage.
- **No Network Calls**: Zero external APIs, telemetry, analytics, or remote resources.
- **Strict Extension CSP**: `script-src 'self'; object-src 'none';` with ES modules and zero inline scripts or `innerHTML` injection.
- **No Fingerprint Spoofing / Security Interference**: Does not spoof `navigator`, `User-Agent`, `Canvas`, `WebGL`, or bypass CAPTCHA, anti-bot, or anti-cheat mechanisms.

## Installation (macOS / Google Chrome)

### Load via `chrome://extensions/`
1. Ensure the project folder is saved locally on your Mac (for example, `~/Desktop/minimal-footprint-extension`).
2. Open **Google Chrome** on macOS.
3. In the address bar, navigate to:
   ```text
   chrome://extensions/
   ```
4. Enable **Developer mode** using the toggle in the top-right corner of the page.
5. Click **Load unpacked** in the top-left toolbar.
6. Select the `minimal-footprint-extension` directory containing `manifest.json` and click **Select**.
7. *(Optional)* Click the **Extensions** puzzle-piece icon in Chrome's toolbar and click the **Pin** icon next to **Minimal Footprint** so the status badge and popup are one click away.

### Updating After Edits
If you modify any file in the extension folder, return to `chrome://extensions/` and click the circular **Reload** icon on the **Minimal Footprint** card.

## What Websites Can and Cannot Detect

### What Websites **Cannot** Detect
Because Minimal Footprint has **zero host permissions**, **zero content scripts**, **zero DOM modifications**, and **zero `web_accessible_resources`**, websites have no direct or side-channel mechanism to detect the extension itself:

1. **Extension Presence / ID Probing**: Websites cannot fetch `chrome-extension://<extension-id>/...` resources because no files are declared in `web_accessible_resources`.
2. **DOM & CSS Inspection**: No HTML elements, attributes, classes, or stylesheets are ever injected into any page.
3. **JavaScript Global Inspection**: No content scripts run in isolated or main worlds, and no browser globals (`window`, `navigator`, `document`, `fetch`, etc.) are patched or wrapped.
4. **Storage & Settings**: `chrome.storage.local` is strictly isolated in the extension origin; webpage scripts cannot inspect whether the extension is installed, paused, or which toggles are enabled.
5. **Fingerprint Anomalies**: Because the extension never alters `User-Agent`, `Canvas`, `WebGL`, `AudioContext`, screen metrics, or timezone properties, websites do not see inconsistent fingerprint signals.

### What Websites **Can** Observe (Browser-Native Behavior Only)
Websites **can** observe the standard effects of the underlying Chrome privacy settings—but those effects are **indistinguishable** from a user toggling the exact same switches manually in `chrome://settings`:

1. **No `<a ping>` Requests**: When `Block Hyperlink Auditing` is active, clicking a link with a `ping="..."` attribute will not send the background `POST` ping request to the server.
2. **No Speculative Preconnect/Prefetch Traffic**: When `Disable Network Prefetch` is active, servers will not receive speculative DNS or TCP/TLS preconnect traffic before a user actually navigates.
3. **Privacy Sandbox APIs Disabled**: When `Topics API`, `Ad Measurement`, or `Protected Audience` are disabled, site scripts calling `document.browsingTopics()`, `navigator.joinAdInterestGroup()`, or attribution headers observe that Privacy Sandbox APIs are turned off—identical to disabling them manually under **Chrome Settings → Privacy and security → Ad privacy**.
4. **Missing `Referer` Header *(only if `Suppress HTTP Referer` is enabled)***: Destination servers will see an empty `Referer` header, which is identical to navigating from a bookmark, typing a URL directly, or visiting from a site using `Referrer-Policy: no-referrer`.

## Requirements
- Google Chrome **111 or newer** (tested for current stable Chrome on macOS).
