"use strict";

(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OnCueBackup = factory();
})(globalThis, function () {
  const MAX_BYTES = 50 * 1024 * 1024;
  const format = "on-cue-library";

  function serialize(scripts) {
    return JSON.stringify({ format, version: 1, scripts: scripts.map(({ title, body }) => ({ title, body })) }, null, 2);
  }

  function parse(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("This is not a valid JSON backup. Choose an On Cue library backup.");
    }
    if (!data || typeof data !== "object" || Array.isArray(data) || data.format !== format) {
      throw new Error("This is not an On Cue library backup.");
    }
    if (data.version !== 1) throw new Error("This backup version is not supported by this app.");
    if (!Array.isArray(data.scripts) || !data.scripts.every(script =>
      script && typeof script === "object" && !Array.isArray(script) &&
      typeof script.title === "string" && typeof script.body === "string")) {
      throw new Error("This backup has invalid scripts; every script needs a title and body.");
    }
    return data.scripts.map(({ title, body }) => ({ title, body }));
  }

  function restore(state, scripts, makeId, persist) {
    const ids = new Set(state.scripts.map(script => script.id));
    const additions = scripts.map(({ title, body }) => {
      let id;
      for (let attempt = 0; attempt < 100; attempt++) {
        id = makeId();
        if (typeof id === "string" && id && !ids.has(id)) break;
        id = null;
      }
      if (!id) throw new Error("Could not create unique script IDs. Try restoring again.");
      ids.add(id);
      return { id, title, body };
    });
    const next = { ...state, scripts: [...state.scripts, ...additions] };
    if (!persist(next)) return null;
    return next;
  }

  return { MAX_BYTES, serialize, parse, restore };
});
