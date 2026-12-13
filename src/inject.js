/*
 * MAIN-world script, runs at document_start in every YouTube frame.
 *
 * Strategy: let YouTube download everything normally (no network blocking, so
 * no failed requests for its detection code to notice), but remove ad data from
 * the parsed responses before the player reads them. The player then simply
 * believes there are no ads for this video.
 *
 * Entry points covered:
 *   - JSON.parse                  (XHR paths, embedded player config, text()+parse)
 *   - Response.prototype.json     (fetch to /youtubei/v1/player, /next, /browse ...)
 *   - window.ytInitialPlayerResponse / ytInitialData (inline object literals on first load)
 *
 * Every function we replace reports native source through
 * Function.prototype.toString, which is the most common integrity check.
 */
(() => {
  'use strict';

  let DEBUG = false;
  try { DEBUG = localStorage.getItem('ytab_debug') === '1'; } catch (_) { /* sandboxed frame */ }
  const log = (...a) => { if (DEBUG) console.debug('[ytab]', ...a); };

  // ---------------------------------------------------------------- disguise
  const nativeToString = Function.prototype.toString;
  const disguised = new WeakMap(); // replacement -> function whose source it reports

  const toStringProxy = new Proxy(nativeToString, {
    apply(target, thisArg, args) {
      return Reflect.apply(target, disguised.has(thisArg) ? disguised.get(thisArg) : thisArg, args);
    },
  });
  disguised.set(toStringProxy, nativeToString);
  Function.prototype.toString = toStringProxy;

  // Replace obj[key] with a Proxy around the original. A Proxy keeps name,
  // length and prototype identical; toString is redirected above.
  function wrap(obj, key, apply) {
    const orig = obj && obj[key];
    if (typeof orig !== 'function') return;
    const p = new Proxy(orig, { apply });
    disguised.set(p, orig);
    obj[key] = p;
  }

  // ------------------------------------------------------------------ pruning
  // Player-level ad data (pre/mid/post-rolls, companion ads, ad heartbeat).
  const AD_KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];

  // Feed / search / sidebar items that are ads. Removing them from the data
  // avoids the empty gaps that CSS-only hiding leaves behind.
  const AD_RENDERERS = new Set([
    'adSlotRenderer',
    'promotedSparklesWebRenderer',
    'promotedVideoRenderer',
    'compactPromotedVideoRenderer',
    'displayAdRenderer',
    'searchPyvRenderer',
    'inFeedAdLayoutRenderer',
    'bannerPromoRenderer',
    'statementBannerRenderer',
    'brandVideoSingletonRenderer',
    'brandVideoShelfRenderer',
  ]);

  // The "Ad blockers are not allowed" dialog is delivered as data, too.
  const ENFORCEMENT_KEYS = ['enforcementMessageViewModel'];

  // Cheap pre-check on raw JSON text so most parses cost one regex scan.
  const MARKER = /"(?:adPlacements|adSlots|playerAds|adBreakHeartbeatParams|adSlotRenderer|promotedSparklesWebRenderer|promotedVideoRenderer|compactPromotedVideoRenderer|displayAdRenderer|searchPyvRenderer|inFeedAdLayoutRenderer|bannerPromoRenderer|statementBannerRenderer|brandVideoSingletonRenderer|brandVideoShelfRenderer|enforcementMessageViewModel)"/;

  function isAdOnly(o) {
    if (!o || typeof o !== 'object') return false;
    const keys = Object.keys(o);
    return keys.length > 0 && keys.every((k) => AD_RENDERERS.has(k));
  }

  function isAdItem(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    if (isAdOnly(item)) return true;
    const wrapper = item.richItemRenderer || item.richSectionRenderer;
    return !!(wrapper && isAdOnly(wrapper.content));
  }

  function del(o, k) {
    try { return delete o[k]; } catch (_) { return false; }
  }

  function walk(node, depth) {
    if (node === null || typeof node !== 'object' || depth > 64) return 0;
    let n = 0;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        if (isAdItem(node[i])) {
          try { node.splice(i, 1); n++; } catch (_) { /* frozen */ }
        } else {
          n += walk(node[i], depth + 1);
        }
      }
      return n;
    }
    for (const k of AD_KEYS) if (k in node && del(node, k)) n++;
    for (const k of ENFORCEMENT_KEYS) if (k in node && del(node, k)) n++;
    for (const k of Object.keys(node)) n += walk(node[k], depth + 1);
    return n;
  }

  let total = 0;
  function clean(obj, where) {
    if (obj === null || typeof obj !== 'object') return obj;
    let n = 0;
    try { n = walk(obj, 0); } catch (e) { log('prune error', e); }
    if (n) { total += n; log(`pruned ${n} ad node(s) via ${where} (total ${total})`); }
    return obj;
  }

  // ------------------------------------------------------------------- hooks
  wrap(JSON, 'parse', (target, thisArg, args) => {
    const result = Reflect.apply(target, thisArg, args);
    const text = args[0];
    if (typeof text === 'string' && text.length > 32 && MARKER.test(text)) clean(result, 'JSON.parse');
    return result;
  });

  if (typeof Response !== 'undefined') {
    wrap(Response.prototype, 'json', (target, thisArg, args) =>
      Reflect.apply(target, thisArg, args).then((r) => clean(r, 'Response.json')));
  }

  // Inline `var ytInitialPlayerResponse = {...}` assigns through an existing
  // accessor on window, so a setter here sees the object before the player.
  function trapGlobal(name) {
    let value = window[name];
    if (value !== undefined) clean(value, name);
    const desc = Object.getOwnPropertyDescriptor(window, name);
    if (desc && !desc.configurable) return;
    const accessors = {
      get() { return value; },
      set(v) { value = clean(v, name); },
    };
    disguised.set(accessors.get, Function.prototype);
    disguised.set(accessors.set, Function.prototype);
    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get: accessors.get,
        set: accessors.set,
      });
    } catch (e) { log('trap failed', name, e); }
  }
  trapGlobal('ytInitialPlayerResponse');
  trapGlobal('ytInitialData');

  log('installed in', location.href);
})();
