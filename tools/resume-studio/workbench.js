"use strict";

const RESUME_SECTION_ICONS = {
  profile:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/>',
  summary:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6m-6 4h6"/>',
  work:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18m-10 0v2h2v-2"/>',
  project:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  education:'<path d="m2 8 10-5 10 5-10 5L2 8Zm4 2v6c3 2 9 2 12 0v-6m4-2v7"/>',
  skills:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-2-14-4 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  import:'<path d="M12 4v11m-4-4 4 4 4-4M5 16v4h14v-4"/>'
};
let currentWorkspaceSection = "contentExperienceSection";

function normalizeResumeHighlights(highlights) {
  return [0,1].map(index => ({
    value:String(highlights?.[index]?.value ?? "").slice(0,18),
    label:String(highlights?.[index]?.label ?? "").slice(0,28)
  }));
}

function syncResumeWorkspace() {
  for (const button of document.querySelectorAll("[data-resume-section]")) {
    const selected = state.panel === "content" && button.dataset.resumeSection === currentWorkspaceSection;
    if (selected) button.setAttribute("aria-current","page");
    else button.removeAttribute("aria-current");
    const section = $(button.dataset.resumeSection);
    if (section) section.hidden = section.id !== currentWorkspaceSection;
  }
}

function selectWorkspaceTemplate(template) {
  state.template = normalizeTemplateId(template);
  fillTemplates();
  renderAll();
  scheduleDraftSave(true);
  toast(`已切换到 ${currentTemplate().name}`);
}

function updateWorkspaceTemplateControls() {
  const selector = $("workspaceTemplate");
  if (!selector.options.length) {
    for (const group of new Set(TEMPLATES.map(template => template.group))) {
      const options = document.createElement("optgroup");
      options.label = group;
      for (const template of TEMPLATES.filter(item => item.group === group)) {
        options.append(new Option(template.name,template.id));
      }
      selector.append(options);
    }
  }
  selector.value = state.template;
  $("resumeHighlightsPanel").hidden = !templateDefinition().layout.highlights;
  for (const input of $("resumeHighlightsFields").querySelectorAll("input")) {
    input.value = state.highlights[Number(input.dataset.highlightId)][input.dataset.highlightField];
  }
}

function syncPreviewButton() {
  const showing = $("app").classList.contains("drawer-collapsed");
  $("workspacePreview").setAttribute("aria-pressed",String(showing));
  $("workspacePreview").textContent = showing ? "编辑" : "预览";
}

function wireResumeWorkspace() {
  const sections = [...document.querySelectorAll("[data-resume-section]")];
  for (const button of sections) {
    const paths = RESUME_SECTION_ICONS[button.dataset.sectionIcon];
    button.insertAdjacentHTML("afterbegin",`<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`);
    button.addEventListener("click",() => {
      currentWorkspaceSection = button.dataset.resumeSection;
      applyPanel("content");
      $("drawer").querySelector(".drawer-body").scrollTop = 0;
    });
  }
  document.querySelectorAll(".workspace-more [data-panel]").forEach(button =>
    button.addEventListener("click",() => {button.closest("details").open = false;})
  );
  document.querySelector(".workspace-more").addEventListener("keydown",event => {
    if(event.key === "Escape") event.currentTarget.open = false;
  });
  $("workspacePreview").addEventListener("click",() => {
    if($("app").classList.contains("drawer-collapsed")) expandLeftDrawer();
    else collapseDrawerForStage();
  });
  new MutationObserver(syncPreviewButton).observe($("app"),{attributes:true,attributeFilter:["class"]});
  $("workspaceTemplate").addEventListener("change",event => selectWorkspaceTemplate(event.target.value));
  $("workspaceImportJson").addEventListener("click",() => $("jsonFileInput").click());
  $("workspaceCloseExport").addEventListener("click",() => $("workspaceExport").close());
  $("workspaceRunExport").addEventListener("click",() => {
    const type = $("workspaceExport").querySelector("input:checked").value;
    $("workspaceExport").close();
    if(type === "json") saveJson();
    else openExportPreflight(type);
  });
  $("resumeHighlightsFields").addEventListener("input",event => {
    const input = event.target;
    if(input.dataset.highlightId === undefined) return;
    state.highlights[Number(input.dataset.highlightId)][input.dataset.highlightField] = input.value;
    renderAll();
    scheduleDraftSave();
  });
  syncResumeWorkspace();
  syncPreviewButton();
}

function workspacePeriodFields(period,index) {
  const [start = "", ...end] = String(period || "").split(/\s+[–—-]\s+|\s*[–—]\s*/);
  return `<div class="grid2 workspace-period">
    <label class="field" for="experience-start-${index}">开始时间<input id="experience-start-${index}" data-list="experiences" data-index="${index}" data-period-edge="start" value="${escapeAttr(start)}" placeholder="2022.04"></label>
    <label class="field" for="experience-end-${index}">结束时间<input id="experience-end-${index}" data-list="experiences" data-index="${index}" data-period-edge="end" value="${escapeAttr(end.join(" – "))}" placeholder="至今"></label>
  </div>`;
}
