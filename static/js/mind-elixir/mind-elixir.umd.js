var MindElixir = (function(exports) {
  "use strict";
  const LEFT = 0;
  const RIGHT = 1;
  const SIDE = 2;
  const DOWN = 3;
  const THEME = {
    name: "Latte",
    type: "light",
    palette: ["#dd7878", "#ea76cb", "#8839ef", "#e64553", "#fe640b", "#df8e1d", "#40a02b", "#209fb5", "#1e66f5", "#7287fd"],
    cssVar: {
      "--node-gap-x": "30px",
      "--node-gap-y": "10px",
      "--main-gap-x": "65px",
      "--main-gap-y": "45px",
      "--root-radius": "30px",
      "--main-radius": "20px",
      "--root-color": "#ffffff",
      "--root-bgcolor": "#4c4f69",
      "--root-border-color": "rgba(0, 0, 0, 0)",
      "--main-border": "",
      // you can customize, it will fallback to 2px solid main-color
      "--main-color": "#444446",
      "--main-bgcolor": "#ffffff",
      "--main-bgcolor-transparent": "rgba(255, 255, 255, 0.8)",
      "--topic-padding": "3px",
      "--color": "#777777",
      "--bgcolor": "#f6f6f6",
      "--selected": "#4dc4ff",
      "--accent-color": "#e64553",
      "--panel-color": "#444446",
      "--panel-bgcolor": "#ffffff",
      "--panel-border-color": "#eaeaea",
      "--map-padding": "50px 80px"
    }
  };
  const DARK_THEME = {
    name: "Dark",
    type: "dark",
    palette: ["#848FA0", "#748BE9", "#D2F9FE", "#4145A5", "#789AFA", "#706CF4", "#EF987F", "#775DD5", "#FCEECF", "#DA7FBC"],
    cssVar: {
      "--node-gap-x": "30px",
      "--node-gap-y": "10px",
      "--main-gap-x": "65px",
      "--main-gap-y": "45px",
      "--root-radius": "30px",
      "--main-radius": "20px",
      "--root-color": "#ffffff",
      "--root-bgcolor": "#2d3748",
      "--root-border-color": "rgba(255, 255, 255, 0.1)",
      "--main-border": "",
      "--main-color": "#ffffff",
      "--main-bgcolor": "#4c4f69",
      "--main-bgcolor-transparent": "rgba(76, 79, 105, 0.8)",
      "--topic-padding": "3px",
      "--color": "#cccccc",
      "--bgcolor": "#252526",
      "--selected": "#4dc4ff",
      "--accent-color": "#789AFA",
      "--panel-color": "#ffffff",
      "--panel-bgcolor": "#2d3748",
      "--panel-border-color": "#696969",
      "--map-padding": "50px 80px"
    }
  };
  function encodeHTML(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }
  const getObjById = function(id, data) {
    if (data.id === id) {
      return data;
    } else if (data.children && data.children.length) {
      for (let i = 0; i < data.children.length; i++) {
        const res = getObjById(id, data.children[i]);
        if (res) return res;
      }
      return null;
    } else {
      return null;
    }
  };
  const fillParent = (data, parent) => {
    data.parent = parent;
    if (data.children) {
      for (let i = 0; i < data.children.length; i++) {
        fillParent(data.children[i], data);
      }
    }
  };
  const setExpand = (node, isExpand, level) => {
    node.expanded = isExpand;
    if (node.children) {
      if (level === void 0 || level > 0) {
        const nextLevel = level !== void 0 ? level - 1 : void 0;
        node.children.forEach((child) => {
          setExpand(child, isExpand, nextLevel);
        });
      } else {
        node.children.forEach((child) => {
          setExpand(child, false);
        });
      }
    }
  };
  function refreshIds(data) {
    data.id = generateUUID();
    if (data.children) {
      for (let i = 0; i < data.children.length; i++) {
        refreshIds(data.children[i]);
      }
    }
  }
  function getArrowPoints(p3x, p3y, p4x, p4y) {
    const deltax = p4x - p3x;
    const deltay = p4y - p3y;
    const angleRad = Math.atan2(deltay, deltax);
    const angleDeg = angleRad * 180 / Math.PI;
    const arrowLength = 12;
    const arrowAngle = 30;
    const a1Rad = (angleDeg + 180 - arrowAngle) * Math.PI / 180;
    const a2Rad = (angleDeg + 180 + arrowAngle) * Math.PI / 180;
    return {
      x1: p4x + Math.cos(a1Rad) * arrowLength,
      y1: p4y + Math.sin(a1Rad) * arrowLength,
      x2: p4x + Math.cos(a2Rad) * arrowLength,
      y2: p4y + Math.sin(a2Rad) * arrowLength
    };
  }
  function generateUUID() {
    return ((/* @__PURE__ */ new Date()).getTime().toString(16) + Math.random().toString(16).substring(2)).substring(2, 18);
  }
  const generateNewObj = function() {
    const id = generateUUID();
    return {
      topic: this.newTopicName,
      id
    };
  };
  function deepClone(obj) {
    const deepCloneObj = JSON.parse(
      JSON.stringify(obj, (k, v) => {
        if (k === "parent") return void 0;
        return v;
      })
    );
    return deepCloneObj;
  }
  const getOffsetLT = (parent, child) => {
    let offsetLeft = 0;
    let offsetTop = 0;
    while (child && child !== parent) {
      offsetLeft += child.offsetLeft;
      offsetTop += child.offsetTop;
      child = child.offsetParent;
    }
    return { offsetLeft, offsetTop };
  };
  const setAttributes = (el, attrs) => {
    for (const key in attrs) {
      el.setAttribute(key, attrs[key]);
    }
  };
  const isTopic = (target) => {
    return target ? target.tagName === "ME-TPC" : false;
  };
  const unionTopics = (nodes) => {
    const selected = new Set(nodes.map((node) => node.nodeObj));
    return nodes.filter((node) => node.nodeObj.parent).filter((node) => {
      let parent = node.nodeObj.parent;
      while (parent) {
        if (selected.has(parent)) return false;
        parent = parent.parent;
      }
      return true;
    });
  };
  const getTranslate = (styleText) => {
    const regex = /translate3d\(([^,]+),\s*([^,]+)/;
    const match = styleText.match(regex);
    return match ? { x: parseFloat(match[1]), y: parseFloat(match[2]) } : { x: 0, y: 0 };
  };
  const on$1 = function(list) {
    for (let i = 0; i < list.length; i++) {
      const { dom, evt, func } = list[i];
      dom.addEventListener(evt, func);
    }
    return function off2() {
      for (let i = 0; i < list.length; i++) {
        const { dom, evt, func } = list[i];
        dom.removeEventListener(evt, func);
      }
    };
  };
  const getDistance = (p1, p2) => {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  };
  const insertPreview = function(tpc, insertType) {
    if (!insertType) {
      clearPreview(tpc);
      return tpc;
    }
    let el = tpc.querySelector(".insert-preview");
    const className = `insert-preview ${insertType} show`;
    if (!el) {
      el = document.createElement("div");
      tpc.appendChild(el);
    }
    el.className = className;
    return tpc;
  };
  const clearPreview = function(el) {
    if (!el) return;
    const query = el.querySelectorAll(".insert-preview");
    for (const queryElement of query || []) {
      queryElement.remove();
    }
  };
  const canMove = function(el, dragged) {
    for (const node of dragged) {
      const isContain = node.parentElement.parentElement.contains(el);
      const ok = el && el.tagName === "ME-TPC" && el !== node && !isContain && el.nodeObj.parent;
      if (!ok) return false;
    }
    return true;
  };
  const createGhost = function(mei) {
    const ghost = document.createElement("div");
    ghost.className = "mind-elixir-ghost";
    mei.container.appendChild(ghost);
    return ghost;
  };
  class EdgeMoveController {
    mind;
    isMoving = false;
    interval = null;
    speed = 20;
    constructor(mind) {
      this.mind = mind;
    }
    move(dx, dy) {
      if (this.isMoving) return;
      this.isMoving = true;
      this.interval = setInterval(() => {
        this.mind.move(dx * this.speed * this.mind.scaleVal, dy * this.speed * this.mind.scaleVal);
      }, 100);
    }
    stop() {
      this.isMoving = false;
      if (this.interval) {
        clearInterval(this.interval);
        this.interval = null;
      }
    }
  }
  function createNodeDragState(mind) {
    return {
      isDragging: false,
      insertType: null,
      meet: null,
      ghost: createGhost(mind),
      edgeMoveController: new EdgeMoveController(mind),
      startX: 0,
      startY: 0,
      pointerId: null
    };
  }
  const DRAG_THRESHOLD = 5;
  function handleNodeDragStart(mind, state, e, immediate = false) {
    if (mind.spacePressed) return false;
    const target = e.target;
    if (target?.tagName !== "ME-TPC") return false;
    if (!target.nodeObj.parent) return false;
    state.startX = e.clientX;
    state.startY = e.clientY;
    state.pointerId = e.pointerId;
    mind.dragged = mind.currentNodes;
    if (immediate) {
      showDragGhost(mind, state);
      const rect = mind.container.getBoundingClientRect();
      updateGhostPosition(state.ghost, e.clientX - rect.x, e.clientY - rect.y);
    }
    return true;
  }
  function updateGhostPosition(ghost, x, y) {
    ghost.style.transform = `translate(${x - 10}px, ${y - 10}px)`;
    ghost.style.display = "block";
  }
  function showDragGhost(mind, state) {
    const { dragged } = mind;
    if (!dragged) return;
    const activeElement = document.activeElement;
    if (activeElement && activeElement.isContentEditable) {
      activeElement.blur();
    }
    state.isDragging = true;
    if (dragged.length > 1) {
      state.ghost.innerHTML = dragged.length + "";
    } else {
      state.ghost.innerHTML = dragged[0].innerHTML;
    }
    for (const node of dragged) {
      node.parentElement.parentElement.style.opacity = "0.5";
    }
    mind.panHelper.clear();
  }
  function handleNodeDragMove(mind, state, e) {
    const { dragged } = mind;
    if (!dragged || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (!state.isDragging && distance > DRAG_THRESHOLD) {
      showDragGhost(mind, state);
    }
    if (!state.isDragging) return;
    const rect = mind.container.getBoundingClientRect();
    updateGhostPosition(state.ghost, e.clientX - rect.x, e.clientY - rect.y);
    if (e.clientX < rect.x + 50) {
      state.edgeMoveController.move(1, 0);
    } else if (e.clientX > rect.x + rect.width - 50) {
      state.edgeMoveController.move(-1, 0);
    } else if (e.clientY < rect.y + 50) {
      state.edgeMoveController.move(0, 1);
    } else if (e.clientY > rect.y + rect.height - 50) {
      state.edgeMoveController.move(0, -1);
    } else {
      state.edgeMoveController.stop();
    }
    clearPreview(state.meet);
    const threshold = 12 * mind.scaleVal;
    if (mind.direction === 3) {
      const leftMeet = document.elementFromPoint(e.clientX - threshold, e.clientY);
      if (canMove(leftMeet, dragged)) {
        state.meet = leftMeet;
        const rect2 = leftMeet.getBoundingClientRect();
        if (e.clientX > rect2.x + rect2.width) {
          state.insertType = "after";
        } else {
          state.insertType = "in";
        }
      } else {
        const rightMeet = document.elementFromPoint(e.clientX + threshold, e.clientY);
        if (canMove(rightMeet, dragged)) {
          state.meet = rightMeet;
          const rect2 = rightMeet.getBoundingClientRect();
          if (e.clientX < rect2.x) {
            state.insertType = "before";
          } else {
            state.insertType = "in";
          }
        } else {
          state.insertType = null;
          state.meet = null;
        }
      }
      if (state.meet) {
        insertPreview(state.meet, state.insertType);
      }
      return;
    }
    const topMeet = document.elementFromPoint(e.clientX, e.clientY - threshold);
    if (canMove(topMeet, dragged)) {
      state.meet = topMeet;
      const rect2 = topMeet.getBoundingClientRect();
      const y = rect2.y;
      if (e.clientY > y + rect2.height) {
        state.insertType = "after";
      } else {
        state.insertType = "in";
      }
    } else {
      const bottomMeet = document.elementFromPoint(e.clientX, e.clientY + threshold);
      if (canMove(bottomMeet, dragged)) {
        state.meet = bottomMeet;
        const rect2 = bottomMeet.getBoundingClientRect();
        const y = rect2.y;
        if (e.clientY < y) {
          state.insertType = "before";
        } else {
          state.insertType = "in";
        }
      } else {
        state.insertType = null;
        state.meet = null;
      }
    }
    if (state.meet) {
      insertPreview(state.meet, state.insertType);
    }
  }
  function handleNodeDragEnd(mind, state, e) {
    const { dragged } = mind;
    if (!dragged || state.pointerId !== e.pointerId) return;
    state.edgeMoveController.stop();
    for (const node of dragged) {
      node.parentElement.parentElement.style.opacity = "1";
    }
    state.ghost.style.display = "none";
    state.ghost.innerHTML = "";
    if (state.isDragging && state.meet) {
      clearPreview(state.meet);
      if (state.insertType === "before") {
        mind.moveNodeBefore(dragged, state.meet);
      } else if (state.insertType === "after") {
        mind.moveNodeAfter(dragged, state.meet);
      } else if (state.insertType === "in") {
        mind.moveNodeIn(dragged, state.meet);
      }
    }
    mind.dragged = null;
    state.isDragging = false;
    state.insertType = null;
    state.meet = null;
    state.pointerId = null;
  }
  function handleNodeDragCancel(mind, state) {
    const { dragged } = mind;
    if (!dragged) return;
    state.edgeMoveController.stop();
    for (const node of dragged) {
      node.parentElement.parentElement.style.opacity = "1";
    }
    if (state.meet) {
      clearPreview(state.meet);
    }
    state.ghost.style.display = "none";
    state.ghost.innerHTML = "";
    mind.dragged = null;
    state.isDragging = false;
    state.insertType = null;
    state.meet = null;
    state.pointerId = null;
  }
  function nodeDraggable(_mind) {
    return () => {
    };
  }
  const DirectionClass = {
    LHS: "lhs",
    RHS: "rhs",
    DOWN: "down"
  };
  const layout = function() {
    this.nodes.innerHTML = "";
    this.nodes.className = this.direction === DOWN ? "down" : "";
    const tpc = this.createTopic(this.nodeData);
    shapeTpc.call(this, tpc, this.nodeData);
    tpc.draggable = false;
    const root = document.createElement("me-root");
    root.appendChild(tpc);
    const mainNodes = this.nodeData.children || [];
    if (this.direction === SIDE) {
      let lcount = 0;
      let rcount = 0;
      mainNodes.map((node) => {
        if (node.direction === LEFT) {
          lcount += 1;
        } else if (node.direction === RIGHT) {
          rcount += 1;
        } else {
          if (lcount <= rcount) {
            node.direction = LEFT;
            lcount += 1;
          } else {
            node.direction = RIGHT;
            rcount += 1;
          }
        }
      });
    }
    layoutMainNode(this, mainNodes, root);
  };
  const layoutMainNode = function(mei, data, root) {
    if (mei.direction === DOWN) {
      const downPart = document.createElement("me-main");
      downPart.className = DirectionClass.DOWN;
      for (let i = 0; i < data.length; i++) {
        const { grp: w } = mei.createWrapper(data[i]);
        downPart.appendChild(w);
      }
      mei.nodes.appendChild(root);
      mei.nodes.appendChild(downPart);
      mei.nodes.appendChild(mei.lines);
      mei.nodes.appendChild(mei.labelContainer);
      return;
    }
    const leftPart = document.createElement("me-main");
    leftPart.className = DirectionClass.LHS;
    const rightPart = document.createElement("me-main");
    rightPart.className = DirectionClass.RHS;
    for (let i = 0; i < data.length; i++) {
      const nodeObj = data[i];
      const { grp: w } = mei.createWrapper(nodeObj);
      if (mei.direction === SIDE) {
        if (nodeObj.direction === LEFT) {
          leftPart.appendChild(w);
        } else {
          rightPart.appendChild(w);
        }
      } else if (mei.direction === LEFT) {
        leftPart.appendChild(w);
      } else {
        rightPart.appendChild(w);
      }
    }
    mei.nodes.appendChild(leftPart);
    mei.nodes.appendChild(root);
    mei.nodes.appendChild(rightPart);
    mei.nodes.appendChild(mei.lines);
    mei.nodes.appendChild(mei.labelContainer);
  };
  const layoutChildren = function(mei, data) {
    const chldr = document.createElement("me-children");
    for (let i = 0; i < data.length; i++) {
      const nodeObj = data[i];
      const { grp } = mei.createWrapper(nodeObj);
      chldr.appendChild(grp);
    }
    return chldr;
  };
  const findEle = function(id, el) {
    const scope = this?.el ? this.el : el ? el : document;
    const ele = scope.querySelector(`[data-nodeid="me${id}"]`);
    if (!ele) throw new Error(`FindEle: Node ${id} not found, maybe it's collapsed.`);
    return ele;
  };
  const shapeTpc = function(tpc, nodeObj) {
    tpc.innerHTML = "";
    if (nodeObj.style) {
      const style = nodeObj.style;
      for (const key in style) {
        tpc.style[key] = style[key];
      }
    }
    if (nodeObj.dangerouslySetInnerHTML) {
      tpc.innerHTML = nodeObj.dangerouslySetInnerHTML;
      return;
    }
    if (nodeObj.image) {
      const img = nodeObj.image;
      if (img.url && img.width && img.height) {
        const imgEl = document.createElement("img");
        imgEl.src = this.imageProxy ? this.imageProxy(img.url) : img.url;
        imgEl.style.width = img.width + "px";
        imgEl.style.height = img.height + "px";
        if (img.fit) imgEl.style.objectFit = img.fit;
        tpc.appendChild(imgEl);
        tpc.image = imgEl;
      }
    } else if (tpc.image) {
      tpc.image = void 0;
    }
    {
      const textEl = document.createElement("span");
      textEl.className = "text";
      if (this.markdown) {
        textEl.innerHTML = this.markdown(nodeObj.topic, nodeObj);
      } else {
        textEl.textContent = nodeObj.topic;
      }
      tpc.appendChild(textEl);
      tpc.text = textEl;
    }
    if (nodeObj.hyperLink) {
      const linkEl = document.createElement("a");
      linkEl.className = "hyper-link";
      linkEl.target = "_blank";
      linkEl.innerText = "🔗";
      linkEl.href = nodeObj.hyperLink;
      tpc.appendChild(linkEl);
      tpc.link = linkEl;
    } else if (tpc.link) {
      tpc.link = void 0;
    }
    if (nodeObj.icons && nodeObj.icons.length) {
      const iconsEl = document.createElement("span");
      iconsEl.className = "icons";
      iconsEl.innerHTML = nodeObj.icons.map((icon) => `<span>${encodeHTML(icon)}</span>`).join("");
      tpc.appendChild(iconsEl);
      tpc.icons = iconsEl;
    } else if (tpc.icons) {
      tpc.icons = void 0;
    }
    if (nodeObj.tags && nodeObj.tags.length) {
      const tagsEl = document.createElement("div");
      tagsEl.className = "tags";
      nodeObj.tags.forEach((tag) => {
        const span = document.createElement("span");
        if (typeof tag === "string") {
          span.textContent = tag;
        } else {
          span.textContent = tag.text;
          if (tag.className) {
            span.className = tag.className;
          }
          if (tag.style) {
            Object.assign(span.style, tag.style);
          }
        }
        tagsEl.appendChild(span);
      });
      tpc.appendChild(tagsEl);
      tpc.tags = tagsEl;
    } else if (tpc.tags) {
      tpc.tags = void 0;
    }
  };
  const createWrapper = function(nodeObj, omitChildren) {
    const grp = document.createElement("me-wrapper");
    const { p, tpc } = this.createParent(nodeObj);
    grp.appendChild(p);
    if (!omitChildren && nodeObj.children && nodeObj.children.length > 0) {
      const expander = createExpander(nodeObj.expanded);
      p.appendChild(expander);
      if (nodeObj.expanded !== false) {
        const children = layoutChildren(this, nodeObj.children);
        grp.appendChild(children);
      }
    }
    return { grp, top: p, tpc };
  };
  const createParent = function(nodeObj) {
    const p = document.createElement("me-parent");
    const tpc = this.createTopic(nodeObj);
    shapeTpc.call(this, tpc, nodeObj);
    p.appendChild(tpc);
    return { p, tpc };
  };
  const createChildren = function(wrappers) {
    const children = document.createElement("me-children");
    children.append(...wrappers);
    return children;
  };
  const createTopic = function(nodeObj) {
    const topic = document.createElement("me-tpc");
    topic.nodeObj = nodeObj;
    topic.dataset.nodeid = "me" + nodeObj.id;
    return topic;
  };
  function selectText(div) {
    const range = document.createRange();
    range.selectNodeContents(div);
    const getSelection = window.getSelection();
    if (getSelection) {
      getSelection.removeAllRanges();
      getSelection.addRange(range);
    }
  }
  const editTopic = function(el) {
    if (!el) return;
    const div = document.createElement("div");
    const node = el.nodeObj;
    const originalContent = node.topic;
    const { offsetLeft, offsetTop } = getOffsetLT(this.nodes, el);
    this.nodes.appendChild(div);
    div.id = "input-box";
    div.textContent = originalContent;
    div.contentEditable = "plaintext-only";
    div.spellcheck = false;
    const style = getComputedStyle(el);
    div.style.cssText = `
  left: ${offsetLeft}px;
  top: ${offsetTop}px;
  min-width:${el.offsetWidth - 8}px;
  color:${style.color};
  font-size:${style.fontSize};
  padding:${style.padding};
  margin:${style.margin}; 
  background-color:${style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor};
  border: ${style.border};
  border-radius:${style.borderRadius}; `;
    if (this.direction === LEFT) div.style.right = "0";
    el.style.opacity = "0";
    selectText(div);
    this.bus.fire("operation", {
      name: "beginEdit",
      obj: el.nodeObj
    });
    div.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      const key = e.key;
      if (key === "Enter" || key === "Tab") {
        if (e.shiftKey) return;
        e.preventDefault();
        div.blur();
        this.container.focus();
      } else if (key === "Escape") {
        e.preventDefault();
        div.textContent = originalContent;
        div.blur();
        this.container.focus();
      }
    });
    div.addEventListener("blur", () => {
      if (!div) return;
      el.style.opacity = "1";
      const inputContent = div.innerText?.trim() || "";
      div.remove();
      if (inputContent === originalContent || inputContent === "") return;
      node.topic = inputContent;
      if (this.markdown) {
        el.text.innerHTML = this.markdown(node.topic, node);
      } else {
        el.text.textContent = inputContent;
      }
      this.linkDiv();
      this.bus.fire("operation", {
        name: "finishEdit",
        obj: node,
        origin: originalContent
      });
    });
  };
  const createExpander = function(expanded) {
    const expander = document.createElement("me-epd");
    expander.expanded = expanded !== false;
    expander.className = expanded !== false ? "minus" : "";
    return expander;
  };
  const getSibling = (obj) => {
    const siblings = obj.parent?.children;
    const index = siblings?.indexOf(obj) ?? 0;
    return { siblings, index };
  };
  function removeNodeObj(obj) {
    const { siblings, index } = getSibling(obj);
    if (siblings === void 0) return 0;
    siblings.splice(index, 1);
    return siblings.length;
  }
  function insertNodeObj(newObj, type, obj) {
    const { siblings, index } = getSibling(obj);
    if (siblings === void 0) return;
    if (type === "before") {
      siblings.splice(index, 0, newObj);
    } else {
      siblings.splice(index + 1, 0, newObj);
    }
  }
  function insertParentNodeObj(obj, newObj) {
    const { siblings, index } = getSibling(obj);
    if (siblings === void 0) return;
    siblings[index] = newObj;
    newObj.children = [obj];
  }
  function moveNodeObj(type, from, to) {
    removeNodeObj(from);
    if (!to.parent?.parent) {
      from.direction = to.direction;
    }
    if (type === "in") {
      if (to.children) to.children.push(from);
      else to.children = [from];
    } else {
      if (from.direction !== void 0) from.direction = to.direction;
      const { siblings, index } = getSibling(to);
      if (siblings === void 0) return;
      if (type === "before") {
        siblings.splice(index, 0, from);
      } else {
        siblings.splice(index + 1, 0, from);
      }
    }
  }
  const judgeDirection = function({ map: map2, direction }, obj) {
    if (direction === LEFT) {
      return LEFT;
    } else if (direction === RIGHT) {
      return RIGHT;
    } else if (direction === DOWN) {
      return DOWN;
    } else if (direction === SIDE) {
      const l = map2.querySelector(".lhs")?.childElementCount || 0;
      const r = map2.querySelector(".rhs")?.childElementCount || 0;
      if (l <= r) {
        obj.direction = LEFT;
        return LEFT;
      } else {
        obj.direction = RIGHT;
        return RIGHT;
      }
    }
  };
  const addChildDom = function(mei, to, wrapper) {
    const tpc = wrapper.children[0].children[0];
    const top = to.parentElement;
    if (top.tagName === "ME-PARENT") {
      rmSubline(tpc);
      if (top.children[1]) {
        top.nextSibling.appendChild(wrapper);
      } else {
        const c = mei.createChildren([wrapper]);
        top.appendChild(createExpander(true));
        top.insertAdjacentElement("afterend", c);
      }
      mei.linkDiv(wrapper.offsetParent);
    } else if (top.tagName === "ME-ROOT") {
      const direction = judgeDirection(mei, tpc.nodeObj);
      if (direction === DOWN) {
        mei.container.querySelector("me-main.down")?.appendChild(wrapper);
      } else if (direction === LEFT) {
        mei.container.querySelector(".lhs")?.appendChild(wrapper);
      } else {
        mei.container.querySelector(".rhs")?.appendChild(wrapper);
      }
      mei.linkDiv();
    }
  };
  const removeNodeDom = function(tpc, siblingLength) {
    const p = tpc.parentNode;
    if (siblingLength === 0) {
      const c = p.parentNode.parentNode;
      if (c.tagName !== "ME-MAIN") {
        c.previousSibling.children[1].remove();
        c.remove();
      }
    }
    p.parentNode.remove();
  };
  const typeMap = {
    before: "beforebegin",
    after: "afterend"
  };
  const rmSubline = function(tpc) {
    const mainNode = tpc.parentElement.parentElement;
    const lc = mainNode.lastElementChild;
    if (lc?.tagName === "svg") lc?.remove();
  };
  const reshapeNode = function(tpc, patchData) {
    const nodeObj = tpc.nodeObj;
    const origin = deepClone(nodeObj);
    if (origin.style && patchData.style) {
      patchData.style = Object.assign(origin.style, patchData.style);
    }
    const newObj = Object.assign(nodeObj, patchData);
    shapeTpc.call(this, tpc, newObj);
    this.linkDiv();
    this.bus.fire("operation", {
      name: "reshapeNode",
      obj: newObj,
      origin
    });
  };
  const addChildFunc = function(mei, tpc, node) {
    if (!tpc) return null;
    const nodeObj = tpc.nodeObj;
    if (nodeObj.expanded === false) {
      mei.expandNode(tpc, true);
      tpc = mei.findEle(nodeObj.id);
    }
    const newNodeObj = node || mei.generateNewObj();
    if (nodeObj.children) nodeObj.children.push(newNodeObj);
    else nodeObj.children = [newNodeObj];
    fillParent(mei.nodeData);
    const { grp, top: newTop } = mei.createWrapper(newNodeObj);
    addChildDom(mei, tpc, grp);
    return { newTop, newNodeObj };
  };
  const insertSibling = function(type, el, node) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    const nodeObj = nodeEle.nodeObj;
    if (!nodeObj.parent) {
      this.addChild();
      return;
    } else if (!nodeObj.parent?.parent && this.direction === 2) {
      const l = this.map.querySelector(".lhs")?.childElementCount || 0;
      const r = this.map.querySelector(".rhs")?.childElementCount || 0;
      if (!l || !r) {
        this.addChild(this.findEle(nodeObj.parent.id), node);
        return;
      }
    }
    const newNodeObj = node || this.generateNewObj();
    if (!nodeObj.parent?.parent) {
      const direction = nodeEle.closest("me-main").className === DirectionClass.LHS ? LEFT : RIGHT;
      newNodeObj.direction = direction;
    }
    insertNodeObj(newNodeObj, type, nodeObj);
    fillParent(this.nodeData);
    const t = nodeEle.parentElement;
    const { grp, top } = this.createWrapper(newNodeObj);
    t.parentElement.insertAdjacentElement(typeMap[type], grp);
    this.linkDiv(grp.offsetParent);
    if (!node) {
      this.editTopic(top.firstChild);
    }
    this.bus.fire("operation", {
      name: "insertSibling",
      type,
      obj: newNodeObj
    });
    this.selectNode(top.firstChild, true);
  };
  const insertParent = function(el, node) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    rmSubline(nodeEle);
    const nodeObj = nodeEle.nodeObj;
    if (!nodeObj.parent) {
      return;
    }
    const newNodeObj = node || this.generateNewObj();
    if (!nodeObj.parent?.parent) {
      const direction = nodeEle.closest("me-main").className === DirectionClass.LHS ? LEFT : RIGHT;
      newNodeObj.direction = direction;
    }
    insertParentNodeObj(nodeObj, newNodeObj);
    fillParent(this.nodeData);
    const grp0 = nodeEle.parentElement.parentElement;
    const { grp, top } = this.createWrapper(newNodeObj, true);
    top.appendChild(createExpander(true));
    grp0.insertAdjacentElement("afterend", grp);
    const c = this.createChildren([grp0]);
    top.insertAdjacentElement("afterend", c);
    this.linkDiv();
    if (!node) {
      this.editTopic(top.firstChild);
    }
    this.bus.fire("operation", {
      name: "insertParent",
      obj: newNodeObj
    });
    this.selectNode(top.firstChild, true);
  };
  const addChild = function(el, node) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    const res = addChildFunc(this, nodeEle, node);
    if (!res) return;
    const { newTop, newNodeObj } = res;
    this.bus.fire("operation", {
      name: "addChild",
      obj: newNodeObj
    });
    if (!node) {
      this.editTopic(newTop.firstChild);
    }
    this.selectNode(newTop.firstChild, true);
  };
  const copyNode = function(node, to) {
    const deepCloneObj = deepClone(node.nodeObj);
    refreshIds(deepCloneObj);
    const res = addChildFunc(this, to, deepCloneObj);
    if (!res) return;
    const { newNodeObj } = res;
    this.bus.fire("operation", {
      name: "copyNode",
      obj: newNodeObj
    });
    this.selectNode(this.findEle(newNodeObj.id));
  };
  const copyNodes = function(tpcs, to) {
    const objs = [];
    for (let i = 0; i < tpcs.length; i++) {
      const node = tpcs[i];
      const deepCloneObj = deepClone(node.nodeObj);
      refreshIds(deepCloneObj);
      const res = addChildFunc(this, to, deepCloneObj);
      if (!res) return;
      const { newNodeObj } = res;
      objs.push(newNodeObj);
    }
    this.bus.fire("operation", {
      name: "copyNodes",
      objs
    });
    this.unselectNodes(this.currentNodes);
    this.selectNodes(objs.map((obj) => this.findEle(obj.id)));
  };
  const getMoveTarget = function(mei, obj, delta) {
    const siblings = obj.parent?.children;
    if (siblings === void 0) return void 0;
    const sameSideOnly = mei.direction === SIDE && !obj.parent?.parent;
    const match = (sibling) => !sameSideOnly || sibling.direction === obj.direction;
    let prev;
    let hit = false;
    for (const sibling of siblings) {
      if (!match(sibling)) continue;
      if (sibling === obj) {
        if (delta === -1) return prev ? { to: prev, type: "before" } : void 0;
        hit = true;
        continue;
      }
      if (hit) return { to: sibling, type: "after" };
      prev = sibling;
    }
    return void 0;
  };
  const moveUpNode = function(el) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    const obj = nodeEle.nodeObj;
    if (!obj.parent) return;
    const target = getMoveTarget(this, obj, -1);
    if (!target) return;
    moveNode([nodeEle], target.type, this.findEle(target.to.id), this);
  };
  const moveDownNode = function(el) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    const obj = nodeEle.nodeObj;
    if (!obj.parent) return;
    const target = getMoveTarget(this, obj, 1);
    if (!target) return;
    moveNode([nodeEle], target.type, this.findEle(target.to.id), this);
  };
  const removeNodes = function(tpcs) {
    tpcs = unionTopics(tpcs);
    if (tpcs.length === 0) return;
    for (const tpc of tpcs) {
      const nodeObj = tpc.nodeObj;
      const siblingLength = removeNodeObj(nodeObj);
      removeNodeDom(tpc, siblingLength);
    }
    const last = tpcs[tpcs.length - 1];
    this.selectNode(this.findEle(last.nodeObj.parent.id));
    this.linkDiv();
    this.bus.fire("operation", {
      name: "removeNodes",
      objs: tpcs.map((tpc) => tpc.nodeObj)
    });
  };
  const moveNode = (from, type, to, mei) => {
    from = unionTopics(from);
    let toObj = to.nodeObj;
    if (type === "in" && toObj.expanded === false) {
      mei.expandNode(to, true);
      to = mei.findEle(toObj.id);
      toObj = to.nodeObj;
    }
    if (type === "after") {
      from = from.reverse();
    }
    const c = /* @__PURE__ */ new Set();
    for (const f of from) {
      const obj = f.nodeObj;
      moveNodeObj(type, obj, toObj);
      fillParent(mei.nodeData);
      if (type === "in") {
        const fromTop = f.parentElement;
        const fromWrp = fromTop.parentElement;
        const fromChildren = fromWrp.parentElement;
        addChildDom(mei, to, fromWrp);
        c.add(fromChildren);
      } else {
        rmSubline(f);
        const fromWrp = f.parentElement.parentNode;
        c.add(fromWrp.parentElement);
        const toWrp = to.parentElement.parentNode;
        toWrp.insertAdjacentElement(typeMap[type], fromWrp);
      }
    }
    for (const item of c) {
      if (item.childElementCount === 0 && item.tagName !== "ME-MAIN") {
        item.previousSibling.children[1].remove();
        item.remove();
      }
    }
    mei.linkDiv();
    mei.scrollIntoView(from[from.length - 1]);
    const eventName = type === "before" ? "moveNodeBefore" : type === "after" ? "moveNodeAfter" : "moveNodeIn";
    mei.bus.fire("operation", {
      name: eventName,
      objs: from.map((f) => f.nodeObj),
      toObj
    });
  };
  const moveNodeIn = function(from, to) {
    moveNode(from, "in", to, this);
  };
  const moveNodeBefore = function(from, to) {
    moveNode(from, "before", to, this);
  };
  const moveNodeAfter = function(from, to) {
    moveNode(from, "after", to, this);
  };
  const beginEdit = function(el) {
    const nodeEle = el || this.currentNode;
    if (!nodeEle) return;
    if (nodeEle.nodeObj.dangerouslySetInnerHTML) return;
    this.editTopic(nodeEle);
  };
  const setNodeTopic = function(el, topic) {
    el.text.textContent = topic;
    el.nodeObj.topic = topic;
    this.linkDiv();
  };
  const nodeOperation = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    addChild,
    beginEdit,
    copyNode,
    copyNodes,
    insertParent,
    insertSibling,
    moveDownNode,
    moveNodeAfter,
    moveNodeBefore,
    moveNodeIn,
    moveUpNode,
    removeNodes,
    reshapeNode,
    rmSubline,
    setNodeTopic
  }, Symbol.toStringTag, { value: "Module" }));
  function collectData(instance) {
    return {
      nodeData: instance.isFocusMode ? instance.nodeDataBackup : instance.nodeData,
      arrows: instance.arrows,
      summaries: instance.summaries,
      direction: instance.direction,
      theme: instance.theme,
      compact: instance.compact,
      meta: instance.meta
    };
  }
  const scrollIntoView = function(el, forceCenter = false) {
    const container = this.container;
    const rect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const isOutOfView = forceCenter || rect.top > containerRect.bottom - 50 || rect.bottom < containerRect.top + 50 || rect.left > containerRect.right - 50 || rect.right < containerRect.left + 50;
    if (isOutOfView) {
      const elCenterX = rect.left + rect.width / 2;
      const elCenterY = rect.top + rect.height / 2;
      const containerCenterX = containerRect.left + containerRect.width / 2;
      const containerCenterY = containerRect.top + containerRect.height / 2;
      const offsetX = elCenterX - containerCenterX;
      const offsetY = elCenterY - containerCenterY;
      this.move(-offsetX, -offsetY, true);
    }
  };
  const selectNode = function(tpc, isNewNode, e) {
    this.clearSelection();
    this.scrollIntoView(tpc);
    this.selection?.select(tpc);
    if (isNewNode) {
      this.bus.fire("selectNewNode", tpc.nodeObj);
    }
  };
  const selectNodes = function(tpcs) {
    this.selection?.select(tpcs);
  };
  const unselectNodes = function(tpcs) {
    this.selection?.deselect(tpcs);
  };
  const clearSelection = function() {
    this.unselectNodes(this.currentNodes);
    this.unselectSummary();
    this.unselectArrow();
  };
  const stringifyData = function(data) {
    return JSON.stringify(data, (k, v) => {
      if (k === "parent" && typeof v !== "string") return void 0;
      return v;
    });
  };
  const getDataString = function() {
    const data = collectData(this);
    return stringifyData(data);
  };
  const getData = function() {
    return JSON.parse(this.getDataString());
  };
  const enableEdit = function() {
    this.editable = true;
  };
  const disableEdit = function() {
    this.editable = false;
  };
  const scale = function(scaleVal, offset = { x: 0, y: 0 }) {
    if (scaleVal < this.scaleMin && scaleVal < this.scaleVal || scaleVal > this.scaleMax && scaleVal > this.scaleVal) return;
    const rect = this.container.getBoundingClientRect();
    const xc = offset.x ? offset.x - rect.left - rect.width / 2 : 0;
    const yc = offset.y ? offset.y - rect.top - rect.height / 2 : 0;
    const { dx, dy } = getCenterDefault(this);
    const oldTransform = this.map.style.transform;
    const { x: xCurrent, y: yCurrent } = getTranslate(oldTransform);
    const xb = xCurrent - dx;
    const yb = yCurrent - dy;
    const oldScale = this.scaleVal;
    const xres = (-xc + xb) * (1 - scaleVal / oldScale);
    const yres = (-yc + yb) * (1 - scaleVal / oldScale);
    this.map.style.transform = `translate3d(${xCurrent - xres}px, ${yCurrent - yres}px, 0) scale(${scaleVal})`;
    this.scaleVal = scaleVal;
    this.bus.fire("scale", scaleVal);
  };
  const scaleFit = function() {
    const heightPercent = this.nodes.offsetHeight / this.container.offsetHeight;
    const widthPercent = this.nodes.offsetWidth / this.container.offsetWidth;
    const scale2 = 1 / Math.max(1, Math.max(heightPercent, widthPercent));
    this.scaleVal = scale2;
    const { dx, dy } = getCenterDefault(this, true);
    this.map.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale2})`;
    this.bus.fire("scale", scale2);
  };
  const move = function(dx, dy, smooth = false) {
    const { map: map2, scaleVal, bus, container, nodes } = this;
    if (smooth && map2.style.transition === "transform 0.3s") {
      return false;
    }
    const transform = map2.style.transform;
    let { x, y } = getTranslate(transform);
    const cRect = container.getBoundingClientRect();
    const nRect = nodes.getBoundingClientRect();
    const centerX = (cRect.left + cRect.right) / 2;
    const centerY = (cRect.top + cRect.bottom) / 2;
    if (dx > 0) {
      dx = Math.min(dx, Math.max(0, centerX - nRect.left));
    } else if (dx < 0) {
      dx = Math.max(dx, Math.min(0, centerX - nRect.right));
    }
    if (dy > 0) {
      dy = Math.min(dy, Math.max(0, centerY - nRect.top));
    } else if (dy < 0) {
      dy = Math.max(dy, Math.min(0, centerY - nRect.bottom));
    }
    if (dx === 0 && dy === 0) return false;
    x += dx;
    y += dy;
    if (smooth) {
      map2.style.transition = "transform 0.3s";
      setTimeout(() => {
        map2.style.transition = "none";
      }, 300);
    }
    map2.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scaleVal})`;
    bus.fire("move", { dx, dy });
    return true;
  };
  const getCenterDefault = (mei, forceAlignNodes = false) => {
    const { container, map: map2, nodes } = mei;
    let dx, dy;
    if (mei.alignment === "nodes" || forceAlignNodes || mei.direction === DOWN) {
      dx = (container.offsetWidth - nodes.offsetWidth) / 2;
      dy = (container.offsetHeight - nodes.offsetHeight) / 2;
      map2.style.transformOrigin = `50% 50%`;
    } else {
      const root = map2.querySelector("me-root");
      const pT = root.offsetTop;
      const pL = root.offsetLeft;
      const pW = root.offsetWidth;
      const pH = root.offsetHeight;
      dx = container.offsetWidth / 2 - pL - pW / 2;
      dy = container.offsetHeight / 2 - pT - pH / 2;
      map2.style.transformOrigin = `${pL + pW / 2}px 50%`;
    }
    return { dx, dy };
  };
  const toCenter = function() {
    const { map: map2, container } = this;
    const { dx, dy } = getCenterDefault(this);
    container.scrollTop = 0;
    container.scrollLeft = 0;
    map2.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${this.scaleVal})`;
  };
  const install = function(plugin) {
    plugin(this);
  };
  const focusNode = function(el) {
    if (!el.nodeObj.parent) return;
    this.clearSelection();
    if (this.tempDirection === null) {
      this.tempDirection = this.direction;
    }
    if (!this.isFocusMode) {
      this.nodeDataBackup = this.nodeData;
      this.isFocusMode = true;
    }
    this.nodeData = el.nodeObj;
    this.initRight();
    this.toCenter();
  };
  const cancelFocus = function() {
    this.isFocusMode = false;
    if (this.tempDirection !== null) {
      this.nodeData = this.nodeDataBackup;
      this.direction = this.tempDirection;
      this.tempDirection = null;
      this.refresh();
      this.toCenter();
    }
  };
  const initLeft = function() {
    this.direction = 0;
    this.refresh();
    this.toCenter();
    this.bus.fire("changeDirection", this.direction);
  };
  const initRight = function() {
    this.direction = 1;
    this.refresh();
    this.toCenter();
    this.bus.fire("changeDirection", this.direction);
  };
  const initSide = function() {
    this.direction = 2;
    this.refresh();
    this.toCenter();
    this.bus.fire("changeDirection", this.direction);
  };
  const initDown = function() {
    this.direction = 3;
    this.refresh();
    this.toCenter();
    this.bus.fire("changeDirection", this.direction);
  };
  const expandNode = function(el, isExpand) {
    const node = el.nodeObj;
    if (typeof isExpand === "boolean") {
      node.expanded = isExpand;
    } else if (node.expanded !== false) {
      node.expanded = false;
    } else {
      node.expanded = true;
    }
    const expanderRect = el.getBoundingClientRect();
    const beforePosition = {
      x: expanderRect.left,
      y: expanderRect.top
    };
    const parent = el.parentNode;
    const expander = parent.children[1];
    expander.expanded = node.expanded;
    expander.className = node.expanded ? "minus" : "";
    rmSubline(el);
    if (node.expanded) {
      const children = this.createChildren(
        node.children.map((child) => {
          const wrapper = this.createWrapper(child);
          return wrapper.grp;
        })
      );
      parent.parentNode.appendChild(children);
    } else {
      const children = parent.parentNode.children[1];
      children.remove();
    }
    this.linkDiv(el.closest("me-main > me-wrapper"));
    const afterRect = el.getBoundingClientRect();
    const afterPosition = {
      x: afterRect.left,
      y: afterRect.top
    };
    const driftX = beforePosition.x - afterPosition.x;
    const driftY = beforePosition.y - afterPosition.y;
    this.move(driftX, driftY);
    this.bus.fire("expandNode", node);
  };
  const expandNodeAll = function(el, isExpand) {
    const node = el.nodeObj;
    const beforeRect = el.getBoundingClientRect();
    const beforePosition = {
      x: beforeRect.left,
      y: beforeRect.top
    };
    setExpand(node, isExpand ?? !node.expanded);
    this.refresh();
    const afterRect = this.findEle(node.id).getBoundingClientRect();
    const afterPosition = {
      x: afterRect.left,
      y: afterRect.top
    };
    const driftX = beforePosition.x - afterPosition.x;
    const driftY = beforePosition.y - afterPosition.y;
    this.move(driftX, driftY);
  };
  const refresh = function(data) {
    this.clearSelection();
    if (data) {
      data = JSON.parse(JSON.stringify(data));
      this.nodeData = data.nodeData;
      this.arrows = data.arrows || [];
      this.summaries = data.summaries || [];
      if (data.meta) {
        this.meta = data.meta;
      }
    }
    fillParent(this.nodeData);
    this.layout();
    this.linkDiv();
  };
  const interact = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    cancelFocus,
    clearSelection,
    disableEdit,
    enableEdit,
    expandNode,
    expandNodeAll,
    focusNode,
    getData,
    getDataString,
    initDown,
    initLeft,
    initRight,
    initSide,
    install,
    move,
    refresh,
    scale,
    scaleFit,
    scrollIntoView,
    selectNode,
    selectNodes,
    stringifyData,
    toCenter,
    unselectNodes
  }, Symbol.toStringTag, { value: "Module" }));
  const COPY_MAGIC = "MIND-ELIXIR-WAIT-COPY";
  const WHEEL_ZOOM_LINE_HEIGHT = 40;
  const WHEEL_ZOOM_PIXEL_STEP = 10;
  const normalizeWheelDelta = ({ deltaMode, deltaY, viewportHeight }) => {
    if (deltaMode === WheelEvent.DOM_DELTA_LINE) return deltaY * WHEEL_ZOOM_LINE_HEIGHT;
    if (deltaMode === WheelEvent.DOM_DELTA_PAGE) return deltaY * viewportHeight;
    return deltaY;
  };
  const getWheelZoomScaleDelta = ({ deltaMode, deltaY, scaleSensitivity, viewportHeight }) => {
    const normalizedDelta = normalizeWheelDelta({ deltaMode, deltaY, viewportHeight });
    const rawScaleDelta = -normalizedDelta / WHEEL_ZOOM_PIXEL_STEP * scaleSensitivity;
    return Math.max(-scaleSensitivity, Math.min(scaleSensitivity, rawScaleDelta));
  };
  const applyScaleDelta = (mei, scaleDelta, offset) => {
    if (scaleDelta === 0) return;
    mei.scale(mei.scaleVal + scaleDelta, offset);
  };
  const selectRootSide = (mei, direction) => {
    const tpcs = mei.map.querySelectorAll(`.${direction}>me-wrapper>me-parent>me-tpc`);
    if (tpcs.length === 0) return;
    mei.selectNode(tpcs[Math.ceil(tpcs.length / 2) - 1]);
  };
  const selectRoot = (mei) => {
    mei.selectNode(mei.map.querySelector("me-root>me-tpc"));
  };
  const selectParent = function(mei, currentNode) {
    const parent = currentNode.parentElement.parentElement.parentElement.previousSibling;
    if (parent) {
      const target = parent.firstChild;
      mei.selectNode(target);
    }
  };
  const selectFirstChild = function(mei, currentNode) {
    const children = currentNode.parentElement.nextSibling;
    if (children && children.firstChild) {
      const target = children.firstChild.firstChild.firstChild;
      mei.selectNode(target);
    }
  };
  const handleLeftRight = function(mei, direction) {
    const current = mei.currentNode || mei.currentNodes?.[0];
    if (!current) return;
    const nodeObj = current.nodeObj;
    const main2 = current.offsetParent.offsetParent.parentElement;
    if (!nodeObj.parent) {
      selectRootSide(mei, direction);
    } else if (main2.className === direction) {
      selectFirstChild(mei, current);
    } else {
      if (!nodeObj.parent?.parent) {
        selectRoot(mei);
      } else {
        selectParent(mei, current);
      }
    }
  };
  const handlePrevNext = function(mei, direction) {
    const current = mei.currentNode;
    if (!current) return;
    const nodeObj = current.nodeObj;
    if (!nodeObj.parent) return;
    const s = direction + "Sibling";
    const sibling = current.parentElement.parentElement[s];
    if (sibling) {
      mei.selectNode(sibling.firstChild.firstChild);
    } else {
      mei.selectNode(current);
    }
  };
  const selectDownParent = function(mei, current) {
    const nodeObj = current.nodeObj;
    if (!nodeObj.parent) return;
    if (!nodeObj.parent.parent) {
      selectRoot(mei);
    } else {
      selectParent(mei, current);
    }
  };
  const selectDownChild = function(mei, current) {
    const nodeObj = current.nodeObj;
    if (!nodeObj.parent) {
      const tpcs = mei.map.querySelectorAll(".down>me-wrapper>me-parent>me-tpc");
      if (tpcs.length === 0) return;
      mei.selectNode(tpcs[Math.ceil(tpcs.length / 2) - 1]);
    } else {
      selectFirstChild(mei, current);
    }
  };
  const handleKeypressZoom = function(mei, direction, offset) {
    const scaleDelta = direction === "in" ? mei.scaleSensitivity : -mei.scaleSensitivity;
    applyScaleDelta(mei, scaleDelta, offset);
  };
  const handleWheelZoom = (mei, e) => {
    const scaleDelta = getWheelZoomScaleDelta({
      deltaMode: e.deltaMode,
      deltaY: e.deltaY,
      scaleSensitivity: mei.scaleSensitivity,
      viewportHeight: mei.container.clientHeight || window.innerHeight
    });
    applyScaleDelta(mei, scaleDelta, { x: e.clientX, y: e.clientY });
  };
  function keypressInit(mind, options) {
    options = options === true ? {} : options;
    const handleRemove = () => {
      if (mind.currentArrow) mind.removeArrow();
      else if (mind.currentSummary) mind.removeSummary(mind.currentSummary.summaryObj.id);
      else if (mind.currentNodes) {
        mind.removeNodes(mind.currentNodes);
      }
    };
    let ctrlKPressed = false;
    let ctrlKTimeout = null;
    const cleanupCtrlK = () => {
      ctrlKPressed = false;
      if (ctrlKTimeout) {
        clearTimeout(ctrlKTimeout);
        ctrlKTimeout = null;
      }
      mind.container.removeEventListener("keydown", handleControlKPlusX);
    };
    const handleControlKPlusX = (e) => {
      if (["Control", "Meta", "Shift", "Alt"].includes(e.key)) return;
      const nodeData = mind.nodeData;
      if (!nodeData.children?.length) {
        cleanupCtrlK();
        return;
      }
      let handled = true;
      if (e.key === "0") {
        for (const node of nodeData.children) {
          setExpand(node, false);
        }
      } else if (e.key === "=") {
        for (const node of nodeData.children) {
          setExpand(node, true);
        }
      } else if (["1", "2", "3", "4", "5", "6", "7", "8", "9"].includes(e.key)) {
        for (const node of nodeData.children) {
          setExpand(node, true, Number(e.key) - 1);
        }
      } else {
        handled = false;
      }
      if (handled) {
        mind.refresh();
        mind.toCenter();
      }
      cleanupCtrlK();
    };
    const key2func = {
      Enter: (e) => {
        if (e.shiftKey) {
          mind.insertSibling("before");
        } else if (e.ctrlKey || e.metaKey) {
          mind.insertParent();
        } else {
          mind.insertSibling("after");
        }
      },
      Tab: () => {
        mind.addChild();
      },
      F1: () => {
        mind.toCenter();
      },
      F2: () => {
        if (mind.currentSummary) {
          mind.editSummary(mind.currentSummary);
        } else if (mind.currentArrow) {
          mind.editArrowLabel(mind.currentArrow);
        } else {
          mind.beginEdit();
        }
      },
      ArrowUp: (e) => {
        if (e.altKey) {
          mind.moveUpNode();
        } else if (e.metaKey || e.ctrlKey) {
          return mind.initSide();
        } else if (mind.direction === 3) {
          const current = mind.currentNode || mind.currentNodes?.[0];
          if (current) selectDownParent(mind, current);
        } else {
          handlePrevNext(mind, "previous");
        }
      },
      ArrowDown: (e) => {
        if (e.altKey) {
          mind.moveDownNode();
        } else if (mind.direction === 3) {
          const current = mind.currentNode || mind.currentNodes?.[0];
          if (current) selectDownChild(mind, current);
        } else {
          handlePrevNext(mind, "next");
        }
      },
      ArrowLeft: (e) => {
        if (e.metaKey || e.ctrlKey) {
          return mind.initLeft();
        }
        if (mind.direction === 3) {
          handlePrevNext(mind, "previous");
        } else {
          handleLeftRight(mind, DirectionClass.LHS);
        }
      },
      ArrowRight: (e) => {
        if (e.metaKey || e.ctrlKey) {
          return mind.initRight();
        }
        if (mind.direction === 3) {
          handlePrevNext(mind, "next");
        } else {
          handleLeftRight(mind, DirectionClass.RHS);
        }
      },
      PageUp: () => {
        return mind.moveUpNode();
      },
      PageDown: () => {
        mind.moveDownNode();
      },
      "=": (e) => {
        if (e.metaKey || e.ctrlKey) {
          handleKeypressZoom(mind, "in");
        }
      },
      "-": (e) => {
        if (e.metaKey || e.ctrlKey) {
          handleKeypressZoom(mind, "out");
        }
      },
      "0": (e) => {
        if (e.metaKey || e.ctrlKey) {
          if (ctrlKPressed) {
            return;
          } else {
            mind.scale(1);
          }
        }
      },
      k: (e) => {
        if (e.metaKey || e.ctrlKey) {
          cleanupCtrlK();
          ctrlKPressed = true;
          ctrlKTimeout = window.setTimeout(() => {
            ctrlKTimeout = null;
            cleanupCtrlK();
          }, 2e3);
          mind.container.addEventListener("keydown", handleControlKPlusX);
        }
      },
      Delete: handleRemove,
      Backspace: handleRemove,
      ...options
    };
    mind.container.onkeydown = (e) => {
      const isCopyCutPaste = (e.ctrlKey || e.metaKey) && ["c", "v", "x"].includes(e.key);
      if (!isCopyCutPaste) {
        e.preventDefault();
      }
      if (!mind.editable) return;
      const keyHandler = key2func[e.key];
      keyHandler && keyHandler(e);
    };
    const handleSetNodesClip = (e) => {
      if (e.target instanceof HTMLElement && e.target.id === "input-box") return false;
      if (mind.currentNodes.length === 0) return false;
      if (e.clipboardData) {
        const nodeObjs = unionTopics(mind.currentNodes).map((node) => node.nodeObj);
        const data = stringifyData({
          magic: COPY_MAGIC,
          data: nodeObjs
        });
        e.clipboardData.setData("text/plain", data);
        e.preventDefault();
        return true;
      }
      return false;
    };
    mind.container.addEventListener("copy", handleSetNodesClip);
    mind.container.addEventListener("cut", (e) => {
      if (handleSetNodesClip(e)) handleRemove();
    });
    mind.container.addEventListener("paste", (e) => {
      const json = e.clipboardData?.getData("text/plain");
      if (json) {
        try {
          const parsed = JSON.parse(json);
          if (parsed && parsed.magic === COPY_MAGIC && Array.isArray(parsed.data)) {
            const data = parsed.data;
            const tpc = data.map((obj) => ({ nodeObj: obj }));
            if (data.length > 0 && mind.currentNode) {
              mind.copyNodes(tpc, mind.currentNode);
              e.preventDefault();
            }
            return;
          }
        } catch (error) {
        }
      }
      if (mind.pasteHandler) {
        mind.pasteHandler(e);
      }
    });
  }
  function initMouseEvent(mind) {
    const { panHelper, container } = mind;
    let nodeToDeselect = null;
    mind.spacePressed = false;
    const doubleClickHelper = {
      lastTap: 0,
      lastTapTarget: null,
      DOUBLE_CLICK_THRESHOLD: 300,
      detect(e, callback) {
        if (e.button !== 0) {
          this.clear();
          return;
        }
        const currentTime = (/* @__PURE__ */ new Date()).getTime();
        const tapLength = currentTime - this.lastTap;
        const isDoubleClick = tapLength < this.DOUBLE_CLICK_THRESHOLD && tapLength > 0 && this.lastTapTarget === e.target;
        this.lastTap = currentTime;
        this.lastTapTarget = e.target;
        if (isDoubleClick) {
          callback(e);
        }
      },
      clear() {
        this.lastTap = 0;
        this.lastTapTarget = null;
      }
    };
    const State = {
      Idle: 0,
      Pinch: 1,
      DragWait: 2,
      Drag: 3,
      Pan: 4,
      BoxSelect: 5
    };
    mind.ptState = State.Idle;
    const pinchHelper = {
      lastDistance: null,
      activePointers: /* @__PURE__ */ new Map(),
      handlePointerDown(e) {
        if (e.pointerType !== "touch") return false;
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.activePointers.size >= 2) {
          const [p1, p2] = Array.from(this.activePointers.values());
          this.lastDistance = getDistance(p1, p2);
          return true;
        }
        return false;
      },
      handlePointerMove(e) {
        if (e.pointerType !== "touch" || !this.activePointers.has(e.pointerId)) return false;
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.activePointers.size >= 2) {
          const [p1, p2] = Array.from(this.activePointers.values());
          const newDistance = getDistance(p1, p2);
          if (this.lastDistance !== null && this.lastDistance > 0) {
            const scaleRatio = newDistance / this.lastDistance;
            mind.scale(mind.scaleVal * scaleRatio, {
              x: (p1.x + p2.x) / 2,
              y: (p1.y + p2.y) / 2
            });
          }
          this.lastDistance = newDistance;
          return true;
        }
        return false;
      },
      handlePointerUp(e) {
        if (e.pointerType !== "touch") return;
        this.activePointers.delete(e.pointerId);
        if (this.activePointers.size < 2) {
          this.lastDistance = null;
        }
      },
      clear() {
        this.activePointers.clear();
        this.lastDistance = null;
      }
    };
    const nodeDragState = createNodeDragState(mind);
    const longPressHelper = {
      timer: null,
      startPos: null,
      pointerId: null,
      DURATION: 500,
      MOVE_THRESHOLD: 10,
      clear() {
        if (this.timer !== null) {
          clearTimeout(this.timer);
          this.timer = null;
          this.startPos = null;
          this.pointerId = null;
        }
      },
      start(e, cb) {
        this.timer = window.setTimeout(() => {
          cb(e);
          this.timer = null;
          this.startPos = null;
          this.pointerId = null;
        }, this.DURATION);
        this.startPos = { x: e.clientX, y: e.clientY };
        this.pointerId = e.pointerId;
      },
      handleMove(e) {
        if (this.timer !== null && this.startPos !== null && e.pointerId === this.pointerId) {
          const dx = e.clientX - this.startPos.x;
          const dy = e.clientY - this.startPos.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance > this.MOVE_THRESHOLD) {
            this.clear();
          }
        }
      }
    };
    const handleSvgLabelInteraction = (target, isDoubleClick) => {
      if (target.closest("#input-box")) return false;
      const label = target.closest(".svg-label");
      const container2 = target.closest(".topiclinks, .summary");
      const interaction = label ? { type: label.dataset.type, element: document.getElementById(label.dataset.svgId) } : container2 ? { type: container2.classList.contains("topiclinks") ? "arrow" : "summary", element: target.closest("g") } : null;
      if (!interaction?.type || !interaction?.element) return false;
      const { type, element } = interaction;
      mind.clearSelection();
      if (type === "arrow") {
        isDoubleClick ? mind.editArrowLabel(element) : mind.selectArrow(element);
      } else {
        isDoubleClick ? mind.editSummary(element) : mind.selectSummary(element);
      }
      return true;
    };
    const handleSingleClick = (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (mind.helper1?.moved) {
        mind.helper1.clear();
        return;
      }
      if (mind.helper2?.moved) {
        mind.helper2.clear();
        return;
      }
      if (panHelper.moved) {
        panHelper.clear();
        return;
      }
      if (nodeDragState?.isDragging) {
        return;
      }
      const target = e.target;
      if (target.tagName === "ME-EPD") {
        if (e.ctrlKey || e.metaKey) {
          mind.expandNodeAll(target.previousSibling);
        } else {
          mind.expandNode(target.previousSibling);
        }
      }
    };
    const handleDoubleClick = (e) => {
      if (!mind.editable) return;
      const target = e.target;
      if (isTopic(target)) {
        mind.selectNode(target);
        mind.beginEdit(target);
        return;
      }
      handleSvgLabelInteraction(target, true);
    };
    const handlePointerDown = (e) => {
      if (e.pointerType === "touch") {
        if (pinchHelper.handlePointerDown(e)) {
          mind.ptState = State.Pinch;
          longPressHelper.clear();
          panHelper.clear();
          if (nodeDragState.isDragging || nodeDragState.pointerId !== null) {
            handleNodeDragCancel(mind, nodeDragState);
          }
          return;
        }
      }
      if (mind.ptState === State.Pinch) return;
      const target = e.target;
      if (mind.editable && target.className === "map-container" && e.button === 0 && e.pointerType === "mouse") {
        mind.ptState = State.BoxSelect;
        return;
      }
      panHelper.handlePointerDown(e);
      if (panHelper.mousedown) {
        mind.ptState = State.Pan;
      }
      if (e.button === 0 || e.pointerType === "touch") {
        const isTopicEl = isTopic(target);
        if (isTopicEl) {
          mind.selection?.cancel();
          const nodes = mind.currentNodes || [];
          const isMulti = e.ctrlKey || e.metaKey || mind.mobileMultiSelect;
          if (isMulti) {
            if (nodes.includes(target)) {
              nodeToDeselect = target;
            } else {
              if (mind.currentArrow || mind.currentSummary) {
                mind.clearSelection();
              }
              mind.selection?.select(target);
            }
          } else if (!nodes.includes(target)) {
            mind.selectNode(target);
          }
          if (!mind.editable) return;
          if (e.pointerType === "touch") {
            mind.ptState = State.DragWait;
            longPressHelper.start(e, (ev) => {
              if (handleNodeDragStart(mind, nodeDragState, ev, true)) {
                mind.ptState = State.Drag;
                target.setPointerCapture(ev.pointerId);
              }
            });
          } else {
            if (handleNodeDragStart(mind, nodeDragState, e, false)) {
              mind.ptState = State.Drag;
              target.setPointerCapture(e.pointerId);
            }
          }
        } else {
          handleSvgLabelInteraction(target, false);
        }
      }
    };
    const handlePointerMove = (e) => {
      switch (mind.ptState) {
        case State.Pinch:
          pinchHelper.handlePointerMove(e);
          break;
        case State.DragWait:
          longPressHelper.handleMove(e);
          if (longPressHelper.timer === null) {
            mind.ptState = State.Pan;
            panHelper.handlePointerMove(e);
          }
          break;
        case State.Drag:
          handleNodeDragMove(mind, nodeDragState, e);
          break;
        case State.Pan:
          panHelper.handlePointerMove(e);
          break;
      }
    };
    const suppressContextMenuOnce = (e) => {
      e.preventDefault();
      window.removeEventListener("contextmenu", suppressContextMenuOnce, true);
    };
    const handlePointerUp = (e) => {
      if (e.pointerType === "touch") {
        pinchHelper.handlePointerUp(e);
      }
      const isDragging = nodeDragState.isDragging;
      const isPanning = panHelper.moved;
      switch (mind.ptState) {
        case State.DragWait:
          longPressHelper.clear();
          break;
        case State.Drag:
          handleNodeDragEnd(mind, nodeDragState, e);
          break;
        case State.Pan:
          panHelper.handlePointerUp(e);
          if (panHelper.moved && e.button === 2 && e.pointerType === "mouse") {
            window.addEventListener("contextmenu", suppressContextMenuOnce, { capture: true, once: true });
            setTimeout(() => window.removeEventListener("contextmenu", suppressContextMenuOnce, true), 300);
          }
          break;
      }
      doubleClickHelper.detect(e, handleDoubleClick);
      if (mind.ptState !== State.Pinch || pinchHelper.activePointers.size < 2) {
        mind.ptState = State.Idle;
      }
      if (nodeToDeselect) {
        if (!isDragging && !isPanning) {
          mind.selection?.deselect(nodeToDeselect);
        }
        nodeToDeselect = null;
      }
    };
    const handleInterrupt = () => {
      pinchHelper.clear();
      longPressHelper.clear();
      panHelper.clear();
      doubleClickHelper.clear();
      if (nodeDragState.isDragging || nodeDragState.pointerId !== null) {
        handleNodeDragCancel(mind, nodeDragState);
      }
      mind.ptState = State.Idle;
      nodeToDeselect = null;
    };
    const handleContextMenu = (e) => {
      e.preventDefault();
      if (e.button !== 2) return;
      if (!mind.editable) return;
      setTimeout(() => {
        if (mind.panHelper.moved) return;
        if (mind.ptState !== State.Idle && mind.ptState !== State.Pan) return;
        const target = e.target;
        if (isTopic(target) && !target.classList.contains("selected")) {
          mind.selectNode(target);
        }
        mind.bus.fire("showContextMenu", e);
      }, 200);
    };
    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.stopPropagation();
        e.preventDefault();
        return handleWheelZoom(mind, e);
      }
      const moved = e.shiftKey ? mind.move(-e.deltaY, 0) : mind.move(-e.deltaX, -e.deltaY);
      if (moved) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    const handleKeyDown = (e) => {
      if (e.code === "Space") {
        mind.spacePressed = true;
        mind.container.classList.add("space-pressed");
      }
    };
    const handleKeyUp = (e) => {
      if (e.code === "Space") {
        mind.spacePressed = false;
        mind.container.classList.remove("space-pressed");
      }
    };
    const off2 = on$1([
      { dom: container, evt: "pointerdown", func: handlePointerDown },
      { dom: container, evt: "pointermove", func: handlePointerMove },
      { dom: container, evt: "pointerup", func: handlePointerUp },
      { dom: container, evt: "pointercancel", func: handleInterrupt },
      { dom: container, evt: "click", func: handleSingleClick },
      { dom: container, evt: "contextmenu", func: handleContextMenu },
      { dom: container, evt: "wheel", func: typeof mind.handleWheel === "function" ? mind.handleWheel : handleWheel },
      { dom: container, evt: "blur", func: handleInterrupt },
      { dom: container, evt: "keydown", func: handleKeyDown },
      { dom: container, evt: "keyup", func: handleKeyUp }
    ]);
    return off2;
  }
  function createBus() {
    return {
      handlers: {},
      addListener: function(type, handler) {
        if (this.handlers[type] === void 0) this.handlers[type] = [];
        this.handlers[type].push(handler);
      },
      fire: function(type, ...payload) {
        if (this.handlers[type] instanceof Array) {
          const handlers = this.handlers[type];
          for (let i = 0; i < handlers.length; i++) {
            handlers[i](...payload);
          }
        }
      },
      removeListener: function(type, handler) {
        if (!this.handlers[type]) return;
        const handlers = this.handlers[type];
        if (!handler) {
          handlers.length = 0;
        } else if (handlers.length) {
          for (let i = 0; i < handlers.length; i++) {
            if (handlers[i] === handler) {
              this.handlers[type].splice(i, 1);
            }
          }
        }
      }
    };
  }
  const svgNS = "http://www.w3.org/2000/svg";
  const calculatePrecisePosition = function(element) {
    const actualWidth = element.clientWidth;
    const actualHeight = element.clientHeight;
    const data = element.dataset;
    const x = Number(data.x);
    const y = Number(data.y);
    const anchor = data.anchor;
    let adjustedX = x;
    if (anchor === "middle") {
      adjustedX = x - actualWidth / 2;
    } else if (anchor === "end") {
      adjustedX = x - actualWidth;
    }
    element.style.left = `${adjustedX}px`;
    element.style.top = `${y - actualHeight / 2}px`;
    element.style.visibility = "visible";
  };
  const createLabel = function(text, x, y, options) {
    const { anchor = "middle", color, dataType, svgId } = options;
    const labelDiv = document.createElement("div");
    labelDiv.className = "svg-label";
    labelDiv.style.color = color || "#666";
    const labelId = "label-" + svgId;
    labelDiv.id = labelId;
    labelDiv.innerHTML = text;
    labelDiv.dataset.type = dataType;
    labelDiv.dataset.svgId = svgId;
    labelDiv.dataset.x = x.toString();
    labelDiv.dataset.y = y.toString();
    labelDiv.dataset.anchor = anchor;
    return labelDiv;
  };
  const createPath$1 = function(d, color, width) {
    const path = document.createElementNS(svgNS, "path");
    setAttributes(path, {
      d,
      stroke: color || "#666",
      fill: "none",
      "stroke-width": width
    });
    return path;
  };
  const createLinkSvg = function(klass) {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", klass);
    svg.setAttribute("overflow", "visible");
    return svg;
  };
  const createLine = function() {
    const line = document.createElementNS(svgNS, "line");
    line.setAttribute("stroke", "#4dc4ff");
    line.setAttribute("fill", "none");
    line.setAttribute("stroke-width", "2");
    line.setAttribute("opacity", "0.45");
    return line;
  };
  const createArrowGroup = function(d, arrowd1, arrowd2, style) {
    const g = document.createElementNS(svgNS, "g");
    const svgs = [
      {
        name: "line",
        d
      },
      {
        name: "arrow1",
        d: arrowd1
      },
      {
        name: "arrow2",
        d: arrowd2
      }
    ];
    svgs.forEach((item, i) => {
      const d2 = item.d;
      const path = document.createElementNS(svgNS, "path");
      const attrs = {
        d: d2,
        stroke: style?.stroke || "rgb(227, 125, 116)",
        fill: "none",
        "stroke-width": String(style?.strokeWidth || "2")
      };
      if (style?.opacity !== void 0) {
        attrs["opacity"] = String(style.opacity);
      }
      setAttributes(path, attrs);
      if (i === 0) {
        path.setAttribute("stroke-dasharray", style?.strokeDasharray || "8,2");
      }
      const hotzone = document.createElementNS(svgNS, "path");
      const hotzoneAttrs = {
        d: d2,
        stroke: "transparent",
        fill: "none",
        "stroke-width": "15"
      };
      setAttributes(hotzone, hotzoneAttrs);
      g.appendChild(hotzone);
      g.appendChild(path);
      g[item.name] = path;
    });
    return g;
  };
  const editSvgText = function(mei, textEl, node) {
    if (!textEl) return;
    const origin = node.label;
    textEl.style.opacity = "0";
    const div = textEl.cloneNode(true);
    mei.nodes.appendChild(div);
    div.id = "input-box";
    div.textContent = origin;
    div.contentEditable = "plaintext-only";
    div.spellcheck = false;
    div.style.cssText = `
    left:${textEl.style.left};
    top:${textEl.style.top}; 
    max-width: 200px;
  `;
    selectText(div);
    mei.scrollIntoView(div);
    div.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      const key = e.key;
      if (key === "Enter" || key === "Tab") {
        if (e.shiftKey) return;
        e.preventDefault();
        div.blur();
        mei.container.focus();
      }
    });
    div.addEventListener("blur", () => {
      if (!div) return;
      const text = div.innerText?.trim() || "";
      if (text === "") node.label = origin;
      else node.label = text;
      textEl.style.opacity = "1";
      div.remove();
      if (text === origin) return;
      if (mei.markdown) {
        textEl.innerHTML = mei.markdown(node.label, node);
      } else {
        textEl.textContent = node.label;
      }
      calculatePrecisePosition(textEl);
      if ("parent" in node) {
        mei.bus.fire("operation", {
          name: "finishEditSummary",
          obj: node
        });
      } else {
        mei.bus.fire("operation", {
          name: "finishEditArrowLabel",
          obj: node
        });
      }
    });
  };
  const linkDiv = function(mainNode) {
    const root = this.map.querySelector("me-root");
    const pT = root.offsetTop;
    const pL = root.offsetLeft;
    const pW = root.offsetWidth;
    const pH = root.offsetHeight;
    const mainNodeList = this.map.querySelectorAll("me-main > me-wrapper");
    this.lines.innerHTML = "";
    for (let i = 0; i < mainNodeList.length; i++) {
      const el = mainNodeList[i];
      const tpc = el.querySelector("me-tpc");
      const { offsetLeft: cL, offsetTop: cT } = getOffsetLT(this.nodes, tpc);
      const cW = tpc.offsetWidth;
      const cH = tpc.offsetHeight;
      const direction = el.parentNode.className;
      const mainPath = this.generateMainBranch({
        pT,
        pL,
        pW,
        pH,
        cT,
        cL,
        cW,
        cH,
        direction,
        containerHeight: this.nodes.offsetHeight,
        containerWidth: this.nodes.offsetWidth
      });
      const palette = this.theme.palette;
      const branchColor = tpc.nodeObj.branchColor || palette[i % palette.length];
      tpc.style.borderColor = branchColor;
      this.lines.appendChild(createPath$1(mainPath, branchColor, "3"));
      if (mainNode && mainNode !== el) {
        continue;
      }
      const svg = createLinkSvg("subLines");
      const svgLine = el.lastChild;
      if (svgLine.tagName === "svg") svgLine.remove();
      el.appendChild(svg);
      traverseChildren(this, svg, branchColor, el, direction, true);
    }
    this.labelContainer.innerHTML = "";
    this.renderArrow();
    this.renderSummary();
    this.bus.fire("linkDiv");
  };
  const traverseChildren = function(mei, svgContainer, branchColor, wrapper, direction, isFirst) {
    const parent = wrapper.firstChild;
    const children = wrapper.children[1].children;
    if (children.length === 0) return;
    const pT = parent.offsetTop;
    const pL = parent.offsetLeft;
    const pW = parent.offsetWidth;
    const pH = parent.offsetHeight;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      const childP = child.firstChild;
      const cT = childP.offsetTop;
      const cL = childP.offsetLeft;
      const cW = childP.offsetWidth;
      const cH = childP.offsetHeight;
      const bc = childP.firstChild.nodeObj.branchColor || branchColor;
      const path = mei.generateSubBranch({ pT, pL, pW, pH, cT, cL, cW, cH, direction, isFirst });
      svgContainer.appendChild(createPath$1(path, bc, "2"));
      const expander = childP.children[1];
      if (expander) {
        if (!expander.expanded) continue;
      } else {
        continue;
      }
      traverseChildren(mei, svgContainer, bc, child, direction);
    }
  };
  const en = {
    addChild: "Add child",
    addParent: "Add parent",
    addSibling: "Add sibling",
    removeNode: "Remove node",
    focus: "Focus Mode",
    cancelFocus: "Cancel Focus Mode",
    moveUp: "Move up",
    moveDown: "Move down",
    link: "Link",
    linkBidirectional: "Bidirectional Link",
    clickTips: "Please click the target node",
    summary: "Summary"
  };
  function contextMenu(mind, option) {
    const defaultOption = {
      focus: true,
      link: true,
      locale: en
    };
    option = option === true ? defaultOption : Object.assign(defaultOption, option);
    const createTips = (words) => {
      const div = document.createElement("div");
      div.innerText = words;
      div.className = "tips";
      return div;
    };
    const createLi = (id, name, keyname) => {
      const li = document.createElement("li");
      li.id = id;
      li.innerHTML = `<span>${encodeHTML(name)}</span><span ${keyname ? 'class="key"' : ""}>${encodeHTML(keyname)}</span>`;
      return li;
    };
    const lang = option.locale;
    const add_child = createLi("cm-add_child", lang.addChild, "Tab");
    const add_parent = createLi("cm-add_parent", lang.addParent, "Ctrl + Enter");
    const add_sibling = createLi("cm-add_sibling", lang.addSibling, "Enter");
    const remove_child = createLi("cm-remove_child", lang.removeNode, "Delete");
    const focus = createLi("cm-fucus", lang.focus, "");
    const unfocus = createLi("cm-unfucus", lang.cancelFocus, "");
    const up = createLi("cm-up", lang.moveUp, "PgUp");
    const down = createLi("cm-down", lang.moveDown, "Pgdn");
    const link = createLi("cm-link", lang.link, "");
    const linkBidirectional = createLi("cm-link-bidirectional", lang.linkBidirectional, "");
    const summary2 = createLi("cm-summary", lang.summary, "");
    const menuUl = document.createElement("ul");
    menuUl.className = "menu-list";
    menuUl.appendChild(add_child);
    menuUl.appendChild(add_parent);
    menuUl.appendChild(add_sibling);
    menuUl.appendChild(remove_child);
    if (option.focus) {
      menuUl.appendChild(focus);
      menuUl.appendChild(unfocus);
    }
    menuUl.appendChild(up);
    menuUl.appendChild(down);
    menuUl.appendChild(summary2);
    if (option.link) {
      menuUl.appendChild(link);
      menuUl.appendChild(linkBidirectional);
    }
    if (option && option.extend) {
      for (let i = 0; i < option.extend.length; i++) {
        const item = option.extend[i];
        const dom = createLi(item.name, item.name, item.key || "");
        menuUl.appendChild(dom);
        dom.onclick = (e) => {
          item.onclick(e);
        };
      }
    }
    const menuContainer = document.createElement("div");
    menuContainer.className = "context-menu";
    menuContainer.appendChild(menuUl);
    menuContainer.hidden = true;
    mind.container.append(menuContainer);
    let isRoot = true;
    const showMenu = (e) => {
      const target = e.target;
      if (isTopic(target)) {
        if (target.parentElement.tagName === "ME-ROOT") {
          isRoot = true;
        } else {
          isRoot = false;
        }
        if (isRoot) {
          focus.className = "disabled";
          up.className = "disabled";
          down.className = "disabled";
          add_parent.className = "disabled";
          add_sibling.className = "disabled";
          remove_child.className = "disabled";
        } else {
          focus.className = "";
          up.className = "";
          down.className = "";
          add_parent.className = "";
          add_sibling.className = "";
          remove_child.className = "";
        }
        menuContainer.hidden = false;
        menuUl.style.top = "";
        menuUl.style.bottom = "";
        menuUl.style.left = "";
        menuUl.style.right = "";
        const height = menuUl.offsetHeight;
        const width = menuUl.offsetWidth;
        const rect = menuUl.getBoundingClientRect();
        const relativeY = e.clientY - rect.top;
        const relativeX = e.clientX - rect.left;
        if (height + relativeY > window.innerHeight) {
          menuUl.style.top = "";
          menuUl.style.bottom = "0px";
        } else {
          menuUl.style.bottom = "";
          menuUl.style.top = relativeY + 15 + "px";
        }
        if (width + relativeX > window.innerWidth) {
          menuUl.style.left = "";
          menuUl.style.right = "0px";
        } else {
          menuUl.style.right = "";
          menuUl.style.left = relativeX + 10 + "px";
        }
      }
    };
    mind.bus.addListener("showContextMenu", showMenu);
    menuContainer.onclick = (e) => {
      if (e.target === menuContainer) menuContainer.hidden = true;
    };
    add_child.onclick = () => {
      mind.addChild();
      menuContainer.hidden = true;
    };
    add_parent.onclick = () => {
      mind.insertParent();
      menuContainer.hidden = true;
    };
    add_sibling.onclick = () => {
      if (isRoot) return;
      mind.insertSibling("after");
      menuContainer.hidden = true;
    };
    remove_child.onclick = () => {
      if (isRoot) return;
      mind.removeNodes(mind.currentNodes || []);
      menuContainer.hidden = true;
    };
    focus.onclick = () => {
      if (isRoot) return;
      mind.focusNode(mind.currentNode);
      menuContainer.hidden = true;
    };
    unfocus.onclick = () => {
      mind.cancelFocus();
      menuContainer.hidden = true;
    };
    up.onclick = () => {
      if (isRoot) return;
      mind.moveUpNode();
      menuContainer.hidden = true;
    };
    down.onclick = () => {
      if (isRoot) return;
      mind.moveDownNode();
      menuContainer.hidden = true;
    };
    const linkFunc = (options) => {
      menuContainer.hidden = true;
      const from = mind.currentNode;
      const tips = createTips(lang.clickTips);
      mind.container.appendChild(tips);
      mind.map.addEventListener(
        "click",
        (e) => {
          e.preventDefault();
          tips.remove();
          const target = e.target;
          if (target.parentElement.tagName === "ME-PARENT" || target.parentElement.tagName === "ME-ROOT") {
            mind.createArrow(from, target, options);
          }
        },
        {
          once: true
        }
      );
    };
    link.onclick = () => linkFunc();
    linkBidirectional.onclick = () => linkFunc({ bidirectional: true });
    summary2.onclick = () => {
      menuContainer.hidden = true;
      mind.createSummary();
      mind.unselectNodes(mind.currentNodes);
    };
    return () => {
      add_child.onclick = null;
      add_parent.onclick = null;
      add_sibling.onclick = null;
      remove_child.onclick = null;
      focus.onclick = null;
      unfocus.onclick = null;
      up.onclick = null;
      down.onclick = null;
      link.onclick = null;
      summary2.onclick = null;
      menuContainer.onclick = null;
      mind.container.oncontextmenu = null;
    };
  }
  const calcCurentObject = function(operation) {
    if (["createSummary", "removeSummary", "finishEditSummary"].includes(operation.name)) {
      return {
        type: "summary",
        value: operation.obj.id
      };
    } else if (["createArrow", "removeArrow", "finishEditArrowLabel", "reshapeArrow"].includes(operation.name)) {
      return {
        type: "arrow",
        value: operation.obj.id
      };
    } else if (["removeNodes", "copyNodes", "moveNodeBefore", "moveNodeAfter", "moveNodeIn"].includes(operation.name)) {
      return {
        type: "nodes",
        value: operation.objs.map((obj) => obj.id)
      };
    } else {
      return {
        type: "nodes",
        value: [operation.obj.id]
      };
    }
  };
  function operationHistory(mei) {
    let history = [];
    let currentIndex = -1;
    let current = mei.getData();
    let currentSelectedNodes = [];
    mei.undo = function() {
      if (currentIndex > -1) {
        const h = history[currentIndex];
        current = h.prev;
        mei.refresh(h.prev);
        try {
          if (h.currentTarget.type === "nodes") {
            if (h.operation === "removeNodes") {
              mei.selectNodes(h.currentTarget.value.map((id) => this.findEle(id)));
            } else {
              mei.selectNodes(h.currentSelected.map((id) => this.findEle(id)));
            }
          }
        } catch (e) {
        } finally {
          currentIndex--;
        }
      }
    };
    mei.redo = function() {
      if (currentIndex < history.length - 1) {
        currentIndex++;
        const h = history[currentIndex];
        current = h.next;
        mei.refresh(h.next);
        try {
          if (h.currentTarget.type === "nodes") {
            if (h.operation === "removeNodes") {
              mei.selectNodes(h.currentSelected.map((id) => this.findEle(id)));
            } else {
              mei.selectNodes(h.currentTarget.value.map((id) => this.findEle(id)));
            }
          }
        } catch (e) {
        }
      }
    };
    mei.clearHistory = function() {
      history = [];
      currentIndex = -1;
      current = mei.getData();
      mei.clearSelection();
    };
    const handleOperation = function(operation) {
      if (operation.name === "beginEdit") return;
      history = history.slice(0, currentIndex + 1);
      const next = mei.getData();
      const item = {
        prev: current,
        operation: operation.name,
        currentSelected: currentSelectedNodes.map((n) => n.id),
        currentTarget: calcCurentObject(operation),
        next
      };
      history.push(item);
      current = next;
      currentIndex = history.length - 1;
    };
    const handleKeyDown = function(e) {
      if (!mei.editable) return;
      if (!e.metaKey && !e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === "z") e.shiftKey ? mei.redo() : mei.undo();
      else if (key === "y") mei.redo();
    };
    const handleSelectNodes = function() {
      currentSelectedNodes = mei.currentNodes.map((n) => n.nodeObj);
    };
    mei.bus.addListener("operation", handleOperation);
    mei.bus.addListener("selectNodes", handleSelectNodes);
    mei.bus.addListener("unselectNodes", handleSelectNodes);
    mei.container.addEventListener("keydown", handleKeyDown);
    return () => {
      mei.bus.removeListener("operation", handleOperation);
      mei.bus.removeListener("selectNodes", handleSelectNodes);
      mei.bus.removeListener("unselectNodes", handleSelectNodes);
      mei.container.removeEventListener("keydown", handleKeyDown);
    };
  }
  const side = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169394918" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2021" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M851.91168 328.45312c-59.97056 0-108.6208 48.47104-108.91264 108.36992l-137.92768 38.4a109.14304 109.14304 0 0 0-63.46752-46.58688l1.39264-137.11872c47.29344-11.86816 82.31936-54.66624 82.31936-105.64096 0-60.15488-48.76288-108.91776-108.91776-108.91776s-108.91776 48.76288-108.91776 108.91776c0 49.18784 32.60928 90.75712 77.38368 104.27392l-1.41312 138.87488a109.19936 109.19936 0 0 0-63.50336 48.55808l-138.93632-39.48544 0.01024-0.72704c0-60.15488-48.76288-108.91776-108.91776-108.91776s-108.91776 48.75776-108.91776 108.91776c0 60.15488 48.76288 108.91264 108.91776 108.91264 39.3984 0 73.91232-20.92032 93.03552-52.2496l139.19232 39.552-0.00512 0.2304c0 25.8304 9.00096 49.5616 24.02816 68.23424l-90.14272 132.63872a108.7488 108.7488 0 0 0-34.2528-5.504c-60.15488 0-108.91776 48.768-108.91776 108.91776 0 60.16 48.76288 108.91776 108.91776 108.91776 60.16 0 108.92288-48.75776 108.92288-108.91776 0-27.14624-9.9328-51.968-26.36288-71.04l89.04704-131.03104a108.544 108.544 0 0 0 37.6832 6.70208 108.672 108.672 0 0 0 36.48512-6.272l93.13792 132.57216a108.48256 108.48256 0 0 0-24.69888 69.0688c0 60.16 48.768 108.92288 108.91776 108.92288 60.16 0 108.91776-48.76288 108.91776-108.92288 0-60.14976-48.75776-108.91776-108.91776-108.91776a108.80512 108.80512 0 0 0-36.69504 6.3488l-93.07136-132.48a108.48768 108.48768 0 0 0 24.79616-72.22784l136.09984-37.888c18.99008 31.93856 53.84192 53.3504 93.69088 53.3504 60.16 0 108.92288-48.75776 108.92288-108.91264-0.00512-60.15488-48.77312-108.92288-108.92288-108.92288z" p-id="2022"></path></svg>';
  const left = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169375313" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="1775" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M639 463.30000001L639 285.1c0-36.90000001-26.4-68.5-61.3-68.5l-150.2 0c-1.5 0-3 0.1-4.5 0.3-10.2-38.7-45.5-67.3-87.5-67.3-50 0-90.5 40.5-90.5 90.5s40.5 90.5 90.5 90.5c42 0 77.3-28.6 87.5-67.39999999 1.4 0.3 2.9 0.4 4.5 0.39999999L577.7 263.6c6.8 0 14.3 8.9 14.3 21.49999999l0 427.00000001c0 12.7-7.40000001 21.5-14.30000001 21.5l-150.19999999 0c-1.5 0-3 0.2-4.5 0.4-10.2-38.8-45.5-67.3-87.5-67.3-50 0-90.5 40.5-90.5 90.4 0 49.9 40.5 90.6 90.5 90.59999999 42 0 77.3-28.6 87.5-67.39999999 1.4 0.2 2.9 0.4 4.49999999 0.4L577.7 780.7c34.80000001 0 61.3-31.6 61.3-68.50000001L639 510.3l79.1 0c10.4 38.5 45.49999999 67 87.4 67 50 0 90.5-40.5 90.5-90.5s-40.5-90.5-90.5-90.5c-41.79999999 0-77.00000001 28.4-87.4 67L639 463.30000001z" fill="currentColor" p-id="1776"></path></svg>';
  const right = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169667709" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="3037" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M385 560.69999999L385 738.9c0 36.90000001 26.4 68.5 61.3 68.5l150.2 0c1.5 0 3-0.1 4.5-0.3 10.2 38.7 45.5 67.3 87.5 67.3 50 0 90.5-40.5 90.5-90.5s-40.5-90.5-90.5-90.5c-42 0-77.3 28.6-87.5 67.39999999-1.4-0.3-2.9-0.4-4.5-0.39999999L446.3 760.4c-6.8 0-14.3-8.9-14.3-21.49999999l0-427.00000001c0-12.7 7.40000001-21.5 14.30000001-21.5l150.19999999 0c1.5 0 3-0.2 4.5-0.4 10.2 38.8 45.5 67.3 87.5 67.3 50 0 90.5-40.5 90.5-90.4 0-49.9-40.5-90.6-90.5-90.59999999-42 0-77.3 28.6-87.5 67.39999999-1.4-0.2-2.9-0.4-4.49999999-0.4L446.3 243.3c-34.80000001 0-61.3 31.6-61.3 68.50000001L385 513.7l-79.1 0c-10.4-38.5-45.49999999-67-87.4-67-50 0-90.5 40.5-90.5 90.5s40.5 90.5 90.5 90.5c41.79999999 0 77.00000001-28.4 87.4-67L385 560.69999999z" fill="currentColor" p-id="3038"></path></svg>';
  const full = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169402629" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2170" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M639.328 416c8.032 0 16.096-3.008 22.304-9.056l202.624-197.184-0.8 143.808c-0.096 17.696 14.144 32.096 31.808 32.192 0.064 0 0.128 0 0.192 0 17.6 0 31.904-14.208 32-31.808l1.248-222.208c0-0.672-0.352-1.248-0.384-1.92 0.032-0.512 0.288-0.896 0.288-1.408 0.032-17.664-14.272-32-31.968-32.032L671.552 96l-0.032 0c-17.664 0-31.968 14.304-32 31.968C639.488 145.632 653.824 160 671.488 160l151.872 0.224-206.368 200.8c-12.672 12.32-12.928 32.608-0.64 45.248C622.656 412.736 630.976 416 639.328 416z" p-id="2171"></path><path d="M896.032 639.552 896.032 639.552c-17.696 0-32 14.304-32.032 31.968l-0.224 151.872-200.832-206.4c-12.32-12.64-32.576-12.96-45.248-0.64-12.672 12.352-12.928 32.608-0.64 45.248l197.184 202.624-143.808-0.8c-0.064 0-0.128 0-0.192 0-17.6 0-31.904 14.208-32 31.808-0.096 17.696 14.144 32.096 31.808 32.192l222.24 1.248c0.064 0 0.128 0 0.192 0 0.64 0 1.12-0.32 1.76-0.352 0.512 0.032 0.896 0.288 1.408 0.288l0.032 0c17.664 0 31.968-14.304 32-31.968L928 671.584C928.032 653.952 913.728 639.584 896.032 639.552z" p-id="2172"></path><path d="M209.76 159.744l143.808 0.8c0.064 0 0.128 0 0.192 0 17.6 0 31.904-14.208 32-31.808 0.096-17.696-14.144-32.096-31.808-32.192L131.68 95.328c-0.064 0-0.128 0-0.192 0-0.672 0-1.248 0.352-1.888 0.384-0.448 0-0.8-0.256-1.248-0.256 0 0-0.032 0-0.032 0-17.664 0-31.968 14.304-32 31.968L96 352.448c-0.032 17.664 14.272 32 31.968 32.032 0 0 0.032 0 0.032 0 17.664 0 31.968-14.304 32-31.968l0.224-151.936 200.832 206.4c6.272 6.464 14.624 9.696 22.944 9.696 8.032 0 16.096-3.008 22.304-9.056 12.672-12.32 12.96-32.608 0.64-45.248L209.76 159.744z" p-id="2173"></path><path d="M362.368 617.056l-202.624 197.184 0.8-143.808c0.096-17.696-14.144-32.096-31.808-32.192-0.064 0-0.128 0-0.192 0-17.6 0-31.904 14.208-32 31.808l-1.248 222.24c0 0.704 0.352 1.312 0.384 2.016 0 0.448-0.256 0.832-0.256 1.312-0.032 17.664 14.272 32 31.968 32.032L352.448 928c0 0 0.032 0 0.032 0 17.664 0 31.968-14.304 32-31.968s-14.272-32-31.968-32.032l-151.936-0.224 206.4-200.832c12.672-12.352 12.96-32.608 0.64-45.248S375.008 604.704 362.368 617.056z" p-id="2174"></path></svg>';
  const living = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169573443" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2883" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M514.133333 488.533333m-106.666666 0a106.666667 106.666667 0 1 0 213.333333 0 106.666667 106.666667 0 1 0-213.333333 0Z" fill="currentColor" p-id="2884"></path><path d="M512 64C264.533333 64 64 264.533333 64 512c0 236.8 183.466667 428.8 416 445.866667v-134.4c-53.333333-59.733333-200.533333-230.4-200.533333-334.933334 0-130.133333 104.533333-234.666667 234.666666-234.666666s234.666667 104.533333 234.666667 234.666666c0 61.866667-49.066667 153.6-145.066667 270.933334l-59.733333 68.266666V960C776.533333 942.933333 960 748.8 960 512c0-247.466667-200.533333-448-448-448z" fill="currentColor" p-id="2885"></path></svg>';
  const zoomin = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169419447" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2480" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M863.328 482.56l-317.344-1.12L545.984 162.816c0-17.664-14.336-32-32-32s-32 14.336-32 32l0 318.4L159.616 480.064c-0.032 0-0.064 0-0.096 0-17.632 0-31.936 14.24-32 31.904C127.424 529.632 141.728 544 159.392 544.064l322.592 1.152 0 319.168c0 17.696 14.336 32 32 32s32-14.304 32-32l0-318.944 317.088 1.12c0.064 0 0.096 0 0.128 0 17.632 0 31.936-14.24 32-31.904C895.264 496.992 880.96 482.624 863.328 482.56z" p-id="2481"></path></svg>';
  const zoomout = '<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg t="1750169426515" class="icon" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="2730" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200"><path d="M863.744 544 163.424 544c-17.664 0-32-14.336-32-32s14.336-32 32-32l700.32 0c17.696 0 32 14.336 32 32S881.44 544 863.744 544z" p-id="2731"></path></svg>';
  const map = {
    side,
    left,
    right,
    full,
    living,
    zoomin,
    zoomout
  };
  const createButton = (id, name) => {
    const button = document.createElement("span");
    button.id = id;
    button.innerHTML = map[name];
    return button;
  };
  function createToolBarRBContainer(mind) {
    const toolBarRBContainer = document.createElement("div");
    const fc = createButton("fullscreen", "full");
    const gc = createButton("toCenter", "living");
    const zo = createButton("zoomout", "zoomout");
    const zi = createButton("zoomin", "zoomin");
    toolBarRBContainer.appendChild(fc);
    toolBarRBContainer.appendChild(gc);
    toolBarRBContainer.appendChild(zo);
    toolBarRBContainer.appendChild(zi);
    toolBarRBContainer.className = "mind-elixir-toolbar rb";
    let fullscreenChangeData = null;
    const recordCurrentState = () => {
      const containerRect = mind.container.getBoundingClientRect();
      const currentTransform = getTranslate(mind.map.style.transform);
      const containerCenterX = containerRect.width / 2;
      const containerCenterY = containerRect.height / 2;
      const mapCenterX = (containerCenterX - currentTransform.x) / mind.scaleVal;
      const mapCenterY = (containerCenterY - currentTransform.y) / mind.scaleVal;
      fullscreenChangeData = {
        containerRect,
        currentTransform,
        mapCenterX,
        mapCenterY
      };
    };
    const handleFullscreenChange = () => {
      if (fullscreenChangeData) {
        const newContainerRect = mind.container.getBoundingClientRect();
        const newContainerCenterX = newContainerRect.width / 2;
        const newContainerCenterY = newContainerRect.height / 2;
        const newTransformX = newContainerCenterX - fullscreenChangeData.mapCenterX * mind.scaleVal;
        const newTransformY = newContainerCenterY - fullscreenChangeData.mapCenterY * mind.scaleVal;
        const dx = newTransformX - fullscreenChangeData.currentTransform.x;
        const dy = newTransformY - fullscreenChangeData.currentTransform.y;
        mind.move(dx, dy);
      }
    };
    mind.el.addEventListener("fullscreenchange", handleFullscreenChange);
    fc.onclick = () => {
      recordCurrentState();
      if (document.fullscreenElement !== mind.el) {
        mind.el.requestFullscreen();
      } else {
        document.exitFullscreen();
      }
    };
    gc.onclick = () => {
      mind.toCenter();
    };
    zo.onclick = () => {
      mind.scale(mind.scaleVal - mind.scaleSensitivity);
    };
    zi.onclick = () => {
      mind.scale(mind.scaleVal + mind.scaleSensitivity);
    };
    return toolBarRBContainer;
  }
  function createToolBarLTContainer(mind) {
    const toolBarLTContainer = document.createElement("div");
    const l = createButton("tbltl", "left");
    const r = createButton("tbltr", "right");
    const s = createButton("tblts", "side");
    toolBarLTContainer.appendChild(l);
    toolBarLTContainer.appendChild(r);
    toolBarLTContainer.appendChild(s);
    toolBarLTContainer.className = "mind-elixir-toolbar lt";
    l.onclick = () => {
      mind.initLeft();
    };
    r.onclick = () => {
      mind.initRight();
    };
    s.onclick = () => {
      mind.initSide();
    };
    return toolBarLTContainer;
  }
  function toolBar(mind) {
    mind.container.append(createToolBarRBContainer(mind));
    mind.container.append(createToolBarLTContainer(mind));
  }
  class EventTarget {
    _listeners = /* @__PURE__ */ new Map();
    addEventListener(event, cb) {
      const set = this._listeners.get(event) ?? /* @__PURE__ */ new Set();
      this._listeners.set(event, set);
      set.add(cb);
      return this;
    }
    removeEventListener(event, cb) {
      this._listeners.get(event)?.delete(cb);
      return this;
    }
    dispatchEvent(event, ...data) {
      let ok = true;
      for (const cb of this._listeners.get(event) ?? []) {
        ok = cb(...data) !== false && ok;
      }
      return ok;
    }
    unbindAllListeners() {
      this._listeners.clear();
    }
    // Let's also support on, off and emit like node
    on = this.addEventListener;
    off = this.removeEventListener;
    emit = this.dispatchEvent;
  }
  const unitify = (val, unit = "px") => {
    return typeof val === "number" ? val + unit : val;
  };
  const css = ({ style }, attr, val) => {
    if (typeof attr === "object") {
      for (const [key, value] of Object.entries(attr)) {
        if (value !== void 0) {
          style[key] = unitify(value);
        }
      }
    } else if (val !== void 0) {
      style[attr] = unitify(val);
    }
  };
  const domRect = (x = 0, y = 0, width = 0, height = 0) => {
    const rect = { x, y, width, height, top: y, left: x, right: x + width, bottom: y + height };
    const toJSON = () => JSON.stringify(rect);
    return { ...rect, toJSON };
  };
  const frames = (fn) => {
    let previousArgs;
    let frameId = -1;
    let lock = false;
    return {
      next: (...args) => {
        previousArgs = args;
        if (!lock) {
          lock = true;
          frameId = requestAnimationFrame(() => {
            fn(...previousArgs);
            lock = false;
          });
        }
      },
      cancel: () => {
        cancelAnimationFrame(frameId);
        lock = false;
      }
    };
  };
  const intersects = (a, b, mode = "touch") => {
    switch (mode) {
      case "center": {
        const bxc = b.left + b.width / 2;
        const byc = b.top + b.height / 2;
        return bxc >= a.left && bxc <= a.right && byc >= a.top && byc <= a.bottom;
      }
      case "cover": {
        return b.left >= a.left && b.top >= a.top && b.right <= a.right && b.bottom <= a.bottom;
      }
      case "touch": {
        return a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
      }
    }
  };
  const isTouchDevice = () => matchMedia("(hover: none), (pointer: coarse)").matches;
  const isSafariBrowser = () => "safari" in window;
  const arrayify = (value) => Array.isArray(value) ? value : [value];
  const eventListener = (method) => (items, events, fn, options = {}) => {
    if (items instanceof HTMLCollection || items instanceof NodeList) {
      items = Array.from(items);
    }
    events = arrayify(events);
    items = arrayify(items);
    for (const el of items) {
      if (el) {
        for (const ev of events) {
          el[method](ev, fn, { capture: false, ...options });
        }
      }
    }
  };
  const on = eventListener("addEventListener");
  const off = eventListener("removeEventListener");
  const simplifyEvent = (evt) => {
    const { clientX, clientY, target } = evt.touches?.[0] ?? evt;
    return { x: clientX, y: clientY, target };
  };
  const selectAll = (selector, doc = document) => arrayify(selector).map((item) => typeof item === "string" ? Array.from(doc.querySelectorAll(item)) : item instanceof Element ? item : null).flat().filter(Boolean);
  const matchesTrigger = (event, triggers) => triggers.some((trigger) => {
    if (typeof trigger === "number") {
      return event.button === trigger;
    }
    if (typeof trigger === "object") {
      if (trigger.button !== event.button) {
        return false;
      }
      return trigger.modifiers.every((modifier) => {
        switch (modifier) {
          case "alt":
            return event.altKey;
          case "ctrl":
            return event.ctrlKey || event.metaKey;
          case "shift":
            return event.shiftKey;
        }
      });
    }
    return false;
  });
  const { abs, max, min, ceil } = Math;
  const makeSelectionStore = (stored = []) => ({
    stored,
    selected: [],
    touched: [],
    changed: { added: [], removed: [] }
  });
  class SelectionArea extends EventTarget {
    static version = "mind-elixir-fork";
    // Options
    _options;
    // Selection store
    _selection = makeSelectionStore();
    // Area element and clipping element
    _area;
    _clippingElement;
    // Target container (element) and boundary (cached)
    _targetElement;
    _targetBoundary;
    _targetBoundaryScrolled = true;
    _targetRect;
    _selectables = [];
    _latestElement;
    // Dynamically constructed area rect
    _areaLocation = { y1: 0, x2: 0, y2: 0, x1: 0 };
    _areaRect = domRect();
    // If a single click is being performed, it's a single-click until the user dragged the mouse
    _singleClick = true;
    _frame;
    // Required data for scrolling
    _scrollAvailable = true;
    _scrollingActive = false;
    _scrollSpeed = { x: 0, y: 0 };
    _scrollDelta = { x: 0, y: 0 };
    constructor(opt) {
      super();
      this._options = {
        selectionAreaClass: "selection-area",
        selectionContainerClass: void 0,
        selectables: [],
        document: window.document,
        startAreas: ["html"],
        boundaries: ["html"],
        container: "body",
        mindElixirInstance: void 0,
        // 添加默认值
        ...opt,
        behaviour: {
          overlap: "invert",
          intersect: "touch",
          triggers: [0],
          ...opt.behaviour,
          startThreshold: opt.behaviour?.startThreshold ? typeof opt.behaviour.startThreshold === "number" ? opt.behaviour.startThreshold : { x: 10, y: 10, ...opt.behaviour.startThreshold } : { x: 10, y: 10 },
          scrolling: {
            speedDivider: 10,
            ...opt.behaviour?.scrolling,
            startScrollMargins: {
              x: 0,
              y: 0,
              ...opt.behaviour?.scrolling?.startScrollMargins
            }
          }
        },
        features: {
          range: true,
          touch: true,
          deselectOnBlur: false,
          ...opt.features,
          singleTap: {
            allow: true,
            intersect: "native",
            ...opt.features?.singleTap
          }
        }
      };
      for (const key of Object.getOwnPropertyNames(Object.getPrototypeOf(this))) {
        if (typeof this[key] === "function") {
          this[key] = this[key].bind(this);
        }
      }
      const { document: document2, selectionAreaClass, selectionContainerClass } = this._options;
      this._area = document2.createElement("div");
      this._clippingElement = document2.createElement("div");
      this._clippingElement.appendChild(this._area);
      this._area.classList.add(selectionAreaClass);
      if (selectionContainerClass) {
        this._clippingElement.classList.add(selectionContainerClass);
      }
      css(this._area, {
        willChange: "top, left, bottom, right, width, height",
        top: 0,
        left: 0,
        position: "fixed"
      });
      css(this._clippingElement, {
        overflow: "hidden",
        position: "fixed",
        transform: "translate3d(0, 0, 0)",
        // https://stackoverflow.com/a/38268846
        pointerEvents: "none",
        zIndex: "1"
      });
      this._frame = frames((evt) => {
        this._recalculateSelectionAreaRect();
        this._updateElementSelection();
        this._emitEvent("move", evt);
        this._redrawSelectionArea();
      });
      this.enable();
    }
    _toggleStartEvents(activate = true) {
      const { document: document2 } = this._options;
      const fn = activate ? on : off;
      fn(document2, "pointerdown", this._onTapStart);
    }
    _onTapStart(evt, silent = false) {
      const { x, y, target } = simplifyEvent(evt);
      const { document: document2, startAreas, boundaries, behaviour, features } = this._options;
      const targetBoundingClientRect = target.getBoundingClientRect();
      if (!matchesTrigger(evt, behaviour.triggers)) {
        return;
      }
      const resolvedStartAreas = selectAll(startAreas, document2);
      const resolvedBoundaries = selectAll(boundaries, document2);
      this._targetElement = resolvedBoundaries.find((el) => intersects(el.getBoundingClientRect(), targetBoundingClientRect));
      const evtPath = evt.composedPath();
      const targetStartArea = resolvedStartAreas.find((el) => evtPath.includes(el));
      this._targetBoundary = resolvedBoundaries.find((el) => evtPath.includes(el));
      if (!this._targetElement || !targetStartArea || !this._targetBoundary) {
        return;
      }
      if (!silent && this._emitEvent("beforestart", evt) === false) {
        return;
      }
      this._areaLocation = { x1: x, y1: y, x2: 0, y2: 0 };
      const scrollElement = document2.scrollingElement ?? document2.body;
      this._scrollDelta = { x: scrollElement.scrollLeft, y: scrollElement.scrollTop };
      this._singleClick = true;
      this.clearSelection(false, true);
      on(document2, ["pointermove"], this._delayedTapMove, { passive: false });
      on(document2, ["pointerup", "pointercancel"], this._onTapStop);
      on(document2, "scroll", this._onScroll);
      if (features.deselectOnBlur) {
        this._targetBoundaryScrolled = false;
        on(this._targetBoundary, "scroll", this._onStartAreaScroll);
      }
    }
    _onSingleTap(evt) {
      const {
        singleTap: { intersect },
        range
      } = this._options.features;
      const e = simplifyEvent(evt);
      let target;
      if (intersect === "native") {
        target = e.target;
      } else if (intersect === "touch") {
        this.resolveSelectables();
        const { x, y } = e;
        target = this._selectables.find((v) => {
          const { right: right2, left: left2, top, bottom } = v.getBoundingClientRect();
          return x < right2 && x > left2 && y < bottom && y > top;
        });
      }
      if (!target) {
        return;
      }
      this.resolveSelectables();
      while (!this._selectables.includes(target)) {
        if (target.parentElement) {
          target = target.parentElement;
        } else {
          if (!this._targetBoundaryScrolled) {
            this.clearSelection();
          }
          return;
        }
      }
      const { stored } = this._selection;
      this._emitEvent("start", evt);
      if (evt.shiftKey && range && this._latestElement) {
        const reference = this._latestElement;
        const [preceding, following] = reference.compareDocumentPosition(target) & 4 ? [target, reference] : [reference, target];
        const rangeItems = [
          ...this._selectables.filter((el) => el.compareDocumentPosition(preceding) & 4 && el.compareDocumentPosition(following) & 2),
          preceding,
          following
        ];
        this.select(rangeItems);
        this._latestElement = reference;
      } else if (stored.includes(target) && (stored.length === 1 || evt.ctrlKey || stored.every((v) => this._selection.stored.includes(v)))) {
        this.deselect(target);
      } else {
        this.select(target);
        this._latestElement = target;
      }
    }
    _delayedTapMove(evt) {
      const {
        container,
        document: document2,
        behaviour: { startThreshold }
      } = this._options;
      const { x1, y1 } = this._areaLocation;
      const { x, y } = simplifyEvent(evt);
      if (
        // Single number for both coordinates
        typeof startThreshold === "number" && abs(x + y - (x1 + y1)) >= startThreshold || // Different x and y threshold
        typeof startThreshold === "object" && abs(x - x1) >= startThreshold.x || abs(y - y1) >= startThreshold.y
      ) {
        off(document2, ["pointermove"], this._delayedTapMove, { passive: false });
        if (this._emitEvent("beforedrag", evt) === false) {
          off(document2, ["pointerup", "pointercancel"], this._onTapStop);
          return;
        }
        on(document2, ["pointermove"], this._onTapMove, { passive: false });
        css(this._area, "display", "block");
        selectAll(container, document2)[0].appendChild(this._clippingElement);
        this.resolveSelectables();
        this._singleClick = false;
        this._targetRect = this._targetElement.getBoundingClientRect();
        this._scrollAvailable = this._targetElement.scrollHeight !== this._targetElement.clientHeight || this._targetElement.scrollWidth !== this._targetElement.clientWidth;
        if (this._scrollAvailable) {
          this._selectables = this._selectables.filter((s) => this._targetElement.contains(s));
        }
        this._setupSelectionArea();
        this._emitEvent("start", evt);
        this._onTapMove(evt);
      }
      this._handleMoveEvent(evt);
    }
    _setupSelectionArea() {
      const { _clippingElement, _targetElement, _area } = this;
      const tr = this._targetRect = _targetElement.getBoundingClientRect();
      if (this._scrollAvailable) {
        css(_clippingElement, {
          top: tr.top,
          left: tr.left,
          width: tr.width,
          height: tr.height
        });
        css(_area, {
          marginTop: -tr.top,
          marginLeft: -tr.left
        });
      } else {
        css(_clippingElement, {
          top: 0,
          left: 0,
          width: "100%",
          height: "100%"
        });
        css(_area, {
          marginTop: 0,
          marginLeft: 0
        });
      }
    }
    _onTapMove(evt) {
      const { _scrollSpeed, _areaLocation, _options, _frame } = this;
      const { speedDivider } = _options.behaviour.scrolling;
      const { x, y } = simplifyEvent(evt);
      _areaLocation.x2 = x;
      _areaLocation.y2 = y;
      if (this._scrollAvailable && !this._scrollingActive && (_scrollSpeed.y || _scrollSpeed.x)) {
        this._scrollingActive = true;
        const scroll = () => {
          if (!_scrollSpeed.x && !_scrollSpeed.y) {
            this._scrollingActive = false;
            return;
          }
          const mindElixirInstance = this._options.mindElixirInstance;
          if (mindElixirInstance && mindElixirInstance.move) {
            const dx = _scrollSpeed.x ? ceil(_scrollSpeed.x / speedDivider) : 0;
            const dy = _scrollSpeed.y ? ceil(_scrollSpeed.y / speedDivider) : 0;
            if (dx || dy) {
              mindElixirInstance.move(-dx, -dy);
              _areaLocation.x1 -= dx;
              _areaLocation.y1 -= dy;
            }
          }
          _frame.next(evt);
          requestAnimationFrame(scroll);
        };
        requestAnimationFrame(scroll);
      } else {
        _frame.next(evt);
      }
      this._handleMoveEvent(evt);
    }
    _handleMoveEvent(evt) {
      const { features } = this._options;
      if (features.touch && isTouchDevice() || this._scrollAvailable && isSafariBrowser()) {
        evt.preventDefault();
      }
    }
    _onScroll() {
      const {
        _scrollDelta,
        _options: { document: document2 }
      } = this;
      const { scrollTop, scrollLeft } = document2.scrollingElement ?? document2.body;
      this._areaLocation.x1 += _scrollDelta.x - scrollLeft;
      this._areaLocation.y1 += _scrollDelta.y - scrollTop;
      _scrollDelta.x = scrollLeft;
      _scrollDelta.y = scrollTop;
      this._setupSelectionArea();
      this._frame.next(null);
    }
    _onStartAreaScroll() {
      this._targetBoundaryScrolled = true;
      off(this._targetElement, "scroll", this._onStartAreaScroll);
    }
    _recalculateSelectionAreaRect() {
      const { _scrollSpeed, _areaLocation, _targetElement, _options } = this;
      const _targetRect = this._targetRect;
      const { x1, y1 } = _areaLocation;
      let { x2, y2 } = _areaLocation;
      const {
        behaviour: {
          scrolling: { startScrollMargins }
        }
      } = _options;
      if (x2 < _targetRect.left + startScrollMargins.x) {
        _scrollSpeed.x = -abs(_targetRect.left - x2 + startScrollMargins.x);
        x2 = x2 < _targetRect.left ? _targetRect.left : x2;
      } else if (x2 > _targetRect.right - startScrollMargins.x) {
        _scrollSpeed.x = abs(_targetRect.left + _targetRect.width - x2 - startScrollMargins.x);
        x2 = x2 > _targetRect.right ? _targetRect.right : x2;
      } else {
        _scrollSpeed.x = 0;
      }
      if (y2 < _targetRect.top + startScrollMargins.y) {
        _scrollSpeed.y = -abs(_targetRect.top - y2 + startScrollMargins.y);
        y2 = y2 < _targetRect.top ? _targetRect.top : y2;
      } else if (y2 > _targetRect.bottom - startScrollMargins.y) {
        _scrollSpeed.y = abs(_targetRect.top + _targetRect.height - y2 - startScrollMargins.y);
        y2 = y2 > _targetRect.bottom ? _targetRect.bottom : y2;
      } else {
        _scrollSpeed.y = 0;
      }
      const x3 = min(x1, x2);
      const y3 = min(y1, y2);
      const x4 = max(x1, x2);
      const y4 = max(y1, y2);
      this._areaRect = domRect(x3, y3, x4 - x3, y4 - y3);
    }
    _redrawSelectionArea() {
      const { x, y, width, height } = this._areaRect;
      const { style } = this._area;
      style.left = `${x}px`;
      style.top = `${y}px`;
      style.width = `${width}px`;
      style.height = `${height}px`;
    }
    _onTapStop(evt, silent) {
      const { document: document2, features } = this._options;
      const { _singleClick } = this;
      off(this._targetElement, "scroll", this._onStartAreaScroll);
      off(document2, ["pointermove"], this._delayedTapMove);
      off(document2, ["pointermove"], this._onTapMove);
      off(document2, ["pointerup", "pointercancel"], this._onTapStop);
      off(document2, "scroll", this._onScroll);
      this._keepSelection();
      if (evt && _singleClick && features.singleTap.allow) {
        this._onSingleTap(evt);
      } else if (!_singleClick && !silent) {
        this._updateElementSelection();
        this._emitEvent("stop", evt);
      }
      this._scrollSpeed.x = 0;
      this._scrollSpeed.y = 0;
      this._clippingElement.remove();
      this._frame?.cancel();
      css(this._area, "display", "none");
    }
    _updateElementSelection() {
      const { _selectables, _options, _selection, _areaRect } = this;
      const { stored, selected, touched } = _selection;
      const { intersect, overlap } = _options.behaviour;
      const invert = overlap === "invert";
      const newlyTouched = [];
      const added = [];
      const removed = [];
      for (let i = 0; i < _selectables.length; i++) {
        const node = _selectables[i];
        if (intersects(_areaRect, node.getBoundingClientRect(), intersect)) {
          if (!selected.includes(node)) {
            if (invert && stored.includes(node)) {
              removed.push(node);
              continue;
            } else {
              added.push(node);
            }
          } else if (stored.includes(node) && !touched.includes(node)) {
            touched.push(node);
          }
          newlyTouched.push(node);
        }
      }
      if (invert) {
        added.push(...stored.filter((v) => !selected.includes(v)));
      }
      const keep = overlap === "keep";
      for (let i = 0; i < selected.length; i++) {
        const node = selected[i];
        if (!newlyTouched.includes(node) && !// Check if the user wants to keep previously selected elements, e.g.,
        // not make them part of the current selection as soon as they're touched.
        (keep && stored.includes(node))) {
          removed.push(node);
        }
      }
      _selection.selected = newlyTouched;
      _selection.changed = { added, removed };
      this._latestElement = void 0;
    }
    _emitEvent(name, evt) {
      return this.emit(name, {
        event: evt,
        store: this._selection,
        selection: this
      });
    }
    _keepSelection() {
      const { _options, _selection } = this;
      const { selected, changed, touched, stored } = _selection;
      const addedElements = selected.filter((el) => !stored.includes(el));
      switch (_options.behaviour.overlap) {
        case "drop": {
          _selection.stored = [
            ...addedElements,
            ...stored.filter((el) => !touched.includes(el))
            // Elements not touched
          ];
          break;
        }
        case "invert": {
          _selection.stored = [
            ...addedElements,
            ...stored.filter((el) => !changed.removed.includes(el))
            // Elements not removed from selection
          ];
          break;
        }
        case "keep": {
          _selection.stored = [
            ...stored,
            ...selected.filter((el) => !stored.includes(el))
            // Newly added
          ];
          break;
        }
      }
    }
    /**
     * Manually triggers the start of a selection
     * @param evt A PointerEvent-like object
     * @param silent If beforestart should be fired
     */
    trigger(evt, silent = true) {
      this._onTapStart(evt, silent);
    }
    /**
     * Can be used if during a selection elements have been added
     * Will update everything that can be selected
     */
    resolveSelectables() {
      this._selectables = selectAll(this._options.selectables, this._options.document);
    }
    /**
     * Same as deselecting, but for all elements currently selected
     * @param includeStored If the store should also get cleared
     * @param quiet If move / stop events should be fired
     */
    clearSelection(includeStored = true, quiet = false) {
      const { selected, stored, changed } = this._selection;
      changed.added = [];
      changed.removed.push(...selected, ...includeStored ? stored : []);
      if (!quiet) {
        this._emitEvent("move", null);
        this._emitEvent("stop", null);
      }
      this._selection = makeSelectionStore(includeStored ? [] : stored);
    }
    /**
     * @returns {Array} Selected elements
     */
    getSelection() {
      return this._selection.stored;
    }
    /**
     * @returns {HTMLElement} The selection area element
     */
    getSelectionArea() {
      return this._area;
    }
    /**
     * @returns {Element[]} Available selectable elements for current selection
     */
    getSelectables() {
      return this._selectables;
    }
    /**
     * Set the location of the selection area
     * @param location A partial AreaLocation object
     */
    setAreaLocation(location) {
      Object.assign(this._areaLocation, location);
      this._redrawSelectionArea();
    }
    /**
     * @returns {AreaLocation} The current location of the selection area
     */
    getAreaLocation() {
      return this._areaLocation;
    }
    /**
     * Cancel the current selection process, pass true to fire a stop event after cancel
     * @param keepEvent If a stop event should be fired
     */
    cancel(keepEvent = false) {
      this._onTapStop(null, !keepEvent);
    }
    /**
     * Unbinds all events and removes the area-element.
     */
    destroy() {
      this.cancel();
      this.disable();
      this._clippingElement.remove();
      super.unbindAllListeners();
    }
    /**
     * Enable selecting elements
     */
    enable = this._toggleStartEvents;
    /**
     * Disable selecting elements
     */
    disable = this._toggleStartEvents.bind(this, false);
    /**
     * Adds elements to the selection
     * @param query CSS Query, can be an array of queries
     * @param quiet If this should not trigger the move event
     */
    select(query, quiet = false) {
      const { changed, selected, stored } = this._selection;
      const elements = selectAll(query, this._options.document).filter((el) => !selected.includes(el) && !stored.includes(el));
      stored.push(...elements);
      selected.push(...elements);
      changed.added.push(...elements);
      changed.removed = [];
      this._latestElement = void 0;
      if (!quiet) {
        this._emitEvent("move", null);
        this._emitEvent("stop", null);
      }
      return elements;
    }
    /**
     * Removes a particular element from the selection
     * @param query CSS Query, can be an array of queries
     * @param quiet If this should not trigger the move event
     */
    deselect(query, quiet = false) {
      const { selected, stored, changed } = this._selection;
      const elements = selectAll(query, this._options.document).filter((el) => selected.includes(el) || stored.includes(el));
      this._selection.stored = stored.filter((el) => !elements.includes(el));
      this._selection.selected = selected.filter((el) => !elements.includes(el));
      this._selection.changed.added = [];
      this._selection.changed.removed.push(...elements.filter((el) => !changed.removed.includes(el)));
      this._latestElement = void 0;
      if (!quiet) {
        this._emitEvent("move", null);
        this._emitEvent("stop", null);
      }
    }
  }
  function selection(mei) {
    const triggers = mei.mouseSelectionButton === 2 ? [2] : [0];
    const selection2 = new SelectionArea({
      selectables: [".map-container me-tpc"],
      boundaries: [mei.container],
      container: mei.selectionContainer,
      mindElixirInstance: mei,
      // 传递 MindElixir 实例
      features: {
        touch: false,
        singleTap: {
          allow: false
        }
      },
      behaviour: {
        triggers,
        // Scroll configuration.
        scrolling: {
          // On scrollable areas the number on px per frame is devided by this amount.
          // Default is 10 to provide a enjoyable scroll experience.
          speedDivider: 10,
          startScrollMargins: { x: 50, y: 50 }
        }
      }
    }).on("beforestart", ({ event }) => {
      if (!mei.editable) return false;
      if (mei.spacePressed) return false;
      if (mei.ptState !== 5) return false;
      const target = event.target;
      if (target.id === "input-box") return false;
      if (target.className === "circle") return false;
      if (target.className !== "map-container") {
        return false;
      }
      if (!event.ctrlKey && !event.metaKey) {
        mei.clearSelection();
      }
      const selectionAreaElement = selection2.getSelectionArea();
      selectionAreaElement.style.background = "#4f90f22d";
      selectionAreaElement.style.border = "1px solid #4f90f2";
      selectionAreaElement.style.borderRadius = "3px";
      if (selectionAreaElement.parentElement) {
        selectionAreaElement.parentElement.style.zIndex = "9999";
      }
      return true;
    }).on(
      "move",
      ({
        store: {
          changed: { added, removed }
        }
      }) => {
        if (added.length > 0 || removed.length > 0) ;
        if (added.length > 0) {
          const newNodes = added.filter((el) => !mei.currentNodes?.includes(el));
          if (newNodes.length > 0) {
            for (const el of newNodes) {
              el.className = "selected";
            }
            mei.currentNodes = [...mei.currentNodes || [], ...newNodes];
            mei.bus.fire(
              "selectNodes",
              newNodes.map((el) => el.nodeObj)
            );
          }
        }
        if (removed.length > 0) {
          const removedNodes = removed.filter((el) => mei.currentNodes?.includes(el));
          if (removedNodes.length > 0) {
            for (const el of removedNodes) {
              el.classList.remove("selected");
            }
            mei.currentNodes = (mei.currentNodes || []).filter((el) => !removedNodes.includes(el));
            mei.bus.fire(
              "unselectNodes",
              removedNodes.map((el) => el.nodeObj)
            );
          }
        }
      }
    );
    mei.selection = selection2;
  }
  const roundedVertical = function(x1, y1, x2, y2, radius = 8) {
    if (x1 === x2) return `M ${x1} ${y1} V ${y2}`;
    const midY = (y1 + y2) / 2;
    const dir = x2 > x1 ? 1 : -1;
    const r = Math.min(radius, Math.abs(x2 - x1) / 2, Math.abs(midY - y1), Math.abs(y2 - midY));
    return `M ${x1} ${y1} V ${midY - r} Q ${x1} ${midY} ${x1 + dir * r} ${midY} H ${x2 - dir * r} Q ${x2} ${midY} ${x2} ${midY + r} V ${y2}`;
  };
  function main({ pT, pL, pW, pH, cT, cL, cW, cH, direction, containerHeight, containerWidth }) {
    if (direction === DirectionClass.DOWN) {
      const x12 = pL + pW / 2;
      const x22 = cL + cW / 2;
      const y12 = pT + pH;
      const y22 = cT;
      return roundedVertical(x12, y12, x22, y22);
    }
    let x1 = pL + pW / 2;
    const y1 = pT + pH / 2;
    let x2;
    if (direction === DirectionClass.LHS) {
      x2 = cL + cW;
    } else {
      x2 = cL;
    }
    const y2 = cT + cH / 2;
    const pct = Math.abs(y2 - y1) / containerHeight;
    const offset = (1 - pct) * 0.25 * (pW / 2);
    if (direction === DirectionClass.LHS) {
      x1 = x1 - pW / 10 - offset;
    } else {
      x1 = x1 + pW / 10 + offset;
    }
    return `M ${x1} ${y1} Q ${x1} ${y2} ${x2} ${y2}`;
  }
  function sub({ pT, pL, pW, pH, cT, cL, cW, cH, direction, isFirst }) {
    if (direction === DirectionClass.DOWN) {
      const x12 = pL + pW / 2;
      const y12 = pT + pH;
      const x22 = cL + cW / 2;
      const y22 = cT;
      return roundedVertical(x12, y12, x22, y22);
    }
    const GAP = parseInt(this.container.style.getPropertyValue("--node-gap-x"));
    let y1 = 0;
    let end = 0;
    if (isFirst) {
      y1 = pT + pH / 2;
    } else {
      y1 = pT + pH;
    }
    const y2 = cT + cH;
    let x1 = 0;
    let x2 = 0;
    let xMid = 0;
    const offset = Math.abs(y1 - y2) / 300 * GAP;
    if (direction === DirectionClass.LHS) {
      xMid = pL;
      x1 = xMid + GAP;
      x2 = xMid - GAP;
      end = cL + GAP;
      return `M ${x1} ${y1} C ${xMid} ${y1} ${xMid + offset} ${y2} ${x2} ${y2} H ${end}`;
    } else {
      xMid = pL + pW;
      x1 = xMid - GAP;
      x2 = xMid + GAP;
      end = cL + cW - GAP;
      return `M ${x1} ${y1} C ${xMid} ${y1} ${xMid - offset} ${y2} ${x2} ${y2} H ${end}`;
    }
  }
  const changeTheme = function(theme, shouldRefresh = true) {
    this.theme = theme;
    this.generateMainBranch = this.theme.generateMainBranch || main;
    this.generateSubBranch = this.theme.generateSubBranch || sub;
    const base = this.theme.type === "dark" ? DARK_THEME : THEME;
    const cssVar = {
      ...base.cssVar,
      ...this.theme.cssVar
    };
    if (this.compact) {
      cssVar["--node-gap-x"] = "15px";
      cssVar["--node-gap-y"] = "2px";
      cssVar["--main-gap-x"] = "30px";
      cssVar["--main-gap-y"] = "6px";
    }
    const keys = Object.keys(cssVar);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      this.container.style.setProperty(key, cssVar[key]);
    }
    shouldRefresh && this.refresh();
  };
  const changeCompact = function(compact) {
    this.compact = compact;
    if (this.theme) {
      this.changeTheme(this.theme);
    }
  };
  const create = function(dom) {
    return {
      dom,
      moved: false,
      // differentiate click and move
      sessionMoved: false,
      // whether the current drag session actually moved
      pointerdown: false,
      lastX: 0,
      lastY: 0,
      handlePointerMove(e) {
        if (this.pointerdown) {
          this.moved = true;
          this.sessionMoved = true;
          const deltaX = e.clientX - this.lastX;
          const deltaY = e.clientY - this.lastY;
          this.lastX = e.clientX;
          this.lastY = e.clientY;
          this.cb && this.cb(deltaX, deltaY);
        }
      },
      handlePointerDown(e) {
        if (e.button !== 0) return;
        this.pointerdown = true;
        this.sessionMoved = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.dom.setPointerCapture(e.pointerId);
      },
      handleClear(e) {
        const isDragEnd = this.pointerdown && this.sessionMoved;
        this.pointerdown = false;
        this.sessionMoved = false;
        if (e.pointerId !== void 0) {
          this.dom.releasePointerCapture(e.pointerId);
        }
        if (isDragEnd) this.onEnd && this.onEnd();
      },
      cb: null,
      onEnd: null,
      init(map2, cb, onEnd) {
        this.cb = cb;
        this.onEnd = onEnd || null;
        this.handleClear = this.handleClear.bind(this);
        this.handlePointerMove = this.handlePointerMove.bind(this);
        this.handlePointerDown = this.handlePointerDown.bind(this);
        this.destroy = on$1([
          { dom: map2, evt: "pointermove", func: this.handlePointerMove },
          { dom: map2, evt: "pointerleave", func: this.handleClear },
          { dom: map2, evt: "pointerup", func: this.handleClear },
          { dom: this.dom, evt: "pointerdown", func: this.handlePointerDown }
        ]);
      },
      destroy: null,
      clear() {
        this.moved = false;
        this.pointerdown = false;
      }
    };
  };
  const LinkPanHelper = {
    create
  };
  const highlightColor = "#4dc4ff";
  function calcBezierMidPoint(p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y) {
    return {
      x: p1x / 8 + p2x * 3 / 8 + p3x * 3 / 8 + p4x / 8,
      y: p1y / 8 + p2y * 3 / 8 + p3y * 3 / 8 + p4y / 8
    };
  }
  function updateArrowLabel(labelEl, x, y) {
    if (!labelEl) return;
    labelEl.dataset.x = x.toString();
    labelEl.dataset.y = y.toString();
    calculatePrecisePosition(labelEl);
  }
  function updateControlLine(line, x1, y1, x2, y2) {
    setAttributes(line, {
      x1: x1 + "",
      y1: y1 + "",
      x2: x2 + "",
      y2: y2 + ""
    });
  }
  function updateArrowPath(arrow2, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, linkItem) {
    const mainPath = `M ${p1x} ${p1y} C ${p2x} ${p2y} ${p3x} ${p3y} ${p4x} ${p4y}`;
    arrow2.line.setAttribute("d", mainPath);
    const style = linkItem.style || {};
    arrow2.line.setAttribute("stroke", style.stroke || "rgb(227, 125, 116)");
    arrow2.line.setAttribute("stroke-width", String(style.strokeWidth || "2"));
    arrow2.line.setAttribute("stroke-dasharray", style.strokeDasharray || "8,2");
    if (style.opacity !== void 0 && style.opacity !== null && style.opacity !== "") {
      arrow2.line.setAttribute("opacity", String(style.opacity));
    } else {
      arrow2.line.removeAttribute("opacity");
    }
    const hotzones = arrow2.querySelectorAll('path[stroke="transparent"]');
    if (hotzones.length > 0) {
      hotzones[0].setAttribute("d", mainPath);
    }
    const arrowPoint = getArrowPoints(p3x, p3y, p4x, p4y);
    if (arrowPoint) {
      const arrowPath1 = `M ${arrowPoint.x1} ${arrowPoint.y1} L ${p4x} ${p4y} L ${arrowPoint.x2} ${arrowPoint.y2}`;
      arrow2.arrow1.setAttribute("d", arrowPath1);
      if (hotzones.length > 1) {
        hotzones[1].setAttribute("d", arrowPath1);
      }
      arrow2.arrow1.setAttribute("stroke", style.stroke || "rgb(227, 125, 116)");
      arrow2.arrow1.setAttribute("stroke-width", String(style.strokeWidth || "2"));
      if (style.opacity !== void 0 && style.opacity !== null && style.opacity !== "") {
        arrow2.arrow1.setAttribute("opacity", String(style.opacity));
      } else {
        arrow2.arrow1.removeAttribute("opacity");
      }
    }
    if (linkItem.bidirectional) {
      const arrowPointStart = getArrowPoints(p2x, p2y, p1x, p1y);
      if (arrowPointStart) {
        const arrowPath2 = `M ${arrowPointStart.x1} ${arrowPointStart.y1} L ${p1x} ${p1y} L ${arrowPointStart.x2} ${arrowPointStart.y2}`;
        arrow2.arrow2.setAttribute("d", arrowPath2);
        if (hotzones.length > 2) {
          hotzones[2].setAttribute("d", arrowPath2);
        }
      }
    } else {
      arrow2.arrow2.setAttribute("d", "");
      if (hotzones.length > 2) {
        hotzones[2].setAttribute("d", "");
      }
    }
    arrow2.arrow2.setAttribute("stroke", style.stroke || "rgb(227, 125, 116)");
    arrow2.arrow2.setAttribute("stroke-width", String(style.strokeWidth || "2"));
    if (style.opacity !== void 0 && style.opacity !== null && style.opacity !== "") {
      arrow2.arrow2.setAttribute("opacity", String(style.opacity));
    } else {
      arrow2.arrow2.removeAttribute("opacity");
    }
    const { x: halfx, y: halfy } = calcBezierMidPoint(p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y);
    if (arrow2.labelEl) {
      updateArrowLabel(arrow2.labelEl, halfx, halfy);
    }
    const div = arrow2.labelEl;
    if (div) {
      div.style.color = style.labelColor || "rgb(235, 95, 82)";
    }
    updateArrowHighlight(arrow2);
  }
  function calcCtrlP(mei, tpc, delta) {
    const { offsetLeft: x, offsetTop: y } = getOffsetLT(mei.nodes, tpc);
    const w = tpc.offsetWidth;
    const h = tpc.offsetHeight;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const ctrlX = cx + delta.x;
    const ctrlY = cy + delta.y;
    return {
      w,
      h,
      cx,
      cy,
      ctrlX,
      ctrlY
    };
  }
  function calcP(data) {
    const halfW = data.w / 2;
    const halfH = data.h / 2;
    const dx = data.ctrlX - data.cx;
    const dy = data.ctrlY - data.cy;
    const len = Math.hypot(dx, dy);
    if (len === 0 || halfW === 0 && halfH === 0) {
      return { x: data.cx, y: data.cy };
    }
    const ux = dx / len;
    const uy = dy / len;
    const t = Math.min(halfW / Math.abs(ux), halfH / Math.abs(uy));
    return { x: data.cx + ux * t, y: data.cy + uy * t };
  }
  const calculateDefaultDeltas = function(mei, from, to) {
    const fromOffset = getOffsetLT(mei.nodes, from);
    const toOffset = getOffsetLT(mei.nodes, to);
    const fromCenterX = fromOffset.offsetLeft + from.offsetWidth / 2;
    const fromCenterY = fromOffset.offsetTop + from.offsetHeight / 2;
    const toCenterX = toOffset.offsetLeft + to.offsetWidth / 2;
    const toCenterY = toOffset.offsetTop + to.offsetHeight / 2;
    const dx = toCenterX - fromCenterX;
    const dy = toCenterY - fromCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const baseOffset = Math.max(50, Math.min(200, distance * 0.3));
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    let delta1, delta2;
    const isCloseDistance = distance < 150;
    if (isCloseDistance) {
      const fromMain = from.closest("me-main");
      const xMul = fromMain ? fromMain.className === "lhs" ? -1 : 1 : dx > 0 ? -1 : 1;
      delta1 = { x: 200 * xMul, y: 0 };
      delta2 = { x: 200 * xMul, y: 0 };
    } else if (absDx > absDy * 1.5) {
      const fromEdgeOffsetX = dx > 0 ? from.offsetWidth / 2 : -from.offsetWidth / 2;
      const toEdgeOffsetX = dx > 0 ? -to.offsetWidth / 2 : to.offsetWidth / 2;
      delta1 = { x: fromEdgeOffsetX + (dx > 0 ? baseOffset : -baseOffset), y: 0 };
      delta2 = { x: toEdgeOffsetX + (dx > 0 ? -baseOffset : baseOffset), y: 0 };
    } else if (absDy > absDx * 1.5) {
      const fromEdgeOffsetY = dy > 0 ? from.offsetHeight / 2 : -from.offsetHeight / 2;
      const toEdgeOffsetY = dy > 0 ? -to.offsetHeight / 2 : to.offsetHeight / 2;
      delta1 = { x: 0, y: fromEdgeOffsetY + (dy > 0 ? baseOffset : -baseOffset) };
      delta2 = { x: 0, y: toEdgeOffsetY + (dy > 0 ? -baseOffset : baseOffset) };
    } else {
      const angle = Math.atan2(dy, dx);
      const fromEdgeOffsetX = from.offsetWidth / 2 * Math.cos(angle);
      const fromEdgeOffsetY = from.offsetHeight / 2 * Math.sin(angle);
      const toEdgeOffsetX = -(to.offsetWidth / 2) * Math.cos(angle);
      const toEdgeOffsetY = -(to.offsetHeight / 2) * Math.sin(angle);
      const offsetX = baseOffset * 0.7 * (dx > 0 ? 1 : -1);
      const offsetY = baseOffset * 0.7 * (dy > 0 ? 1 : -1);
      delta1 = { x: fromEdgeOffsetX + offsetX, y: fromEdgeOffsetY + offsetY };
      delta2 = { x: toEdgeOffsetX - offsetX, y: toEdgeOffsetY - offsetY };
    }
    return {
      delta1: { x: Math.round(delta1.x), y: Math.round(delta1.y) },
      delta2: { x: Math.round(delta2.x), y: Math.round(delta2.y) }
    };
  };
  const drawArrow = function(mei, from, to, obj, isInitPaint) {
    if (!from || !to) {
      return;
    }
    if (!obj.delta1 || !obj.delta2) {
      const defaults = calculateDefaultDeltas(mei, from, to);
      obj.delta1 = defaults.delta1;
      obj.delta2 = defaults.delta2;
    }
    const fromData = calcCtrlP(mei, from, obj.delta1);
    const toData = calcCtrlP(mei, to, obj.delta2);
    const { x: p1x, y: p1y } = calcP(fromData);
    const { ctrlX: p2x, ctrlY: p2y } = fromData;
    const { ctrlX: p3x, ctrlY: p3y } = toData;
    const { x: p4x, y: p4y } = calcP(toData);
    const arrowT = getArrowPoints(p3x, p3y, p4x, p4y);
    if (!arrowT) return;
    const toArrow = `M ${arrowT.x1} ${arrowT.y1} L ${p4x} ${p4y} L ${arrowT.x2} ${arrowT.y2}`;
    let fromArrow = "";
    if (obj.bidirectional) {
      const arrowF = getArrowPoints(p2x, p2y, p1x, p1y);
      if (!arrowF) return;
      fromArrow = `M ${arrowF.x1} ${arrowF.y1} L ${p1x} ${p1y} L ${arrowF.x2} ${arrowF.y2}`;
    }
    const newSvgGroup = createArrowGroup(`M ${p1x} ${p1y} C ${p2x} ${p2y} ${p3x} ${p3y} ${p4x} ${p4y}`, toArrow, fromArrow, obj.style);
    const { x: halfx, y: halfy } = calcBezierMidPoint(p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y);
    const labelColor = obj.style?.labelColor || "rgb(235, 95, 82)";
    const groupId = "a-" + obj.id;
    newSvgGroup.id = groupId;
    const renderedLabel = mei.markdown ? mei.markdown(obj.label, obj) : obj.label;
    const label = createLabel(renderedLabel, halfx, halfy, {
      anchor: "middle",
      color: labelColor,
      dataType: "arrow",
      svgId: groupId
    });
    newSvgGroup.labelEl = label;
    newSvgGroup.arrowObj = obj;
    newSvgGroup.dataset.linkid = obj.id;
    mei.labelContainer.appendChild(label);
    mei.arrowSvg.appendChild(newSvgGroup);
    calculatePrecisePosition(label);
    if (!isInitPaint) {
      mei.arrows.push(obj);
      mei.currentArrow = newSvgGroup;
      showLinkController(mei, obj, fromData, toData);
    }
  };
  const createArrow = function(from, to, options = {}) {
    const arrowObj = {
      id: generateUUID(),
      label: "Custom Link",
      from: from.nodeObj.id,
      to: to.nodeObj.id,
      ...options
    };
    drawArrow(this, from, to, arrowObj);
    this.bus.fire("operation", {
      name: "createArrow",
      obj: arrowObj
    });
  };
  const createArrowFrom = function(arrow2) {
    hideLinkController(this);
    const arrowObj = { ...arrow2, id: generateUUID() };
    drawArrow(this, this.findEle(arrowObj.from), this.findEle(arrowObj.to), arrowObj);
    this.bus.fire("operation", {
      name: "createArrow",
      obj: arrowObj
    });
  };
  const removeArrow = function(linkSvg) {
    let link;
    if (linkSvg) {
      link = linkSvg;
    } else {
      link = this.currentArrow;
    }
    if (!link) return;
    hideLinkController(this);
    const id = link.arrowObj.id;
    this.arrows = this.arrows.filter((arrow2) => arrow2.id !== id);
    link.labelEl?.remove();
    link.remove();
    this.bus.fire("operation", {
      name: "removeArrow",
      obj: {
        id
      }
    });
  };
  const selectArrow = function(link) {
    this.currentArrow = link;
    const obj = link.arrowObj;
    const from = this.findEle(obj.from);
    const to = this.findEle(obj.to);
    const fromData = calcCtrlP(this, from, obj.delta1);
    const toData = calcCtrlP(this, to, obj.delta2);
    if (this.editable) {
      showLinkController(this, obj, fromData, toData);
    } else {
      addArrowHighlight(link, highlightColor);
    }
    this.bus.fire("selectArrow", obj);
  };
  const unselectArrow = function() {
    hideLinkController(this);
    this.currentArrow = null;
    this.bus.fire("unselectArrow");
  };
  const createHighlightPath = function(d, highlightColor2) {
    const path = document.createElementNS(svgNS, "path");
    setAttributes(path, {
      d,
      stroke: highlightColor2,
      fill: "none",
      "stroke-width": "6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round"
    });
    return path;
  };
  const addArrowHighlight = function(arrow2, highlightColor2) {
    const highlightGroup = document.createElementNS(svgNS, "g");
    highlightGroup.setAttribute("class", "arrow-highlight");
    highlightGroup.setAttribute("opacity", "0.45");
    const highlightLine = createHighlightPath(arrow2.line.getAttribute("d"), highlightColor2);
    highlightGroup.appendChild(highlightLine);
    const highlightArrow1 = createHighlightPath(arrow2.arrow1.getAttribute("d"), highlightColor2);
    highlightGroup.appendChild(highlightArrow1);
    if (arrow2.arrow2.getAttribute("d")) {
      const highlightArrow2 = createHighlightPath(arrow2.arrow2.getAttribute("d"), highlightColor2);
      highlightGroup.appendChild(highlightArrow2);
    }
    arrow2.insertBefore(highlightGroup, arrow2.firstChild);
  };
  const removeArrowHighlight = function(arrow2) {
    const highlightGroup = arrow2.querySelector(".arrow-highlight");
    if (highlightGroup) {
      highlightGroup.remove();
    }
  };
  const updateArrowHighlight = function(arrow2) {
    const highlightGroup = arrow2.querySelector(".arrow-highlight");
    if (!highlightGroup) return;
    const highlightPaths = highlightGroup.querySelectorAll("path");
    if (highlightPaths.length >= 1) {
      highlightPaths[0].setAttribute("d", arrow2.line.getAttribute("d"));
    }
    if (highlightPaths.length >= 2) {
      highlightPaths[1].setAttribute("d", arrow2.arrow1.getAttribute("d"));
    }
    if (highlightPaths.length >= 3 && arrow2.arrow2.getAttribute("d")) {
      highlightPaths[2].setAttribute("d", arrow2.arrow2.getAttribute("d"));
    }
  };
  const hideLinkController = function(mei) {
    mei.helper1?.destroy();
    mei.helper2?.destroy();
    mei.linkController.style.display = "none";
    mei.P2.style.display = "none";
    mei.P3.style.display = "none";
    if (mei.currentArrow) {
      removeArrowHighlight(mei.currentArrow);
    }
  };
  const showLinkController = function(mei, linkItem, fromData, toData) {
    const { linkController, P2, P3, line1, line2, nodes, map: map2, currentArrow, bus } = mei;
    if (!currentArrow) return;
    linkController.style.display = "initial";
    P2.style.display = "initial";
    P3.style.display = "initial";
    nodes.appendChild(linkController);
    nodes.appendChild(P2);
    nodes.appendChild(P3);
    addArrowHighlight(currentArrow, highlightColor);
    let { x: p1x, y: p1y } = calcP(fromData);
    let { ctrlX: p2x, ctrlY: p2y } = fromData;
    let { ctrlX: p3x, ctrlY: p3y } = toData;
    let { x: p4x, y: p4y } = calcP(toData);
    P2.style.cssText = `top:${p2y}px;left:${p2x}px;`;
    P3.style.cssText = `top:${p3y}px;left:${p3x}px;`;
    updateControlLine(line1, p1x, p1y, p2x, p2y);
    updateControlLine(line2, p3x, p3y, p4x, p4y);
    mei.helper1 = LinkPanHelper.create(P2);
    mei.helper2 = LinkPanHelper.create(P3);
    let dragOrigin = deepClone(linkItem);
    const handleDragEnd = () => {
      bus.fire("operation", {
        name: "reshapeArrow",
        obj: linkItem,
        origin: dragOrigin
      });
      dragOrigin = deepClone(linkItem);
    };
    mei.helper1.init(
      map2,
      (deltaX, deltaY) => {
        p2x = p2x + deltaX / mei.scaleVal;
        p2y = p2y + deltaY / mei.scaleVal;
        const p1 = calcP({ ...fromData, ctrlX: p2x, ctrlY: p2y });
        p1x = p1.x;
        p1y = p1.y;
        P2.style.top = p2y + "px";
        P2.style.left = p2x + "px";
        updateArrowPath(currentArrow, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, linkItem);
        updateControlLine(line1, p1x, p1y, p2x, p2y);
        linkItem.delta1.x = Math.round(p2x - fromData.cx);
        linkItem.delta1.y = Math.round(p2y - fromData.cy);
        bus.fire("updateArrowDelta", linkItem);
      },
      handleDragEnd
    );
    mei.helper2.init(
      map2,
      (deltaX, deltaY) => {
        p3x = p3x + deltaX / mei.scaleVal;
        p3y = p3y + deltaY / mei.scaleVal;
        const p4 = calcP({ ...toData, ctrlX: p3x, ctrlY: p3y });
        p4x = p4.x;
        p4y = p4.y;
        P3.style.top = p3y + "px";
        P3.style.left = p3x + "px";
        updateArrowPath(currentArrow, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, linkItem);
        updateControlLine(line2, p3x, p3y, p4x, p4y);
        linkItem.delta2.x = Math.round(p3x - toData.cx);
        linkItem.delta2.y = Math.round(p3y - toData.cy);
        bus.fire("updateArrowDelta", linkItem);
      },
      handleDragEnd
    );
  };
  function renderArrow() {
    this.arrowSvg.innerHTML = "";
    const arrowLabels = this.labelContainer.querySelectorAll('.svg-label[data-type="arrow"]');
    arrowLabels.forEach((label) => label.remove());
    for (let i = 0; i < this.arrows.length; i++) {
      const link = this.arrows[i];
      try {
        drawArrow(this, this.findEle(link.from), this.findEle(link.to), link, true);
      } catch (e) {
      }
    }
    this.nodes.appendChild(this.arrowSvg);
  }
  function editArrowLabel(el) {
    hideLinkController(this);
    if (!el) return;
    if (!el.labelEl) return;
    editSvgText(this, el.labelEl, el.arrowObj);
  }
  function tidyArrow() {
    this.arrows = this.arrows.filter((arrow2) => {
      return getObjById(arrow2.from, this.nodeData) && getObjById(arrow2.to, this.nodeData);
    });
  }
  const reshapeArrow = function(arrow2, patchData) {
    const origin = deepClone(arrow2);
    if (origin.style && patchData.style) {
      patchData.style = Object.assign({}, origin.style, patchData.style);
    }
    Object.assign(arrow2, patchData);
    const el = this.arrowSvg.querySelector(`g[data-linkid="${arrow2.id}"]`);
    if (el) {
      if (patchData.label !== void 0 && el.labelEl) {
        const renderedLabel = this.markdown ? this.markdown(arrow2.label, arrow2) : arrow2.label;
        el.labelEl.innerHTML = renderedLabel;
      }
      const from = this.findEle(arrow2.from);
      const to = this.findEle(arrow2.to);
      if (from && to) {
        if (!arrow2.delta1 || !arrow2.delta2) {
          const defaults = calculateDefaultDeltas(this, from, to);
          arrow2.delta1 = arrow2.delta1 || defaults.delta1;
          arrow2.delta2 = arrow2.delta2 || defaults.delta2;
        }
        const fromData = calcCtrlP(this, from, arrow2.delta1);
        const toData = calcCtrlP(this, to, arrow2.delta2);
        const { x: p1x, y: p1y } = calcP(fromData);
        const { ctrlX: p2x, ctrlY: p2y } = fromData;
        const { ctrlX: p3x, ctrlY: p3y } = toData;
        const { x: p4x, y: p4y } = calcP(toData);
        updateArrowPath(el, p1x, p1y, p2x, p2y, p3x, p3y, p4x, p4y, arrow2);
        if (this.currentArrow?.arrowObj?.id === arrow2.id) {
          this.P2.style.cssText = `top:${p2y}px;left:${p2x}px;`;
          this.P3.style.cssText = `top:${p3y}px;left:${p3x}px;`;
          updateControlLine(this.line1, p1x, p1y, p2x, p2y);
          updateControlLine(this.line2, p3x, p3y, p4x, p4y);
        }
      }
    }
    this.bus.fire("operation", {
      name: "reshapeArrow",
      obj: arrow2,
      origin
    });
  };
  const arrow = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    createArrow,
    createArrowFrom,
    editArrowLabel,
    removeArrow,
    renderArrow,
    reshapeArrow,
    selectArrow,
    tidyArrow,
    unselectArrow
  }, Symbol.toStringTag, { value: "Module" }));
  const calcRange = function(nodes) {
    if (nodes.length === 0) throw new Error("No selected node.");
    if (nodes.length === 1) {
      const obj = nodes[0].nodeObj;
      const parent2 = nodes[0].nodeObj.parent;
      if (!parent2) throw new Error("Can not select root node.");
      const i = parent2.children.findIndex((child) => obj === child);
      return {
        parent: parent2.id,
        start: i,
        end: i
      };
    }
    let maxLen = 0;
    const parentChains = nodes.map((item) => {
      let node = item.nodeObj;
      const parentChain = [];
      while (node.parent) {
        const parent2 = node.parent;
        const siblings = parent2.children;
        const index2 = siblings?.indexOf(node);
        node = parent2;
        parentChain.unshift({ node, index: index2 });
      }
      if (parentChain.length > maxLen) maxLen = parentChain.length;
      return parentChain;
    });
    let index = 0;
    findMcp: for (; index < maxLen; index++) {
      const base = parentChains[0][index]?.node;
      for (let i = 1; i < parentChains.length; i++) {
        const parentChain = parentChains[i];
        if (parentChain[index]?.node !== base) {
          break findMcp;
        }
      }
    }
    if (!index) throw new Error("Can not select root node.");
    const range = parentChains.map((chain) => chain[index - 1].index).sort((a, b) => a - b);
    const min2 = range[0] || 0;
    const max2 = range[range.length - 1] || 0;
    const parent = parentChains[0][index - 1].node;
    if (!parent.parent) throw new Error("Please select nodes in the same main topic.");
    return {
      parent: parent.id,
      start: min2,
      end: max2
    };
  };
  const creatGroup = function(id) {
    const group = document.createElementNS(svgNS, "g");
    group.setAttribute("id", id);
    return group;
  };
  const createPath = function(d, color) {
    const path = document.createElementNS(svgNS, "path");
    setAttributes(path, {
      d,
      stroke: color || "#666",
      fill: "none",
      "stroke-linecap": "round",
      "stroke-width": "2"
    });
    return path;
  };
  const getWrapper = (tpc) => tpc.parentElement.parentElement;
  const detachSummary = function(mei, id) {
    const index = mei.summaries.findIndex((summary2) => summary2.id === id);
    if (index === -1) return false;
    mei.summaries.splice(index, 1);
    mei.nodes.querySelector("#s-" + id)?.remove();
    mei.nodes.querySelector("#label-s-" + id)?.remove();
    return true;
  };
  const getDirection = function(mei, { parent, start }) {
    const parentEl = mei.findEle(parent);
    const parentObj = parentEl.nodeObj;
    let side2;
    if (parentObj.parent) {
      side2 = parentEl.closest("me-main").className;
    } else {
      side2 = mei.findEle(parentObj.children[start].id).closest("me-main").className;
    }
    return side2;
  };
  const drawSummary = function(mei, summary2) {
    const { id, label: summaryText, parent, start, end, style } = summary2;
    const { nodes, theme, summarySvg } = mei;
    const parentEl = mei.findEle(parent);
    const parentObj = parentEl.nodeObj;
    const side2 = getDirection(mei, summary2);
    let left2 = Infinity;
    let right2 = 0;
    let startTop = 0;
    let endBottom = 0;
    let maxBottom = 0;
    let startLeft = Infinity;
    let endRight = 0;
    for (let i = start; i <= end; i++) {
      const child = parentObj.children?.[i];
      if (!child) {
        return null;
      }
      const wrapper = getWrapper(mei.findEle(child.id));
      const { offsetLeft, offsetTop } = getOffsetLT(nodes, wrapper);
      const offset = start === end ? 10 : 20;
      if (i === start) startTop = offsetTop + offset;
      if (i === end) endBottom = offsetTop + wrapper.offsetHeight - offset;
      if (i === start) startLeft = offsetLeft + offset;
      if (i === end) endRight = offsetLeft + wrapper.offsetWidth - offset;
      if (offsetTop + wrapper.offsetHeight > maxBottom) maxBottom = offsetTop + wrapper.offsetHeight;
      if (offsetLeft < left2) left2 = offsetLeft;
      if (wrapper.offsetWidth + offsetLeft > right2) right2 = wrapper.offsetWidth + offsetLeft;
    }
    let path;
    let text;
    const strokeColor = style?.stroke || theme.cssVar["--color"];
    const labelColor = style?.labelColor || theme.cssVar["--color"];
    const groupId = "s-" + id;
    const renderedLabel = mei.markdown ? mei.markdown(summaryText, summary2) : summaryText;
    if (side2 === DirectionClass.DOWN) {
      const y = maxBottom + 10;
      const mid = (startLeft + endRight) / 2;
      path = createPath(`M ${startLeft} ${y - 10} c 0 5 5 10 10 10 L ${endRight - 10} ${y} c 5 0 10 -5 10 -10 M ${mid} ${y} v 10`, strokeColor);
      text = createLabel(renderedLabel, mid, y + 20, { anchor: "middle", color: labelColor, dataType: "summary", svgId: groupId });
    } else {
      const offset = !parentObj.parent ? 0 : 10;
      const top = startTop + offset;
      const bottom = endBottom + offset;
      const md = (top + bottom) / 2;
      if (side2 === DirectionClass.LHS) {
        path = createPath(`M ${left2 + 10} ${top} c -5 0 -10 5 -10 10 L ${left2} ${bottom - 10} c 0 5 5 10 10 10 M ${left2} ${md} h -10`, strokeColor);
        text = createLabel(renderedLabel, left2 - 20, md, { anchor: "end", color: labelColor, dataType: "summary", svgId: groupId });
      } else {
        path = createPath(`M ${right2 - 10} ${top} c 5 0 10 5 10 10 L ${right2} ${bottom - 10} c 0 5 -5 10 -10 10 M ${right2} ${md} h 10`, strokeColor);
        text = createLabel(renderedLabel, right2 + 20, md, { anchor: "start", color: labelColor, dataType: "summary", svgId: groupId });
      }
    }
    const group = creatGroup(groupId);
    group.appendChild(path);
    mei.labelContainer.appendChild(text);
    calculatePrecisePosition(text);
    group.summaryObj = summary2;
    group.labelEl = text;
    summarySvg.appendChild(group);
    return group;
  };
  const createSummary = function(options = {}) {
    if (!this.currentNodes) return;
    const { currentNodes: nodes, summaries, bus } = this;
    const { parent, start, end } = calcRange(nodes);
    const summary2 = { id: generateUUID(), parent, start, end, label: "summary", style: options.style };
    const g = drawSummary(this, summary2);
    summaries.push(summary2);
    this.editSummary(g);
    bus.fire("operation", {
      name: "createSummary",
      obj: summary2
    });
  };
  const createSummaryFrom = function(summary2) {
    const id = generateUUID();
    const newSummary = { ...summary2, id };
    drawSummary(this, newSummary);
    this.summaries.push(newSummary);
    this.bus.fire("operation", {
      name: "createSummary",
      obj: newSummary
    });
  };
  const removeSummary = function(id) {
    if (!detachSummary(this, id)) return;
    this.bus.fire("operation", {
      name: "removeSummary",
      obj: { id }
    });
  };
  const selectSummary = function(el) {
    const label = el.labelEl;
    if (label) {
      label.classList.add("selected");
    }
    this.currentSummary = el;
    this.bus.fire("selectSummary", el.summaryObj);
  };
  const unselectSummary = function() {
    this.currentSummary?.labelEl?.classList.remove("selected");
    this.currentSummary = null;
    this.bus.fire("unselectSummary");
  };
  const renderSummary = function() {
    this.summarySvg.innerHTML = "";
    const staleIds = [];
    this.summaries.forEach((summary2) => {
      try {
        if (drawSummary(this, summary2) === null) staleIds.push(summary2.id);
      } catch (e) {
      }
    });
    staleIds.forEach((id) => detachSummary(this, id));
    this.nodes.insertAdjacentElement("beforeend", this.summarySvg);
  };
  const editSummary = function(el) {
    if (!el) return;
    if (!el.labelEl) return;
    editSvgText(this, el.labelEl, el.summaryObj);
  };
  const summary = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    createSummary,
    createSummaryFrom,
    editSummary,
    removeSummary,
    renderSummary,
    selectSummary,
    unselectSummary
  }, Symbol.toStringTag, { value: "Module" }));
  const ns = "http://www.w3.org/2000/svg";
  function createSvgDom(height, width) {
    const svg = document.createElementNS(ns, "svg");
    setAttributes(svg, {
      version: "1.1",
      xmlns: ns,
      height,
      width
    });
    return svg;
  }
  function lineHightToPadding(lineHeight, fontSize) {
    return (parseInt(lineHeight) - parseInt(fontSize)) / 2;
  }
  function generateSvgText(tpc, tpcStyle, x, y) {
    const g = document.createElementNS(ns, "g");
    let content = "";
    if (tpc.text) {
      content = tpc.text.textContent;
    } else {
      content = tpc.childNodes[0].textContent;
    }
    const lines = content.split("\n");
    lines.forEach((line, index) => {
      const text = document.createElementNS(ns, "text");
      setAttributes(text, {
        x: x + parseInt(tpcStyle.paddingLeft) + "",
        y: y + parseInt(tpcStyle.paddingTop) + lineHightToPadding(tpcStyle.lineHeight, tpcStyle.fontSize) * (index + 1) + parseFloat(tpcStyle.fontSize) * (index + 1) + "",
        "text-anchor": "start",
        "font-family": tpcStyle.fontFamily,
        "font-size": `${tpcStyle.fontSize}`,
        "font-weight": `${tpcStyle.fontWeight}`,
        fill: `${tpcStyle.color}`
      });
      text.innerHTML = line;
      g.appendChild(text);
    });
    return g;
  }
  function generateSvgTextUsingForeignObject(tpc, tpcStyle, x, y) {
    let content = "";
    if (tpc.nodeObj?.dangerouslySetInnerHTML) {
      content = tpc.nodeObj.dangerouslySetInnerHTML;
    } else if (tpc.text) {
      content = tpc.text.textContent;
    } else {
      content = tpc.childNodes[0].textContent;
    }
    const foreignObject = document.createElementNS(ns, "foreignObject");
    setAttributes(foreignObject, {
      x: x + parseInt(tpcStyle.paddingLeft) + "",
      y: y + parseInt(tpcStyle.paddingTop) + "",
      width: tpcStyle.width,
      height: tpcStyle.height
    });
    const div = document.createElement("div");
    setAttributes(div, {
      xmlns: "http://www.w3.org/1999/xhtml",
      style: `font-family: ${tpcStyle.fontFamily}; font-size: ${tpcStyle.fontSize}; font-weight: ${tpcStyle.fontWeight}; color: ${tpcStyle.color}; white-space: pre-wrap;`
    });
    div.innerHTML = content;
    foreignObject.appendChild(div);
    return foreignObject;
  }
  function createElBox(mei, tpc) {
    const tpcStyle = getComputedStyle(tpc);
    const { offsetLeft: x, offsetTop: y } = getOffsetLT(mei.nodes, tpc);
    const bg = document.createElementNS(ns, "rect");
    setAttributes(bg, {
      x: x + "",
      y: y + "",
      rx: tpcStyle.borderRadius,
      ry: tpcStyle.borderRadius,
      width: tpcStyle.width,
      height: tpcStyle.height,
      fill: tpcStyle.backgroundColor,
      stroke: tpcStyle.borderColor,
      "stroke-width": tpcStyle.borderWidth
    });
    return bg;
  }
  function convertDivToSvg(mei, tpc, useForeignObject = false) {
    const tpcStyle = getComputedStyle(tpc);
    const { offsetLeft: x, offsetTop: y } = getOffsetLT(mei.nodes, tpc);
    const bg = document.createElementNS(ns, "rect");
    setAttributes(bg, {
      x: x + "",
      y: y + "",
      rx: tpcStyle.borderRadius,
      ry: tpcStyle.borderRadius,
      width: tpcStyle.width,
      height: tpcStyle.height,
      fill: tpcStyle.backgroundColor,
      stroke: tpcStyle.borderColor,
      "stroke-width": tpcStyle.borderWidth
    });
    const g = document.createElementNS(ns, "g");
    g.appendChild(bg);
    let text;
    if (useForeignObject) {
      text = generateSvgTextUsingForeignObject(tpc, tpcStyle, x, y);
    } else text = generateSvgText(tpc, tpcStyle, x, y);
    g.appendChild(text);
    return g;
  }
  function convertAToSvg(mei, a) {
    const aStyle = getComputedStyle(a);
    const { offsetLeft: x, offsetTop: y } = getOffsetLT(mei.nodes, a);
    const svgA = document.createElementNS(ns, "a");
    const text = document.createElementNS(ns, "text");
    setAttributes(text, {
      x: x + "",
      y: y + parseInt(aStyle.fontSize) + "",
      "text-anchor": "start",
      "font-family": aStyle.fontFamily,
      "font-size": `${aStyle.fontSize}`,
      "font-weight": `${aStyle.fontWeight}`,
      fill: `${aStyle.color}`
    });
    text.innerHTML = a.textContent;
    svgA.appendChild(text);
    svgA.setAttribute("href", a.href);
    return svgA;
  }
  function convertImgToSvg(mei, a) {
    const aStyle = getComputedStyle(a);
    const { offsetLeft: x, offsetTop: y } = getOffsetLT(mei.nodes, a);
    const svgI = document.createElementNS(ns, "image");
    setAttributes(svgI, {
      x: x + "",
      y: y + "",
      width: aStyle.width + "",
      height: aStyle.height + "",
      href: a.src
    });
    return svgI;
  }
  const padding = 100;
  const head = `<?xml version="1.0" standalone="no"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">`;
  const generateSvg = (mei, noForeignObject = false) => {
    const mapDiv = mei.nodes;
    const height = mapDiv.offsetHeight + padding * 2;
    const width = mapDiv.offsetWidth + padding * 2;
    const svg = createSvgDom(height + "px", width + "px");
    const g = document.createElementNS(ns, "svg");
    const bgColor = document.createElementNS(ns, "rect");
    setAttributes(bgColor, {
      x: "0",
      y: "0",
      width: `${width}`,
      height: `${height}`,
      fill: mei.theme.cssVar["--bgcolor"]
    });
    svg.appendChild(bgColor);
    mapDiv.querySelectorAll(".subLines").forEach((item) => {
      const clone = item.cloneNode(true);
      const { offsetLeft, offsetTop } = getOffsetLT(mapDiv, item.parentElement);
      clone.setAttribute("x", `${offsetLeft}`);
      clone.setAttribute("y", `${offsetTop}`);
      g.appendChild(clone);
    });
    const mainLine = mapDiv.querySelector(".lines")?.cloneNode(true);
    mainLine && g.appendChild(mainLine);
    const topiclinks = mapDiv.querySelector(".topiclinks")?.cloneNode(true);
    topiclinks && g.appendChild(topiclinks);
    const summaries = mapDiv.querySelector(".summary")?.cloneNode(true);
    summaries && g.appendChild(summaries);
    mapDiv.querySelectorAll("me-tpc").forEach((tpc) => {
      if (tpc.nodeObj.dangerouslySetInnerHTML) {
        g.appendChild(convertDivToSvg(mei, tpc, noForeignObject ? false : true));
      } else {
        g.appendChild(createElBox(mei, tpc));
        g.appendChild(convertDivToSvg(mei, tpc.text, noForeignObject ? false : true));
      }
    });
    mapDiv.querySelectorAll(".tags > span").forEach((tag) => {
      g.appendChild(convertDivToSvg(mei, tag));
    });
    mapDiv.querySelectorAll(".icons > span").forEach((icon) => {
      g.appendChild(convertDivToSvg(mei, icon));
    });
    mapDiv.querySelectorAll(".hyper-link").forEach((hl) => {
      g.appendChild(convertAToSvg(mei, hl));
    });
    mapDiv.querySelectorAll("img").forEach((img) => {
      g.appendChild(convertImgToSvg(mei, img));
    });
    setAttributes(g, {
      x: padding + "",
      y: padding + "",
      overflow: "visible"
    });
    svg.appendChild(g);
    return svg;
  };
  const generateSvgStr = (svgEl, injectCss) => {
    if (injectCss) svgEl.insertAdjacentHTML("afterbegin", "<style>" + injectCss + "</style>");
    return head + svgEl.outerHTML;
  };
  function blobToUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        resolve(evt.target.result);
      };
      reader.onerror = (err) => {
        reject(err);
      };
      reader.readAsDataURL(blob);
    });
  }
  const exportSvg = function(noForeignObject = false, injectCss) {
    const svgEl = generateSvg(this, noForeignObject);
    const svgString = generateSvgStr(svgEl, injectCss);
    const blob = new Blob([svgString], { type: "image/svg+xml" });
    return blob;
  };
  const exportPng = async function(noForeignObject = false, injectCss) {
    const blob = this.exportSvg(noForeignObject, injectCss);
    const url = await blobToUrl(blob);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.setAttribute("crossOrigin", "anonymous");
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(resolve, "image/png", 1);
      };
      img.src = url;
      img.onerror = reject;
    });
  };
  const exportImage = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    exportPng,
    exportSvg
  }, Symbol.toStringTag, { value: "Module" }));
  function beforeHook(fn, fnName) {
    return async function(...args) {
      const hook = this.before[fnName];
      if (hook) {
        const res = await hook.apply(this, args);
        if (!res) return;
      }
      fn.apply(this, args);
    };
  }
  const operations = Object.keys(nodeOperation);
  const nodeOperationHooked = {};
  {
    for (let i = 0; i < operations.length; i++) {
      const operation = operations[i];
      nodeOperationHooked[operation] = beforeHook(nodeOperation[operation], operation);
    }
  }
  const methods = {
    getObjById,
    generateNewObj,
    layout,
    linkDiv,
    editTopic,
    createWrapper,
    createParent,
    createChildren,
    createTopic,
    findEle,
    changeTheme,
    changeCompact,
    ...interact,
    ...nodeOperationHooked,
    ...arrow,
    ...summary,
    ...exportImage,
    init(data) {
      data = JSON.parse(JSON.stringify(data));
      if (!data || !data.nodeData) return new Error("MindElixir: `data` is required");
      if (data.direction !== void 0) {
        this.direction = data.direction;
      }
      if (data.compact !== void 0) {
        this.compact = data.compact;
      }
      this.changeTheme(data.theme || this.theme, false);
      if (data.meta) {
        this.meta = data.meta;
      }
      this.nodeData = data.nodeData;
      fillParent(this.nodeData);
      this.arrows = data.arrows || [];
      this.summaries = data.summaries || [];
      this.tidyArrow();
      this.toolBar && toolBar(this);
      {
        this.keypress && keypressInit(this, this.keypress);
        selection(this);
        this.disposable.push(nodeDraggable());
        if (this.contextMenu) {
          this.disposable.push(contextMenu(this, this.contextMenu));
        }
        this.allowUndo && this.disposable.push(operationHistory(this));
      }
      this.layout();
      this.linkDiv();
      this.toCenter();
    },
    destroy() {
      this.disposable.forEach((fn) => fn());
      if (this.el) this.el.innerHTML = "";
      this.el = void 0;
      this.nodeData = void 0;
      this.arrows = void 0;
      this.summaries = void 0;
      this.currentArrow = void 0;
      this.currentNodes = void 0;
      this.currentSummary = void 0;
      this.theme = void 0;
      this.direction = void 0;
      this.bus = void 0;
      this.container = void 0;
      this.map = void 0;
      this.lines = void 0;
      this.linkController = void 0;
      this.arrowSvg = void 0;
      this.P2 = void 0;
      this.P3 = void 0;
      this.line1 = void 0;
      this.line2 = void 0;
      this.nodes = void 0;
      this.selection?.destroy();
      this.selection = void 0;
    },
    /**
     * @public
     * @param {boolean} enable
     */
    enableMobileMultiSelect(enable) {
      this.mobileMultiSelect = enable;
    }
  };
  const version = "5.15.1";
  function createPanHelper(mei) {
    return {
      x: 0,
      y: 0,
      moved: false,
      // differentiate click and move
      mousedown: false,
      handlePointerDown(e) {
        this.moved = false;
        const target = e.target;
        const mouseMoveButton = mei.mouseSelectionButton === 0 ? 2 : 0;
        const isSpaceDrag = mei.spacePressed && e.button === 0 && e.pointerType === "mouse";
        const isNormalDrag = !mei.editable || e.button === mouseMoveButton && e.pointerType === "mouse" || e.pointerType === "touch";
        if (!isSpaceDrag && !isNormalDrag) return;
        this.x = e.clientX;
        this.y = e.clientY;
        if (target.className !== "circle" && target.contentEditable !== "plaintext-only") {
          this.mousedown = true;
          target.setPointerCapture(e.pointerId);
        }
      },
      handlePointerMove(e) {
        if (!this.mousedown) return false;
        if (e.target.contentEditable === "plaintext-only" && !mei.spacePressed) return false;
        const movementX = e.clientX - this.x;
        const movementY = e.clientY - this.y;
        this.x = e.clientX;
        this.y = e.clientY;
        this.moved = true;
        mei.move(movementX, movementY);
        return true;
      },
      handlePointerUp(e) {
        if (!this.mousedown) return;
        const target = e.target;
        if (target.hasPointerCapture && target.hasPointerCapture(e.pointerId)) {
          target.releasePointerCapture(e.pointerId);
        }
        this.mousedown = false;
      },
      clear() {
        this.mousedown = false;
        this.moved = false;
      }
    };
  }
  class MindElixir2 {
    static LEFT = LEFT;
    static RIGHT = RIGHT;
    static SIDE = SIDE;
    static DOWN = DOWN;
    static THEME = THEME;
    static DARK_THEME = DARK_THEME;
    /**
     * @memberof MindElixir
     * @static
     */
    static version = version;
    /**
     * @function
     * @memberof MindElixir
     * @static
     * @name E
     * @param {string} id Node id.
     * @return {TargetElement} Target element.
     * @example
     * E('bd4313fbac40284b')
     */
    static E = findEle;
    /**
     * @function new
     * @memberof MindElixir
     * @static
     * @param {String} topic root topic
     */
    static new = (topic) => ({
      nodeData: {
        id: generateUUID(),
        topic: topic || "new topic",
        children: []
      }
    });
    // #endregion GENERATED
    get currentNode() {
      return this.currentNodes[this.currentNodes.length - 1];
    }
    constructor({
      el,
      direction,
      editable,
      contextMenu: contextMenu2,
      toolBar: toolBar2,
      keypress,
      mouseSelectionButton,
      selectionContainer,
      before,
      newTopicName,
      allowUndo,
      generateMainBranch,
      generateSubBranch,
      overflowHidden,
      compact,
      theme,
      alignment,
      scaleSensitivity,
      scaleMax,
      scaleMin,
      handleWheel,
      markdown,
      imageProxy,
      pasteHandler,
      mobileMultiSelect
    }) {
      let ele = null;
      const elType = Object.prototype.toString.call(el);
      if (elType === "[object HTMLDivElement]") {
        ele = el;
      } else if (elType === "[object String]") {
        ele = document.querySelector(el);
      }
      if (!ele) throw new Error("MindElixir: el is not a valid element");
      ele.style.position = "relative";
      ele.innerHTML = "";
      this.el = ele;
      this.disposable = [];
      this.before = before || {};
      this.newTopicName = newTopicName || "New Node";
      this.contextMenu = contextMenu2 ?? true;
      this.toolBar = toolBar2 ?? true;
      this.keypress = keypress ?? true;
      this.mouseSelectionButton = mouseSelectionButton ?? 0;
      this.direction = direction ?? 1;
      this.editable = editable ?? true;
      this.allowUndo = allowUndo ?? true;
      this.scaleSensitivity = scaleSensitivity ?? 0.1;
      this.scaleMax = scaleMax ?? 1.4;
      this.scaleMin = scaleMin ?? 0.2;
      this.generateMainBranch = generateMainBranch || main;
      this.generateSubBranch = generateSubBranch || sub;
      this.overflowHidden = overflowHidden ?? false;
      this.compact = compact ?? false;
      this.alignment = alignment ?? "root";
      this.handleWheel = handleWheel ?? true;
      this.markdown = markdown || void 0;
      this.imageProxy = imageProxy || void 0;
      this.currentNodes = [];
      this.currentArrow = null;
      this.scaleVal = 1;
      this.tempDirection = null;
      this.mobileMultiSelect = mobileMultiSelect ?? false;
      this.panHelper = createPanHelper(this);
      this.bus = createBus();
      this.container = document.createElement("div");
      this.selectionContainer = selectionContainer || this.container;
      this.container.className = "map-container";
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      this.theme = theme || (mediaQuery.matches ? DARK_THEME : THEME);
      const canvas = document.createElement("div");
      canvas.className = "map-canvas";
      this.map = canvas;
      this.container.setAttribute("tabindex", "0");
      this.container.appendChild(this.map);
      this.el.appendChild(this.container);
      this.nodes = document.createElement("me-nodes");
      this.lines = createLinkSvg("lines");
      this.summarySvg = createLinkSvg("summary");
      this.linkController = createLinkSvg("linkcontroller");
      this.P2 = document.createElement("div");
      this.P3 = document.createElement("div");
      this.P2.className = this.P3.className = "circle";
      this.P2.style.display = this.P3.style.display = "none";
      this.line1 = createLine();
      this.line2 = createLine();
      this.linkController.appendChild(this.line1);
      this.linkController.appendChild(this.line2);
      this.arrowSvg = createLinkSvg("topiclinks");
      this.labelContainer = document.createElement("div");
      this.labelContainer.className = "label-container";
      this.map.appendChild(this.nodes);
      if (this.overflowHidden) {
        this.container.style.overflow = "hidden";
      } else {
        this.disposable.push(initMouseEvent(this));
      }
      if (pasteHandler) {
        this.pasteHandler = pasteHandler;
      }
    }
  }
  Object.assign(MindElixir2.prototype, methods);
  exports.DARK_THEME = DARK_THEME;
  exports.DOWN = DOWN;
  exports.LEFT = LEFT;
  exports.RIGHT = RIGHT;
  exports.SIDE = SIDE;
  exports.THEME = THEME;
  exports.default = MindElixir2;
  Object.defineProperties(exports, { __esModule: { value: true }, [Symbol.toStringTag]: { value: "Module" } });
  return exports;
})({});
