export const linkForm = `
<dialog class="modal" id="linkDialog" aria-labelledby="linkDialogTitle">
  <form class="modal-box" id="linkForm">
    <div class="modal-head">
      <h2 id="linkDialogTitle">添加网址</h2>
      <button type="button" class="icon-close" data-close-dialog aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">
      <input type="hidden" id="linkIdInput">
      <div class="form-row">
        <label class="field">
          <span>名称 *</span>
          <input type="text" id="linkTitleInput" required maxlength="60" placeholder="例如：ComfyUI 出图台">
        </label>
        <label class="field">
          <span>分组</span>
          <input type="text" id="linkGroupInput" list="groupSuggestions" maxlength="24" placeholder="例如：常用 / 自托管 / AI">
          <datalist id="groupSuggestions"></datalist>
        </label>
      </div>
      <div class="address-fields">
        <label class="field">
          <span>公网网址</span>
          <input type="url" autocomplete="url" id="linkDefaultUrlInput" placeholder="https://example.com">
        </label>
        <label class="field">
          <span>内网网址</span>
          <input type="url" autocomplete="off" id="linkLanUrlInput" placeholder="http://192.168.1.10">
        </label>
        <small>只填一个网址时，所有环境共用。</small>
      </div>

      <label class="field link-description">
        <span>简介（选填）<small id="introCount"></small></span>
        <textarea id="linkDescriptionInput" rows="3" maxlength="240" placeholder="选填，记下这个网站的用途"></textarea>
      </label>

      <details class="link-advanced" id="iconOptions"><summary>图标与颜色</summary>
      <div class="icon-config-box">
        <div class="icon-config-head">
          <div class="icon-preview-wrap">
            <span class="u-ico tone-blue" id="linkIconPreview"><i class="fa-solid fa-globe"></i></span>
            <div>
              <div class="icon-config-title">图标设置</div>
              <div class="icon-config-sub" id="linkIconHint">优先加载网站 Favicon，失败时回退为下方图标</div>
            </div>
          </div>
          <div class="icon-mode-tabs" id="iconModeTabs" role="tablist">
            <button type="button" class="icon-mode-btn active" data-icon-mode="auto">自动 Favicon</button>
            <button type="button" class="icon-mode-btn" data-icon-mode="icon">自选图标</button>
          </div>
        </div>

        <div class="icon-toolbar">
          <div class="color-swatches" id="linkColorSwatches"></div>
          <div class="icon-toolbar-right">
            <input type="search" id="iconSearchInput" class="icon-search" aria-label="搜索图标" placeholder="搜索名称或别名">
            <button type="button" class="btn btn-soft btn-xs" id="randomIconBtn" title="从当前结果随机选择图标"><i class="fa-solid fa-shuffle"></i> 换一个</button>
          </div>
        </div>

        <div class="icon-filters" id="iconFilters" role="group" aria-label="图标分类">
          <button type="button" data-family="all">全部</button>
          <button type="button" data-family="solid">实心</button>
          <button type="button" data-family="regular">常规</button>
          <button type="button" data-family="brands">品牌</button>
          <button type="button" data-family="color">彩色</button>
        </div>
        <div class="icon-grid" id="linkIconGrid" role="group" aria-label="图标选择"></div>
        <div class="icon-pages">
          <span id="iconCount" aria-live="polite"></span>
          <button type="button" id="prevIcons">上一页</button>
          <button type="button" id="nextIcons">下一页</button>
        </div>

        <label class="field" id="customFaviconField">
          <span>自定义 Favicon 地址（选填）</span>
          <input type="url" id="linkFaviconUrlInput" placeholder="https://example.com/favicon.svg">
        </label>
      </div>

      </details>
      <div id="padPreview" aria-hidden="true">
        <div class="url-tile-link">
          <span class="u-ico" id="padIcon"></span>
          <span class="u-txt"><strong id="padTitle"></strong><span class="intro" id="padIntro"></span></span>
        </div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-danger-ghost" id="deleteLinkBtn" hidden><i class="fa-solid fa-trash"></i> 删除</button>
      <div class="modal-foot-right">
        <button type="button" class="btn btn-ghost" data-close-dialog>取消</button>
        <button type="submit" class="btn btn-dark">保存网址</button>
      </div>
    </div>
  </form>
</dialog>
`;
