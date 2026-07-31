const STORAGE_KEY = "promptLibraryItems";
const BACKUP_KEY = "promptLibraryItemsBackup";
const EXPORT_VERSION = 1;

const promptForm = document.getElementById("prompt-form");
const promptList = document.getElementById("prompt-list");
const titleInput = document.getElementById("prompt-title");
const modelInput = document.getElementById("prompt-model");
const contentInput = document.getElementById("prompt-content");
const formError = document.getElementById("form-error");
const exportBtn = document.getElementById("export-btn");
const importBtn = document.getElementById("import-btn");
const importFileInput = document.getElementById("import-file");
const dataStatus = document.getElementById("data-status");

const editingNoteIds = new Set();

function getPrompts() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePrompts(prompts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

function getPreview(text, wordLimit = 12) {
  const words = text.trim().split(/\s+/);
  if (words.length <= wordLimit) return words.join(" ");
  return `${words.slice(0, wordLimit).join(" ")}...`;
}

function showFormError(message) {
  formError.hidden = !message;
  formError.textContent = message || "";
}

function renderPrompts() {
  const prompts = window.PromptMetadata.sortByCreatedAtDesc(getPrompts());
  promptList.innerHTML = "";

  if (!prompts.length) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty-state";
    emptyMessage.textContent = "No saved prompts yet.";
    promptList.appendChild(emptyMessage);
    return;
  }

  prompts.forEach((prompt) => {
    const card = document.createElement("article");
    card.className = "prompt-card";

    const header = document.createElement("div");
    header.className = "prompt-card-header";

    const title = document.createElement("h3");
    title.textContent = prompt.title;

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-btn";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => {
      deletePrompt(prompt.id);
    });

    const preview = document.createElement("p");
    preview.className = "preview";
    preview.textContent = getPreview(prompt.content);

    const starRating = createStarRating(prompt.id, prompt.rating || 0);
    const noteSection = createNoteSection(prompt.id, prompt.note || "");

    header.append(title, deleteButton);
    card.append(header, preview, starRating);

    if (prompt.metadata) {
      try {
        card.appendChild(
          window.PromptMetadata.buildMetadataElement(prompt.metadata),
        );
      } catch (err) {
        console.warn("metadata render failed", err);
      }
    }

    card.append(noteSection);
    promptList.appendChild(card);
  });
}

function deletePrompt(id) {
  const prompts = getPrompts();
  const updatedPrompts = prompts.filter((prompt) => prompt.id !== id);
  savePrompts(updatedPrompts);
  renderPrompts();
}

function setRating(promptId, rating) {
  const prompts = getPrompts();
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return;
  prompt.rating = rating;

  if (prompt.metadata) {
    try {
      window.PromptMetadata.updateTimestamps(prompt.metadata);
    } catch (err) {
      console.warn("Failed to update metadata timestamps", err);
    }
  }

  savePrompts(prompts);
  renderPrompts();
}

function createStarRating(promptId, currentRating) {
  const container = document.createElement("div");
  container.className = "star-rating";

  for (let i = 1; i <= 5; i++) {
    const star = document.createElement("button");
    star.type = "button";
    star.className = i <= currentRating ? "star filled" : "star";
    star.textContent = "\u2605";
    star.setAttribute("aria-label", `Rate ${i} star${i > 1 ? "s" : ""}`);
    star.addEventListener("click", () => setRating(promptId, i));
    container.appendChild(star);
  }

  return container;
}

function saveNote(promptId, text) {
  const prompts = getPrompts();
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return;
  prompt.note = text.trim();

  if (prompt.metadata) {
    try {
      window.PromptMetadata.updateTimestamps(prompt.metadata);
    } catch (err) {
      console.warn("Failed to update metadata timestamps", err);
    }
  }

  savePrompts(prompts);
  editingNoteIds.delete(promptId);
  renderPrompts();
}

function deleteNote(promptId) {
  if (!confirm("Delete this note?")) return;
  const prompts = getPrompts();
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return;
  prompt.note = "";

  if (prompt.metadata) {
    try {
      window.PromptMetadata.updateTimestamps(prompt.metadata);
    } catch (err) {
      console.warn("Failed to update metadata timestamps", err);
    }
  }

  savePrompts(prompts);
  editingNoteIds.delete(promptId);
  renderPrompts();
}

function createNoteSection(promptId, note) {
  const container = document.createElement("div");
  container.className = "note-section";

  if (editingNoteIds.has(promptId)) {
    const textarea = document.createElement("textarea");
    textarea.className = "note-textarea";
    textarea.rows = 3;
    textarea.value = note;

    const actions = document.createElement("div");
    actions.className = "note-actions";

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.className = "note-save-btn";
    saveButton.textContent = "Save";
    saveButton.addEventListener("click", () => {
      saveNote(promptId, textarea.value);
    });

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.className = "note-cancel-btn";
    cancelButton.textContent = "Cancel";
    cancelButton.addEventListener("click", () => {
      editingNoteIds.delete(promptId);
      renderPrompts();
    });

    actions.append(saveButton, cancelButton);
    container.append(textarea, actions);
    return container;
  }

  const text = document.createElement("p");
  text.className = "note-text";
  text.textContent = note || "Add a note...";

  const actions = document.createElement("div");
  actions.className = "note-actions";

  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "note-edit-btn";
  editButton.textContent = note ? "Edit" : "Add Note";
  editButton.addEventListener("click", () => {
    editingNoteIds.add(promptId);
    renderPrompts();
  });

  actions.append(editButton);

  if (note) {
    const deleteNoteButton = document.createElement("button");
    deleteNoteButton.type = "button";
    deleteNoteButton.className = "note-delete-btn";
    deleteNoteButton.textContent = "Delete";
    deleteNoteButton.addEventListener("click", () => {
      deleteNote(promptId);
    });
    actions.append(deleteNoteButton);
  }

  container.append(text, actions);
  return container;
}

/* -------------------------------------------------------------------------- */
/* Export / Import                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Export schema (version 1):
 * {
 *   version: number,
 *   exportedAt: string (ISO 8601),
 *   statistics: {
 *     totalPrompts: number,
 *     averageRating: number,
 *     mostUsedModel: string | null
 *   },
 *   prompts: Array<{
 *     id, title, content, rating, note?,
 *     metadata?: { model, createdAt, updatedAt, tokenEstimate }
 *   }>
 * }
 */

function showDataStatus(message, type = "info") {
  if (!dataStatus) return;
  dataStatus.hidden = !message;
  dataStatus.textContent = message || "";
  dataStatus.classList.remove("is-success", "is-error", "is-info");
  if (message) dataStatus.classList.add(`is-${type}`);
}

function validatePromptIntegrity(prompt, index) {
  const label = `Prompt at index ${index}`;

  if (!prompt || typeof prompt !== "object") {
    throw new Error(`${label}: expected an object`);
  }
  if (typeof prompt.id !== "string" || !prompt.id.trim()) {
    throw new Error(`${label}: missing or invalid id`);
  }
  if (typeof prompt.title !== "string" || !prompt.title.trim()) {
    throw new Error(`${label} (${prompt.id}): missing or invalid title`);
  }
  if (typeof prompt.content !== "string" || !prompt.content.trim()) {
    throw new Error(`${label} (${prompt.id}): missing or invalid content`);
  }
  if (
    prompt.rating !== undefined &&
    (typeof prompt.rating !== "number" ||
      prompt.rating < 0 ||
      prompt.rating > 5 ||
      !Number.isFinite(prompt.rating))
  ) {
    throw new Error(`${label} (${prompt.id}): rating must be a number 0–5`);
  }
  if (prompt.note !== undefined && typeof prompt.note !== "string") {
    throw new Error(`${label} (${prompt.id}): note must be a string`);
  }

  if (prompt.metadata !== undefined) {
    if (!prompt.metadata || typeof prompt.metadata !== "object") {
      throw new Error(`${label} (${prompt.id}): metadata must be an object`);
    }
    try {
      window.PromptMetadata.validateModelName(prompt.metadata.model);
      window.PromptMetadata.validateIsoDate(
        prompt.metadata.createdAt,
        "createdAt",
      );
      window.PromptMetadata.validateIsoDate(
        prompt.metadata.updatedAt,
        "updatedAt",
      );
    } catch (err) {
      throw new Error(`${label} (${prompt.id}): ${err.message}`);
    }

    const te = prompt.metadata.tokenEstimate;
    if (
      !te ||
      typeof te.min !== "number" ||
      typeof te.max !== "number" ||
      !["high", "medium", "low"].includes(te.confidence)
    ) {
      throw new Error(
        `${label} (${prompt.id}): metadata.tokenEstimate is missing or invalid`,
      );
    }
  }

  return true;
}

function validatePromptsIntegrity(prompts) {
  if (!Array.isArray(prompts)) {
    throw new Error("Data integrity check failed: prompts must be an array");
  }

  const seenIds = new Set();
  prompts.forEach((prompt, index) => {
    validatePromptIntegrity(prompt, index);
    if (seenIds.has(prompt.id)) {
      throw new Error(
        `Data integrity check failed: duplicate id "${prompt.id}" in local data`,
      );
    }
    seenIds.add(prompt.id);
  });

  return true;
}

function computeStatistics(prompts) {
  const totalPrompts = prompts.length;

  const rated = prompts.filter(
    (p) => typeof p.rating === "number" && p.rating > 0,
  );
  const averageRating =
    rated.length === 0
      ? 0
      : Math.round(
          (rated.reduce((sum, p) => sum + p.rating, 0) / rated.length) * 100,
        ) / 100;

  const modelCounts = new Map();
  for (const prompt of prompts) {
    const model = prompt.metadata?.model?.trim();
    if (!model) continue;
    modelCounts.set(model, (modelCounts.get(model) || 0) + 1);
  }

  let mostUsedModel = null;
  let maxCount = 0;
  for (const [model, count] of modelCounts) {
    if (count > maxCount) {
      maxCount = count;
      mostUsedModel = model;
    }
  }

  return { totalPrompts, averageRating, mostUsedModel };
}

function buildExportPayload(prompts) {
  validatePromptsIntegrity(prompts);

  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    statistics: computeStatistics(prompts),
    prompts: prompts.map((prompt) => ({
      id: prompt.id,
      title: prompt.title,
      content: prompt.content,
      rating: typeof prompt.rating === "number" ? prompt.rating : 0,
      note: typeof prompt.note === "string" ? prompt.note : "",
      ...(prompt.metadata ? { metadata: prompt.metadata } : {}),
    })),
  };
}

function formatExportFilename(exportedAt) {
  const stamp = exportedAt
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace("Z", "");
  return `prompt-library-export_${stamp}.json`;
}

function exportPrompts() {
  try {
    const prompts = getPrompts();
    const payload = buildExportPayload(prompts);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = formatExportFilename(payload.exportedAt);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    const stats = payload.statistics;
    showDataStatus(
      `Exported ${stats.totalPrompts} prompt${stats.totalPrompts === 1 ? "" : "s"}` +
        ` (avg rating ${stats.averageRating}` +
        (stats.mostUsedModel ? `, most used: ${stats.mostUsedModel}` : "") +
        ").",
      "success",
    );
  } catch (err) {
    console.error("Export failed", err);
    showDataStatus(`Export failed: ${err.message}`, "error");
  }
}

function validateImportPayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid file: root value must be a JSON object");
  }

  if (typeof data.version !== "number" || !Number.isFinite(data.version)) {
    throw new Error('Invalid file: missing or invalid "version" number');
  }
  if (data.version > EXPORT_VERSION) {
    throw new Error(
      `Unsupported export version ${data.version}. This app supports up to version ${EXPORT_VERSION}.`,
    );
  }
  if (data.version < 1) {
    throw new Error(`Invalid export version ${data.version}`);
  }

  if (typeof data.exportedAt !== "string" || !data.exportedAt.trim()) {
    throw new Error('Invalid file: missing or invalid "exportedAt" timestamp');
  }
  const exportedAtDate = new Date(data.exportedAt);
  if (Number.isNaN(exportedAtDate.getTime())) {
    throw new Error('Invalid file: "exportedAt" is not a valid date');
  }

  if (!Array.isArray(data.prompts)) {
    throw new Error('Invalid file: "prompts" must be an array');
  }

  if (data.statistics !== undefined) {
    if (!data.statistics || typeof data.statistics !== "object") {
      throw new Error('Invalid file: "statistics" must be an object');
    }
  }

  const seenIds = new Set();
  data.prompts.forEach((prompt, index) => {
    validatePromptIntegrity(prompt, index);
    if (seenIds.has(prompt.id)) {
      throw new Error(
        `Invalid file: duplicate prompt id "${prompt.id}" inside the import`,
      );
    }
    seenIds.add(prompt.id);
  });

  return true;
}

function backupExistingData(prompts) {
  const snapshot = {
    backedUpAt: new Date().toISOString(),
    prompts: JSON.parse(JSON.stringify(prompts)),
  };
  localStorage.setItem(BACKUP_KEY, JSON.stringify(snapshot));
  return snapshot;
}

function restoreFromBackup() {
  const raw = localStorage.getItem(BACKUP_KEY);
  if (!raw) {
    throw new Error("No backup available to restore");
  }

  let snapshot;
  try {
    snapshot = JSON.parse(raw);
  } catch {
    throw new Error("Backup data is corrupted and cannot be restored");
  }

  if (!snapshot || !Array.isArray(snapshot.prompts)) {
    throw new Error("Backup data is missing a prompts array");
  }

  validatePromptsIntegrity(snapshot.prompts);
  savePrompts(snapshot.prompts);
  return snapshot;
}

function findDuplicateIds(existingPrompts, importedPrompts) {
  const existingIds = new Set(existingPrompts.map((p) => p.id));
  return importedPrompts.filter((p) => existingIds.has(p.id));
}

/**
 * Ask how to resolve ID conflicts.
 * Returns: "skip" | "overwrite" | "cancel"
 */
function resolveMergeConflicts(duplicates) {
  const count = duplicates.length;
  const sample = duplicates
    .slice(0, 3)
    .map((p) => `• ${p.title || p.id}`)
    .join("\n");
  const more =
    count > 3 ? `\n…and ${count - 3} more` : "";

  const overwrite = confirm(
    `${count} prompt${count === 1 ? "" : "s"} already exist with the same ID:\n\n` +
      `${sample}${more}\n\n` +
      "OK = overwrite existing with imported versions\n" +
      "Cancel = keep existing and skip those imports",
  );

  return overwrite ? "overwrite" : "skip";
}

/**
 * Ask merge vs replace when local data already exists.
 * Returns: "merge" | "replace" | "cancel"
 */
function chooseImportMode(existingCount, importedCount) {
  if (existingCount === 0) return "replace";

  const merge = confirm(
    `You already have ${existingCount} prompt${existingCount === 1 ? "" : "s"} saved.\n\n` +
      `Import file contains ${importedCount} prompt${importedCount === 1 ? "" : "s"}.\n\n` +
      "OK = Merge with existing library\n" +
      "Cancel = see replace option",
  );

  if (merge) return "merge";

  const replace = confirm(
    "Replace ALL existing prompts with the imported file?\n\n" +
      "This cannot be undone (a temporary backup is kept for this session).\n\n" +
      "OK = Replace everything\n" +
      "Cancel = Abort import",
  );

  return replace ? "replace" : "cancel";
}

function mergePrompts(existing, imported, conflictStrategy) {
  const byId = new Map(existing.map((p) => [p.id, p]));
  let added = 0;
  let overwritten = 0;
  let skipped = 0;

  for (const incoming of imported) {
    const normalized = {
      id: incoming.id,
      title: incoming.title.trim(),
      content: incoming.content.trim(),
      rating: typeof incoming.rating === "number" ? incoming.rating : 0,
      note: typeof incoming.note === "string" ? incoming.note : "",
      ...(incoming.metadata ? { metadata: incoming.metadata } : {}),
    };

    if (!byId.has(normalized.id)) {
      byId.set(normalized.id, normalized);
      added += 1;
      continue;
    }

    if (conflictStrategy === "overwrite") {
      byId.set(normalized.id, normalized);
      overwritten += 1;
    } else {
      skipped += 1;
    }
  }

  return {
    prompts: Array.from(byId.values()),
    added,
    overwritten,
    skipped,
  };
}

function applyImport(payload, mode, conflictStrategy) {
  const existing = getPrompts();
  backupExistingData(existing);

  try {
    let nextPrompts;
    let summary;

    if (mode === "replace") {
      nextPrompts = payload.prompts.map((incoming) => ({
        id: incoming.id,
        title: incoming.title.trim(),
        content: incoming.content.trim(),
        rating: typeof incoming.rating === "number" ? incoming.rating : 0,
        note: typeof incoming.note === "string" ? incoming.note : "",
        ...(incoming.metadata ? { metadata: incoming.metadata } : {}),
      }));
      validatePromptsIntegrity(nextPrompts);
      savePrompts(nextPrompts);
      summary = {
        mode: "replace",
        total: nextPrompts.length,
        added: nextPrompts.length,
        overwritten: 0,
        skipped: 0,
      };
    } else {
      const result = mergePrompts(
        existing,
        payload.prompts,
        conflictStrategy || "skip",
      );
      validatePromptsIntegrity(result.prompts);
      savePrompts(result.prompts);
      summary = {
        mode: "merge",
        total: result.prompts.length,
        added: result.added,
        overwritten: result.overwritten,
        skipped: result.skipped,
      };
    }

    editingNoteIds.clear();
    renderPrompts();
    return summary;
  } catch (err) {
    try {
      restoreFromBackup();
      editingNoteIds.clear();
      renderPrompts();
      throw new Error(
        `${err.message} Existing data was restored from backup.`,
      );
    } catch (rollbackErr) {
      if (rollbackErr.message.includes("Existing data was restored")) {
        throw rollbackErr;
      }
      throw new Error(
        `${err.message} Rollback also failed: ${rollbackErr.message}`,
      );
    }
  }
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () =>
      reject(new Error("Failed to read the selected file"));
    reader.readAsText(file);
  });
}

async function importPromptsFromFile(file) {
  if (!file) {
    throw new Error("No file selected");
  }
  if (
    file.type &&
    file.type !== "application/json" &&
    file.type !== "text/json" &&
    !file.name.toLowerCase().endsWith(".json")
  ) {
    throw new Error("Please choose a .json export file");
  }

  let text;
  try {
    text = await readFileAsText(file);
  } catch (err) {
    throw new Error(err.message || "Could not read the file");
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON: the file could not be parsed");
  }

  validateImportPayload(data);

  const existing = getPrompts();
  const mode = chooseImportMode(existing.length, data.prompts.length);
  if (mode === "cancel") {
    showDataStatus("Import cancelled.", "info");
    return;
  }

  let conflictStrategy = "skip";
  if (mode === "merge") {
    const duplicates = findDuplicateIds(existing, data.prompts);
    if (duplicates.length > 0) {
      conflictStrategy = resolveMergeConflicts(duplicates);
    }
  }

  const summary = applyImport(data, mode, conflictStrategy);

  if (summary.mode === "replace") {
    showDataStatus(
      `Import complete: replaced library with ${summary.total} prompt${summary.total === 1 ? "" : "s"}.`,
      "success",
    );
  } else {
    const parts = [
      `added ${summary.added}`,
      summary.overwritten ? `overwrote ${summary.overwritten}` : null,
      summary.skipped ? `skipped ${summary.skipped}` : null,
    ].filter(Boolean);
    showDataStatus(
      `Import complete (${parts.join(", ")}). Library now has ${summary.total} prompt${summary.total === 1 ? "" : "s"}.`,
      "success",
    );
  }
}

promptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showFormError("");

  const title = titleInput.value.trim();
  const model = modelInput.value.trim();
  const content = contentInput.value.trim();
  if (!title || !model || !content) return;

  let metadata;
  try {
    metadata = window.PromptMetadata.trackModel(model, content);
  } catch (err) {
    showFormError(err.message || "Failed to create metadata");
    return;
  }

  const prompts = getPrompts();
  const newPrompt = {
    id: crypto.randomUUID(),
    title,
    content,
    rating: 0,
    metadata,
  };

  prompts.unshift(newPrompt);
  savePrompts(prompts);
  promptForm.reset();
  titleInput.focus();
  renderPrompts();
});

exportBtn?.addEventListener("click", () => {
  exportPrompts();
});

importBtn?.addEventListener("click", () => {
  showDataStatus("");
  importFileInput?.click();
});

importFileInput?.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";

  if (!file) return;

  try {
    showDataStatus("Importing…", "info");
    await importPromptsFromFile(file);
  } catch (err) {
    console.error("Import failed", err);
    showDataStatus(`Import failed: ${err.message}`, "error");
  }
});

renderPrompts();
