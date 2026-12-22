import { Excalidraw, convertToExcalidrawElements } from "./excalidraw-percentages-BXMCSKIN.js";
import { R as React, e as ReactDOM } from "./excalidraw-react.js";

// BookStark lifecycle, upload and scene integration for the local Excalidraw build.
let editorAPI = null, reactRoot = null, editorTheme = "light", updateTheme = null, uploadedURLs = {}, pendingImages = {}, imageHashURLs = {};
var bsOnChange = null;
function isStoredURL(e) {
  return e && typeof e == "string" && !e.startsWith("data:") && !e.startsWith("blob:");
}
function csrfToken() {
  var e = document.querySelector('meta[name="csrf-token"]');
  return e ? e.getAttribute("content") : "";
}
function dataURLToBlob(e) {
  for (var t = e.split(","), n = t[0].match(/:(.*?);/)[1], a = atob(t[1]), i = new ArrayBuffer(a.length), r = new Uint8Array(i), l = 0; l < a.length; l++)
    r[l] = a.charCodeAt(l);
  return new Blob([i], { type: n });
}
function uploadDrawingImage(e, t) {
  var n = dataURLToBlob(e), a = (t || "image/png").split("/")[1] || "png";
  a === "svg+xml" && (a = "svg");
  var i = "drawing-" + Date.now() + "." + a, r = new FormData();
  return r.append("file", n, i), r.append("category", "drawing"), window.fetchWithCurrentCSRF("/api/uploads", {
    method: "POST",
    headers: { "X-CSRF-Token": csrfToken() },
    body: r
  }).then(function(l) {
    return l.json();
  }).then(function(l) {
    if (l.code === 0 && l.data && l.data.url)
      return l.data.url;
    throw new Error(l.message || "Upload failed");
  });
}
function fetchImageDataURL(e) {
  return fetch(e).then(function(t) {
    return t.blob();
  }).then(function(t) {
    return new Promise(function(n, a) {
      var i = new FileReader();
      i.onload = function() {
        n(i.result);
      }, i.onerror = a, i.readAsDataURL(t);
    });
  });
}
function uploadSceneImages(e) {
  // Standalone tools retain embedded image data in IndexedDB, never upload.
  if (window.BookStarkLocalFile) return;
  e && Object.keys(e).forEach(function(t) {
    var n = e[t];
    n.dataURL && !isStoredURL(n.dataURL) && !uploadedURLs[t] && !pendingImages[t] && (function(a, i) {
      computeDataURLHash(i.dataURL).then(function(r) {
        if (imageHashURLs[r]) {
          uploadedURLs[a] = imageHashURLs[r];
          return;
        }
        return checkUploadByHash(r).then(function(l) {
          if (l && l.url) {
            uploadedURLs[a] = l.url, imageHashURLs[r] = l.url;
            return;
          }
          return pendingImages[a] = !0, uploadDrawingImage(i.dataURL, i.mimeType).then(function(o) {
            uploadedURLs[a] = o, imageHashURLs[r] = o;
          }).catch(function(o) {
            console.warn("Failed to upload drawing image:", o);
          }).finally(function() {
            delete pendingImages[a];
          });
        });
      }).catch(function(r) {
        pendingImages[a] = !0, uploadDrawingImage(i.dataURL, i.mimeType).then(function(l) {
          uploadedURLs[a] = l;
        }).catch(function(l) {
          console.warn("Failed to upload drawing image:", l);
        }).finally(function() {
          delete pendingImages[a];
        });
      });
    })(t, n);
  });
}
function hydrateSceneImages(e) {
  if (!e.files) return Promise.resolve(e);
  var t = [];
  return Object.keys(e.files).forEach(function(n) {
    var a = e.files[n];
    a.dataURL && isStoredURL(a.dataURL) && (uploadedURLs[n] = a.dataURL, t.push(
      fetchImageDataURL(a.dataURL).then(function(i) {
        return a.dataURL = i, computeDataURLHash(i).then(function(r) {
          var l = e.files[n] && e.files[n].dataURL;
          imageHashURLs[r] = l && isStoredURL(l) ? l : a.dataURL;
        }).catch(function() {
        });
      }).catch(function(i) {
        console.warn("Failed to load drawing image:", a.dataURL, i), delete e.files[n];
      })
    ));
  }), t.length === 0 ? Promise.resolve(e) : Promise.all(t).then(function() {
    return e;
  });
}
function getAppTheme() {
  var e = document.documentElement.getAttribute("data-theme");
  return e === "dark" ? "dark" : "light";
}
function drawingGridSettings(appState) {
  const grid = {};
  const enabled = typeof appState.gridModeEnabled === "boolean"
    ? appState.gridModeEnabled : appState.gridMode;
  if (typeof enabled === "boolean") grid.gridModeEnabled = enabled;
  // Match Excalidraw's restore rules: finite numbers, rounded and clamped to 1–100.
  for (const key of ["gridSize", "gridStep"]) {
    const value = appState[key];
    if (Number.isFinite(value)) grid[key] = Math.min(100, Math.max(1, Math.round(value)));
  }
  return grid;
}
function restoreDrawingAppState(appState) {
  appState = appState || {};
  // Do not pass obsolete or invalid grid fields to Excalidraw's restore.
  const { gridMode, gridModeEnabled, gridSize, gridStep, ...rest } = appState;
  return { ...rest, ...drawingGridSettings(appState) };
}
function mountEditor(e, t, n) {
  var a = document.getElementById(e);
  if (!a) return;
  destroyEditor();
  bsOnChange = n;
  var i = null;
  try {
    i = typeof t == "string" ? JSON.parse(t) : t;
  } catch {
    i = { elements: [], appState: {} };
  }
  i.elements || (i.elements = []), i.appState = restoreDrawingAppState(i.appState), editorTheme = getAppTheme();
  var r = debounce(function() {
    n && n();
  }, 500);
  function l(h, s, d) {
    uploadSceneImages(d), r();
  }
  var o = hydrateSceneImages(i);
  function c() {
    var h = React.useState(editorTheme), s = h[0], d = h[1];
    return updateTheme = d, React.createElement(Excalidraw, {
      initialData: o,
      onChange: l,
      langCode: window.__currentLang === "en" ? "en" : "zh-CN",
      theme: s,
      excalidrawAPI: function(f) {
        editorAPI = f;
      },
      UIOptions: {
        canvasActions: {
          loadScene: !0,
          export: { saveFileToDisk: !0 }
        }
      }
    });
  }
  reactRoot = ReactDOM.createRoot(a), reactRoot.render(React.createElement(c));
}
function mountPreview(e, t) {
  var n = document.getElementById(e);
  if (!n) return;
  destroyEditor();
  bsOnChange = null;
  var a = null;
  try {
    a = typeof t == "string" ? JSON.parse(t) : t;
  } catch {
    a = { elements: [], appState: {} };
  }
  a.elements || (a.elements = []), a.appState = restoreDrawingAppState(a.appState), editorTheme = getAppTheme();
  var i = hydrateSceneImages(a);
  function r() {
    var h = React.useState(editorTheme), s = h[0], d = h[1];
    updateTheme = d;
    return React.createElement(Excalidraw, {
      initialData: i,
      langCode: window.__currentLang === "en" ? "en" : "zh-CN",
      theme: s,
      viewModeEnabled: !0,
      excalidrawAPI: function(l) {
        editorAPI = l;
      }
    });
  }
  reactRoot = ReactDOM.createRoot(n), reactRoot.render(React.createElement(r));
}
function serializeScene() {
  if (!editorAPI) return JSON.stringify({ elements: [], appState: {} });
  var e = editorAPI.getSceneElements(), t = editorAPI.getAppState(), n = {
    viewBackgroundColor: t.viewBackgroundColor,
    ...drawingGridSettings(t),
    theme: t.theme,
    exportBackground: t.exportBackground
  }, a = editorAPI.getFiles(), i = {};
  return a && Object.keys(a).forEach(function(r) {
    var l = a[r], o = {
      id: l.id,
      mimeType: l.mimeType,
      dataURL: uploadedURLs[r] || l.dataURL
    };
    l.created && (o.created = l.created), l.lastRetrieved && (o.lastRetrieved = l.lastRetrieved), i[r] = o;
  }), JSON.stringify({ elements: e, appState: n, files: i });
}
function destroyEditor() {
  if (reactRoot) {
    try {
      reactRoot.unmount();
    } catch {
    }
    reactRoot = null;
  }
  editorAPI = null, updateTheme = null, bsOnChange = null, uploadedURLs = {}, pendingImages = {}, imageHashURLs = {};
}
function setEditorTheme(e) {
  editorTheme = e, updateTheme && updateTheme(e);
}
function debounce(e, t) {
  var n = null;
  return function() {
    var a = arguments, i = this;
    clearTimeout(n), n = setTimeout(function() {
      e.apply(i, a);
    }, t);
  };
}
function _bookstarkAdjustZoom(factor) {
  if (!editorAPI) return;
  var s = editorAPI.getAppState();
  if (!s || !s.zoom) return;
  var current = s.zoom.value || 1;
  var next = factor === 0 ? 1 : current * factor;
  next = Math.max(0.1, Math.min(30, next));
  editorAPI.updateScene({ appState: { zoom: { value: next } } });
}
function _bookstarkConvertSkeleton(elements) {
  if (!Array.isArray(elements)) throw new Error("Excalidraw skeleton must be an array");
  return convertToExcalidrawElements(elements);
}
function _bookstarkApplyElements(elements, opts) {
  if (!editorAPI) throw new Error("Excalidraw is not ready");
  if (!Array.isArray(elements)) throw new Error("Excalidraw elements must be an array");
  opts = opts || {};
  var current = opts.append ? editorAPI.getSceneElements() : [];
  var next = current.concat(elements);
  var selectedElementIds = {};
  elements.forEach(function(el) {
    if (el && el.id) selectedElementIds[el.id] = true;
  });
  editorAPI.updateScene({
    elements: next,
    appState: { selectedElementIds: selectedElementIds }
  });
  if (editorAPI.scrollToContent) {
    setTimeout(function() {
      try { editorAPI.scrollToContent(elements, { fitToContent: true, animate: true, duration: 300 }); } catch (e) {}
    }, 80);
  }
  if (typeof bsOnChange === "function") bsOnChange();
  return next;
}
function _bookstarkApplySkeleton(skeleton, opts) {
  return _bookstarkApplyElements(_bookstarkConvertSkeleton(skeleton), opts);
}
window.BookStarkExcalidraw = {
  initExcalidraw: mountEditor,
  initExcalidrawPreview: mountPreview,
  getExcalidrawData: serializeScene,
  destroyExcalidraw: destroyEditor,
  convertSkeleton: _bookstarkConvertSkeleton,
  applyElements: _bookstarkApplyElements,
  applySkeleton: _bookstarkApplySkeleton,
  setTheme: setEditorTheme,
  zoomIn: function () { _bookstarkAdjustZoom(1.1); },
  zoomOut: function () { _bookstarkAdjustZoom(1 / 1.1); },
  resetZoom: function () { _bookstarkAdjustZoom(0); },
  scrollToContent: function () { if (editorAPI && editorAPI.scrollToContent) { try { editorAPI.scrollToContent(); } catch (e) {} } }
};
