window.SNAPSHOT_INFO = {"built": "2026-12-07T01:18:07Z", "samples": 30};
// Static snapshot only (src/fraud_detect/dashboard/static_site.py prepends
// window.SNAPSHOT_INFO). Answers the dashboard's API calls from cached files,
// so nothing runs in real time. The live server never serves this file.
(function () {
  "use strict";
  const cache = new Map();

  async function load(file) {
    if (!cache.has(file)) {
      cache.set(file, fetch(file).then((r) => {
        if (!r.ok) throw new Error("this view was not cached in the snapshot");
        return r.json();
      }));
    }
    try {
      return await cache.get(file);
    } catch (e) {
      cache.delete(file);
      throw e;
    }
  }

  // Must match static_site.api_file and node_file.
  function apiFile(endpoint, params) {
    const parts = [endpoint.replace(/\//g, "_")];
    [...params.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .forEach(([k, v]) => parts.push(k + "-" + v));
    return "data/api/" + parts.join("__") + ".json";
  }
  const nodeFile = (endpoint, key) =>
    "data/nodes/" + endpoint.replace(/\//g, "_") + "__" + key + ".json";

  const NODE_KEYS = { classify: "target", "explain/node": "model", "attention/node": "model" };

  async function answerNode(endpoint, body) {
    const key = String(body[NODE_KEYS[endpoint]]);
    const sample = await load(nodeFile(endpoint, key));
    const draw = body.draw || "any";
    const picks = sample.draws[draw];
    if (!picks || !picks.length) {
      throw new Error(sample.errors[draw] || "No cached " + draw.replace(/_/g, " ") + " node for this model.");
    }
    let seed = body.seed;
    if (seed === null || seed === undefined) {
      seed = Math.floor(Math.random() * picks.length);
    } else if (!(Number.isInteger(seed) && seed >= 0 && seed < picks.length)) {
      throw new Error("This is a cached snapshot: only seeds 0 to " + (picks.length - 1) + " were saved. Leave the seed empty for a random cached node.");
    }
    return Object.assign({}, sample.items[picks[seed]], { cached: true });
  }

  window.SNAPSHOT_API = async function (path, options) {
    const url = new URL(path, window.location.href); // only its path and query are used
    const endpoint = url.pathname.replace(/^\/api\//, "");
    if (options && options.method === "POST") {
      if (!(endpoint in NODE_KEYS)) throw new Error("Not available in the cached snapshot.");
      return answerNode(endpoint, JSON.parse(options.body || "{}"));
    }
    return load(apiFile(endpoint, url.searchParams));
  };
})();
