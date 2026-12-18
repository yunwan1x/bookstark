export const environmentForm = `
<dialog class="modal" id="envDialog" aria-labelledby="envDialogTitle">
  <div class="modal-box">
    <div class="modal-head">
      <h2 id="envDialogTitle">管理环境</h2>
      <button type="button" class="icon-close" data-close-dialog aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">
      <div class="env-manage-list" id="envManageList"></div>
      <form class="env-add-row" id="addEnvForm">
        <input type="text" id="newEnvNameInput" maxlength="16" required placeholder="如 Tailscale">
        <select id="newEnvColorInput" aria-label="环境颜色">
          <option value="cyan">青色</option>
          <option value="blue" selected>蓝色</option>
          <option value="green">绿色</option>
          <option value="amber">橙色</option>
          <option value="purple">紫色</option>
          <option value="pink">粉色</option>
        </select>
        <button type="submit" class="btn btn-dark btn-sm">添加</button>
        <div id="envColors"></div>
      </form>
    </div>
    <div class="modal-foot">
      <svg class="foot-groove" viewBox="0 0 660 32" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1 32 Q5 19 26 19 H438 C468 19 462 1 494 1 H634 Q657 1 659 27"/>
      </svg>
      <div class="modal-foot-right">
        <button type="button" class="btn" data-close-dialog>完成</button>
      </div>
    </div>
  </div>
</dialog>
`;
