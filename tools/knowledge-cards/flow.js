(() => {
  const root = $("card-flow");
  const stepButtons = [...root.querySelectorAll("[data-flow-step]")];
  const fields = [...$("flowForm").querySelectorAll("[data-flow-field]")];
  const pages = [...root.querySelectorAll(".flow-page")];
  const mobile = matchMedia("(max-width: 760px)");
  const featured = [
    "quote-epigraph", "quote-fresh-note", "quote-chalkboard",
    "method-checklist", "concept-index", "quote-apple-note"
  ];
  const catalog = Object.keys(CARD_TYPES).flatMap(type =>
    templatesForType(type).map(template => ({ type, template }))
  );
  const catalogById = new Map(catalog.map(entry => [entry.template.id, entry]));
  const orderedCatalog = [
    ...featured.map(id => catalogById.get(id)).filter(Boolean),
    ...catalog.filter(entry => !featured.includes(entry.template.id))
  ];
  const renderBuffer = document.createElement("canvas");
  const filterButtons = new Map();
  const ratioButtons = new Map();

  let page = "gallery";
  let ready = false;
  let working = false;
  let applyingToCard = false;
  let activeType = "all";
  let selected = orderedCatalog[0];
  let preferredRatio = null;
  let thumbnailObserver;
  let frame = 0;
  let previewScroll = 0;

  function button(label, className) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    if (className) element.className = className;
    return element;
  }

  function renderScaled(canvas, card, ratio, maxSide) {
    const size = RATIOS[ratio] || RATIOS.square;
    paintCardCanvas(renderBuffer, size, card);
    const scale = maxSide / Math.max(size.w, size.h);
    canvas.width = Math.round(size.w * scale);
    canvas.height = Math.round(size.h * scale);
    canvas.getContext("2d").drawImage(renderBuffer, 0, 0, canvas.width, canvas.height);
  }

  function renderTemplate(canvas, {type, template}, ratio, maxSide) {
    const initialState = state;
    const presentation = presentationForTemplate(type, template.id);
    const sample = {...TYPE_CARD_TEMPLATES[type], id: "template-preview"};
    try {
      // The renderer reads the current workbench state. Use an isolated sample
      // so previewing a template cannot change the active draft or its assets.
      state = {
        ...state,
        ...presentation,
        ratio,
        appearance: mergeAppearance(presentation.appearance),
        cards: [sample],
        selectedId: sample.id,
        bgImageElement: null,
        webFontLoaded: false
      };
      renderScaled(canvas, sample, ratio, maxSide);
    } finally {
      state = initialState;
    }
  }

  function selectedRatio() {
    return preferredRatio || selected?.template.ratio || "square";
  }

  function updateRatios(group, current) {
    for (const element of ratioButtons.get(group)) {
      element.setAttribute("aria-pressed", String(element.dataset.ratio === current));
    }
  }

  function refreshTemplatePreview() {
    $("flowUseTemplate").disabled = !ready || !selected;
    $("flowGallerySettings").hidden = !selected;
    $("flowTemplateCanvas").hidden = !selected;
    $("flowTemplateName").textContent = selected?.template.label || "";
    for (const tile of $("flowTemplates").children) {
      tile.setAttribute("aria-pressed", String(tile.dataset.template === selected?.template.id));
    }
    if (!selected) return;
    const ratio = selectedRatio();
    updateRatios("flowTemplateRatios", ratio);
    renderTemplate($("flowTemplateCanvas"), selected, ratio, 900);
  }

  function closeMobilePreview(restoreFocus = false) {
    const gallery = $("flow-gallery");
    if (!gallery.classList.contains("flow-show-preview")) return;
    gallery.classList.remove("flow-show-preview");
    if (restoreFocus) {
      gallery.scrollTop = previewScroll;
      const active = [...$("flowTemplates").children].find(tile => tile.getAttribute("aria-pressed") === "true");
      (active || $("flowSearch")).focus({preventScroll: true});
    }
  }

  function openMobilePreview() {
    if (!mobile.matches) return;
    const gallery = $("flow-gallery");
    previewScroll = gallery.scrollTop;
    gallery.classList.add("flow-show-preview");
    gallery.scrollTop = 0;
    $("flowPreviewTitle").focus({preventScroll: true});
  }

  function renderTemplates() {
    const query = $("flowSearch").value.trim().toLocaleLowerCase();
    const type = applyingToCard ? currentCard()?.type : activeType;
    const templates = orderedCatalog.filter(entry =>
      (!type || type === "all" || entry.type === type)
      && (!query || [
        entry.template.label, entry.template.tag, CONTENT_LAYOUTS.find(layout => layout.id === entry.template.layout)?.label,
        CARD_TYPES[entry.type].cn, CARD_TYPES[entry.type].label
      ].some(value => value?.toLocaleLowerCase().includes(query)))
    );
    if (!templates.includes(selected)) selected = templates[0];
    for (const [key, control] of filterButtons) {
      control.hidden = Boolean(applyingToCard && key !== type);
      control.setAttribute("aria-pressed", String(key === type));
    }
    $("flowSearchEmpty").hidden = templates.length > 0;
    thumbnailObserver?.disconnect();
    thumbnailObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !entry.target.isConnected) continue;
        const canvas = entry.target;
        renderTemplate(canvas, catalogById.get(canvas.dataset.template), "square", 400);
        thumbnailObserver.unobserve(canvas);
      }
    }, {root: $("flow-gallery"), rootMargin: "80px"});
    const nodes = templates.map(entry => {
      const tile = button("", "flow-template");
      tile.dataset.template = entry.template.id;
      const thumbnail = document.createElement("span");
      thumbnail.className = "flow-thumb";
      thumbnail.setAttribute("aria-hidden", "true");
      const canvas = document.createElement("canvas");
      canvas.dataset.template = entry.template.id;
      thumbnail.append(canvas);
      const label = document.createElement("span");
      label.className = "flow-template-name";
      label.textContent = entry.template.label;
      tile.append(thumbnail, label);
      thumbnailObserver.observe(canvas);
      tile.addEventListener("click", () => {
        selected = entry;
        refreshTemplatePreview();
        openMobilePreview();
      });
      return tile;
    });
    $("flowTemplates").replaceChildren(...nodes);
    $("flowUseTemplate").textContent = applyingToCard ? "应用到当前卡片" : "使用此模板";
    refreshTemplatePreview();
  }

  function pickTemplateForCard() {
    const card = currentCard();
    applyingToCard = Boolean(working && card);
    activeType = "all";
    $("flowSearch").value = "";
    selected = applyingToCard ? catalogById.get(state.templateId) : orderedCatalog[0];
    preferredRatio = applyingToCard ? state.ratio : null;
    show("gallery");
  }

  function startNew() {
    working = false;
    pickTemplateForCard();
  }

  function uniqueUntitled() {
    let name = "未命名卡片";
    for (let number = 2; libraryNameExists(name); number++) name = `未命名卡片 ${number}`;
    return name;
  }

  function useTemplate() {
    if (!ready || !selected) return;
    const {type, template} = selected;
    const ratio = selectedRatio();
    if (applyingToCard && currentCard()?.type === type) {
      state.templateId = template.id;
      state.templateByType[type] = template.id;
      state.ratio = ratio;
      applyPresentationTemplate(template);
      applyTemplateAppearance(template);
      scheduleSave();
    } else {
      createNewCard(uniqueUntitled(), type, {templateId: template.id, ratio, blank: true});
    }
    saveDraftNow();
    working = true;
    show("edit");
    $("flowTitle").focus({preventScroll: true});
  }

  function syncEditor() {
    const card = currentCard();
    const {cn, fields: schema} = cardTypeMeta(card.type);
    $("flowEditType").textContent = cn;
    $("flowBodyLabel").textContent = schema.body;
    for (const input of fields) {
      const field = input.dataset.flowField;
      input.value = card[field] || "";
      input.placeholder = schema[field + "Placeholder"] || "";
    }
    $("flowSaveStatus").textContent = $("draftText").textContent;
    updateRatios("flowEditRatios", state.ratio);
  }

  function renderWorkingPreview() {
    const canvasId = page === "edit" ? "flowEditCanvas" : "flowExportCanvas";
    renderScaled($(canvasId), currentCard(), state.ratio, 900);
  }

  function syncExport(typing = false) {
    $("flowExportScale").value = exportScaleMode();
    $("flowCustomScaleField").hidden = exportScaleMode() !== "custom";
    if (!typing) $("flowCustomScale").value = state.exportScale;
    $("flowExportStatus").textContent = "";
    const {w, h} = exportSize();
    $("flowOutputSize").textContent = `输出尺寸 ${w} × ${h} 像素`;
  }

  function renderLibrary() {
    const cards = state.cards.map(card => {
      const row = button("", "flow-card");
      const title = document.createElement("strong");
      title.textContent = libraryItemName(card);
      const subtitle = document.createElement("span");
      subtitle.textContent = `${cardTypeMeta(card.type).cn} · ${libraryTemplateName(card)}`;
      row.append(title, subtitle);
      row.addEventListener("click", () => {
        selectCardFromLibrary(card.id);
        working = true;
        show("edit");
      });
      return row;
    });
    $("flowCards").replaceChildren(...cards);
    $("flowLibraryEmpty").hidden = cards.length > 0;
  }

  function syncSteps() {
    const activeStep = page === "advanced" ? "edit" : page;
    for (const control of stepButtons) {
      if (control.dataset.flowStep === activeStep) control.setAttribute("aria-current", "step");
      else control.removeAttribute("aria-current");
      control.disabled = control.dataset.flowStep !== "gallery" && (!ready || !working || !currentCard());
    }
  }

  function show(next, focus = true) {
    if (next !== "gallery" && !ready) return;
    if (["edit", "export", "advanced"].includes(next) && !currentCard()) next = "library";
    if ((page === "library" || page === "advanced") && next !== page) {
      cancelLibraryImport();
      $("flowImportStatus").textContent = "";
    }
    if (page === "edit") saveDraftNow();
    closeMobilePreview();
    page = next;
    for (const panel of pages) panel.hidden = panel.id !== "flow-" + next;
    syncSteps();
    $("flowLibrary").setAttribute("aria-pressed", String(next === "library"));
    const surface = $("flow-" + next);
    surface.scrollTop = 0;
    if (next === "gallery") renderTemplates();
    if (next === "library") renderLibrary();
    if (next === "edit") syncEditor();
    if (next === "export") syncExport();
    if (next === "edit" || next === "export") renderWorkingPreview();
    if (next === "advanced") {
      applyPanel("library");
      renderCardList();
      syncForm();
      renderAll();
    }
    if (focus) surface.querySelector("h1")?.focus({preventScroll: true});
  }

  for (const [type, label] of [
    ["all", "全部"], ...Object.entries(CARD_TYPES).map(([id, info]) => [id, id === "method" ? "方法论" : info.cn])
  ]) {
    const control = button(label);
    $("flowFilters").append(control);
    filterButtons.set(type, control);
    control.addEventListener("click", () => {
      activeType = type;
      renderTemplates();
    });
  }

  for (const group of ["flowTemplateRatios", "flowEditRatios"]) {
    const controls = Object.entries(RATIOS).map(([ratio, {label}]) => {
      const control = button(label);
      control.dataset.ratio = ratio;
      $(group).append(control);
      control.addEventListener("click", () => {
        if (group === "flowTemplateRatios") {
          preferredRatio = ratio;
          refreshTemplatePreview();
        } else {
          setRatio(ratio);
          updateRatios(group, ratio);
          renderWorkingPreview();
        }
      });
      return control;
    });
    ratioButtons.set(group, controls);
  }

  $("flowSearch").addEventListener("input", renderTemplates);
  $("flowUseTemplate").addEventListener("click", useTemplate);
  $("flowHome").addEventListener("click", startNew);
  $("flowLibrary").addEventListener("click", () => show("library"));
  $("flowNewCard").addEventListener("click", startNew);
  $("flowPreviewBack").addEventListener("click", () => closeMobilePreview(true));
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing || event.keyCode === 229) return;
    if (page === "gallery" && $("flow-gallery").classList.contains("flow-show-preview")) {
      event.preventDefault();
      closeMobilePreview(true);
    }
  });
  mobile.addEventListener("change", () => closeMobilePreview());
  $("flowOpenAdvanced").addEventListener("click", () => show("advanced"));
  $("flowContinue").addEventListener("click", () => show("export"));
  $("flowBackToEdit").addEventListener("click", () => show("edit"));
  for (const control of stepButtons) {
    control.addEventListener("click", () => {
      if (control.dataset.flowStep === "gallery") pickTemplateForCard();
      else show(control.dataset.flowStep);
    });
  }

  $("flowForm").addEventListener("submit", event => event.preventDefault());
  $("flowForm").addEventListener("input", event => {
    const field = event.target.dataset.flowField;
    const card = currentCard();
    if (!field || !card) return;
    card[field] = event.target.value;
    scheduleSave();
    $("flowSaveStatus").textContent = "正在保存草稿";
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (page === "edit") renderWorkingPreview();
    });
  });
  $("flowTitle").addEventListener("change", () => {
    const card = currentCard();
    const title = String(card?.title || "").trim();
    if (!title || !/^未命名卡片(?: \d+)?$/.test(card.name) || libraryNameExists(title, card.id)) return;
    card.name = title;
    scheduleSave();
  });
  new MutationObserver(() => {
    $("flowSaveStatus").textContent = $("draftText").textContent;
  }).observe($("draftText"), {childList: true});

  $("flowExportScale").addEventListener("change", event => {
    setExportScale(event.target.value);
    syncExport();
  });
  function applyCustomScale(typing = false) {
    setExportScale($("flowCustomScale").value, true);
    syncExport(typing);
  }
  $("flowCustomScale").addEventListener("input", () => applyCustomScale(true));
  $("flowCustomScale").addEventListener("change", () => applyCustomScale());
  $("flowCustomScale").addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    applyCustomScale();
  });
  $("flowExportPng").addEventListener("click", () => {
    if (!exportPng()) {
      $("flowExportStatus").textContent = "PNG 导出失败，请降低倍率后重试";
      return;
    }
    const size = exportSize();
    $("flowExportStatus").textContent = `PNG 已导出，${size.w} × ${size.h} 像素`;
  });
  $("flowExportJson").addEventListener("click", () => {
    exportJson();
    $("flowExportStatus").textContent = "JSON 已导出";
  });
  $("flowExportMarkdown").addEventListener("click", () => {
    exportMarkdown();
    $("flowExportStatus").textContent = "Markdown 已导出";
  });
  $("flowImportJson").addEventListener("click", () => $("importJsonBtn").click());
  // The advanced editor can create, remove or restore the current card in place.
  new MutationObserver(() => {
    if (page !== "advanced") return;
    const hasCard = Boolean(currentCard());
    if (working === hasCard) return;
    working = hasCard;
    syncSteps();
  }).observe($("cardList"), {childList: true});
  document.addEventListener("card-library-import", event => {
    if (page !== "library") return;
    if (!currentCard()) working = false;
    syncSteps();
    renderLibrary();
    $("flowImportStatus").textContent = event.detail;
  });

  $("flow-advanced").append($("app"));
  $("app").hidden = false;
  document.addEventListener("card-workbench-ready", () => {
    ready = true;
    $("flowLibrary").disabled = false;
    show("gallery", false);
  }, {once: true});
  $("flowLibrary").disabled = true;
  show("gallery", false);
})();
