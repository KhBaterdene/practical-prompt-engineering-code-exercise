/**
 * Metadata Tracking System — Prompt Journal
 * Pure browser JavaScript (no external libraries).
 *
 * Output schema:
 * {
 *   model: string,
 *   createdAt: string (ISO 8601),
 *   updatedAt: string (ISO 8601),
 *   tokenEstimate: { min: number, max: number, confidence: 'high'|'medium'|'low' }
 * }
 */

const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MODEL_NAME_MAX = 100;

function isoNow() {
  return new Date().toISOString();
}

/**
 * @param {string} str
 * @param {string} field
 */
function validateIsoDate(str, field) {
  if (typeof str !== "string") {
    throw new Error(`Invalid ${field}: expected a string, got ${typeof str}`);
  }
  if (!ISO_8601_REGEX.test(str)) {
    throw new Error(
      `Invalid ${field}: must be ISO 8601 format (YYYY-MM-DDTHH:mm:ss.sssZ)`,
    );
  }
  const date = new Date(str);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${field}: not a real date`);
  }
}

/**
 * @param {string} name
 */
function validateModelName(name) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error("Model name must be a non-empty string");
  }
  if (name.trim().length > MODEL_NAME_MAX) {
    throw new Error(`Model name exceeds ${MODEL_NAME_MAX} character limit`);
  }
}

/**
 * Heuristic: treat text as code when common syntax markers appear.
 * @param {string} text
 * @returns {boolean}
 */
function detectIfCode(text) {
  return /[{}`;<>]|function\s|=>|class\s/.test(text);
}

/**
 * Escape text for safe HTML insertion.
 * @param {unknown} str
 * @returns {string}
 */
function sanitize(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

/**
 * Format an ISO timestamp for display.
 * @param {string} iso
 * @returns {string}
 */
function humanTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

/**
 * Estimate token range from text.
 *
 * Base: min = 0.75 * word_count, max = 0.25 * character_count
 * If isCode: multiply both by 1.3
 * Confidence from max: high <1000, medium 1000–5000, low >5000
 *
 * @param {string} text
 * @param {boolean} [isCode=false]
 * @returns {{ min: number, max: number, confidence: 'high'|'medium'|'low' }}
 */
function estimateTokens(text, isCode = false) {
  if (typeof text !== "string") {
    throw new Error("estimateTokens: text must be a string");
  }
  if (typeof isCode !== "boolean") {
    throw new Error("estimateTokens: isCode must be a boolean");
  }

  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = trimmed.length;

  let min = Math.round(0.75 * words);
  let max = Math.round(0.25 * chars);

  if (isCode) {
    min = Math.round(min * 1.3);
    max = Math.round(max * 1.3);
  }

  if (max < min) max = min;

  const confidence = max < 1000 ? "high" : max <= 5000 ? "medium" : "low";
  return { min, max, confidence };
}

/**
 * Create metadata for a prompt attached to a model.
 * @param {string} modelName
 * @param {string} content
 * @returns {{ model: string, createdAt: string, updatedAt: string, tokenEstimate: { min: number, max: number, confidence: 'high'|'medium'|'low' } }}
 */
function trackModel(modelName, content) {
  validateModelName(modelName);

  if (typeof content !== "string" || !content.trim()) {
    throw new Error("trackModel: content must be a non-empty string");
  }

  const createdAt = isoNow();
  const tokenEstimate = estimateTokens(content, detectIfCode(content));

  return {
    model: modelName.trim(),
    createdAt,
    updatedAt: createdAt,
    tokenEstimate,
  };
}

/**
 * Refresh updatedAt and ensure it is not earlier than createdAt.
 * @param {object} metadata
 * @returns {object}
 */
function updateTimestamps(metadata) {
  if (!metadata || typeof metadata !== "object") {
    throw new Error("updateTimestamps: metadata object required");
  }

  validateIsoDate(metadata.createdAt, "createdAt");

  metadata.updatedAt = isoNow();
  validateIsoDate(metadata.updatedAt, "updatedAt");

  if (new Date(metadata.updatedAt) < new Date(metadata.createdAt)) {
    throw new Error("updateTimestamps: updatedAt cannot be earlier than createdAt");
  }

  return metadata;
}

/**
 * Load analyzer/metadata.html template into the document (once).
 * @returns {Promise<HTMLTemplateElement|null>}
 */
async function ensureMetadataTemplate() {
  let template = document.getElementById("metadata-card-template");
  if (template) return template;

  try {
    const response = await fetch("./analyzer/metadata.html");
    if (!response.ok) {
      throw new Error(`Failed to load metadata.html (${response.status})`);
    }
    const html = await response.text();
    const holder = document.createElement("div");
    holder.innerHTML = html.trim();
    template = holder.querySelector("#metadata-card-template");
    if (!template) {
      throw new Error("metadata-card-template not found in metadata.html");
    }
    document.body.appendChild(template);
    return template;
  } catch (err) {
    console.warn("Could not load metadata.html template:", err.message);
    return null;
  }
}

/**
 * Build a DOM element that displays metadata on a prompt card.
 * Prefers the HTML template from analyzer/metadata.html.
 * @param {object} meta
 * @returns {HTMLElement}
 */
function buildMetadataElement(meta) {
  try {
    if (!meta || typeof meta !== "object") {
      throw new Error("metadata object required");
    }
    validateModelName(meta.model);
    validateIsoDate(meta.createdAt, "createdAt");
    validateIsoDate(meta.updatedAt, "updatedAt");

    if (
      !meta.tokenEstimate ||
      typeof meta.tokenEstimate.min !== "number" ||
      typeof meta.tokenEstimate.max !== "number" ||
      !["high", "medium", "low"].includes(meta.tokenEstimate.confidence)
    ) {
      throw new Error("tokenEstimate is missing or invalid");
    }
  } catch (err) {
    const fallback = document.createElement("div");
    fallback.className = "meta meta-error";
    fallback.textContent = `Metadata invalid: ${err.message}`;
    return fallback;
  }

  const confidence = meta.tokenEstimate.confidence;
  const template = document.getElementById("metadata-card-template");

  if (template?.content?.firstElementChild) {
    const root = template.content.firstElementChild.cloneNode(true);
    root.querySelector('[data-meta="model"]').textContent = meta.model;

    const badge = root.querySelector('[data-meta="token-badge"]');
    badge.className = `token-badge ${confidence}`;

    root.querySelector('[data-meta="token-range"]').textContent =
      `${meta.tokenEstimate.min}–${meta.tokenEstimate.max} tokens`;
    root.querySelector('[data-meta="token-confidence"]').textContent =
      confidence.toUpperCase();

    const created = root.querySelector('[data-meta="created"]');
    created.title = meta.createdAt;
    created.textContent = `Created: ${humanTime(meta.createdAt)}`;

    const updated = root.querySelector('[data-meta="updated"]');
    updated.title = meta.updatedAt;
    updated.textContent = `Updated: ${humanTime(meta.updatedAt)}`;

    return root;
  }

  // Fallback when template is not yet in the DOM
  const div = document.createElement("div");
  div.className = "meta";
  div.setAttribute("aria-label", "Prompt metadata");
  div.innerHTML = `
    <div class="meta-row">
      <span class="meta-label">Model</span>
      <span class="meta-model">${sanitize(meta.model)}</span>
      <span class="token-badge ${confidence}" title="Estimated tokens (min–max)">
        <span class="token-range">${meta.tokenEstimate.min}–${meta.tokenEstimate.max} tokens</span>
        <span class="token-confidence">${confidence.toUpperCase()}</span>
      </span>
    </div>
    <div class="meta-time">
      <span title="${sanitize(meta.createdAt)}">Created: ${humanTime(meta.createdAt)}</span>
      <span title="${sanitize(meta.updatedAt)}">Updated: ${humanTime(meta.updatedAt)}</span>
    </div>
  `;
  return div;
}

/**
 * Sort prompts by metadata.createdAt descending (newest first).
 * Falls back to missing dates as oldest.
 * @param {Array<{ metadata?: { createdAt?: string } }>} prompts
 * @returns {Array}
 */
function sortByCreatedAtDesc(prompts) {
  return prompts.slice().sort((a, b) => {
    const aTime = a.metadata?.createdAt
      ? new Date(a.metadata.createdAt).getTime()
      : 0;
    const bTime = b.metadata?.createdAt
      ? new Date(b.metadata.createdAt).getTime()
      : 0;
    return bTime - aTime;
  });
}

// Expose for the prompt library (browser globals, no bundler).
window.PromptMetadata = {
  trackModel,
  updateTimestamps,
  estimateTokens,
  buildMetadataElement,
  ensureMetadataTemplate,
  sortByCreatedAtDesc,
  validateIsoDate,
  validateModelName,
  humanTime,
};
