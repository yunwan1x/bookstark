"use strict";

const MODERN_RESUME_GROUP = "现代 / 新款";
const MODERN_RESUME_TITLES = [
  ["summary", "简介标题", "个人简介"],
  ["experience", "经历标题", "工作经历"],
  ["projects", "项目标题", "项目经历"],
  ["education", "教育标题", "教育经历"],
  ["skills", "技能标题", "专业技能"],
  ["contact", "联系标题", "联系方式"]
];

function modernResumeTemplates(safeMargin) {
  function define(id, name, description, color, layout, order, regions, {sectionTitles = MODERN_RESUME_TITLES, orderable = false, background = "#ffffff"} = {}) {
    return [id, {
      id, version:1,
      meta:{group:MODERN_RESUME_GROUP,name,tag:"",thumb:id,desc:description},
      supports:{accent:true,photo:false,moduleOrder:orderable,multiPage:true,ats:true},
      page:{size:"A4",safeMargin,background},
      tokens:{accentDefault:color,titleLang:"cn",densityAdjust:{body:2.25,gap:8,titleSize:17}},
      renderer:"definitionFlow",layout,
      modules:{titleFields:sectionTitles,order,regions},
      checks:{contentClipping:"forbid",overflow:"failOnHardOverflow",hiddenModules:"warn",contrast:"warn"}
    }];
  }

  const normalOrder = ["summary","experience","projects","education","skills","addons"];
  const serif = {align:"left",x:46,y:76,w:702,nameSize:48,nameFont:"formal",showTitle:true,titleY:101,contactY:123};
  const cover = [
    {type:"line",x1:46,y1:146,x2:748,y2:146,stroke:"accent",width:1.4}
  ];
  const technicalOrder = ["summary","experience","projects","skills","education","addons"];
  const portfolioOrder = ["summary","projects","experience","addons","education","skills"];
  return Object.fromEntries([
    define("editorial-single", "书刊单栏", "宋体姓名、松绿细线与单栏阅读顺序。", "pine", {
      type:"singleColumn",header:serif,decorations:cover,
      regions:{main:{x:46,y:180,w:702,style:"editorial"}}
    }, normalOrder, {}, {orderable:true}),
    define("business-sidebar", "蓝灰商务", "深蓝页眉、浅灰蓝侧栏，右栏集中呈现经历。", "businessNavy", {
      type:"businessSidebar",alignedDates:true,
      decorations:[
        {type:"rect",x:0,y:0,w:"page",h:164,fill:"accent"},
        {type:"rect",x:0,y:164,w:238,h:"page-content",fill:"#e0eaf5"}
      ],
      header:{align:"left",x:40,y:82,w:714,nameSize:49,nameFill:"#ffffff",showTitle:true,titleFill:"#ffffff",titleSize:20,titleY:119,showContact:false},
      regions:{rail:{x:25,y:202,w:185,style:"rail",contactLines:true},main:{x:271,y:202,w:494,style:"rule"}}
    }, ["skills","education","summary","experience","projects","addons"], {
      rail:["contact","skills","education"],main:["summary","experience","projects","addons"]
    }),
    define("technical-brief", "技术简报", "两项成果亮点、日期对齐与底部能力双栏。", "briefTeal", {
      type:"technicalBrief",
      decorations:[{type:"bar",x:42,y:40,w:7,h:68,fill:"accent"}],
      header:{align:"left",x:67,y:77,w:684,nameSize:49,showTitle:true,titleY:105,titleSize:19,titleFill:"#192c38",contactY:137},
      highlights:{x:42,y:154,w:710},
      regions:{
        main:{x:42,y:179,w:710,style:"rule",afterHighlights:true},
        projects:{x:42,y:525,w:340,style:"section",after:"main"},
        credentials:{x:413,y:525,w:339,style:"section",after:"main"}
      },
      timeline:"experience"
    }, technicalOrder, {main:["summary","experience","addons"],projects:["projects"],credentials:["skills","education"]}),
    define("portfolio-editorial", "作品集简历", "为代表项目留出醒目的区域，教育和技能并排。", "portfolioPlum", {
      type:"portfolioEditorial",
      decorations:[{type:"bar",x:37,y:32,w:7,h:89,fill:"accent"},...cover],
      header:{...serif,x:58,w:686,titleSize:21,titleY:110,contactY:132},
      regions:{
        main:{x:42,y:180,w:710,style:"editorial"},
        education:{x:42,y:545,w:337,style:"rule",after:"main"},
        skills:{x:411,y:545,w:341,style:"rule",after:"main"}
      },
      feature:"projects"
    }, portfolioOrder, {main:["summary","projects","experience","addons"],education:["education"],skills:["skills"]}, {
      background:"#fffcf7",
      sectionTitles:MODERN_RESUME_TITLES.map(([key,label,text]) => [key,label,key === "projects" ? "代表项目" : text])
    })
  ]);
}

function drawResumeHighlights(ctx, spec, accent) {
  const highlights = state.highlights.filter(item => item.value.trim() && item.label.trim());
  if (!highlights.length) return 0;
  const width = spec.w / highlights.length;
  const height = 78;
  ctx.fillStyle = "#e8f3f1";
  ctx.fillRect(spec.x, spec.y, spec.w, height);
  for (const [index, item] of highlights.entries()) {
    const x = spec.x + index * width + 15;
    if (index > 0) {
      ctx.fillStyle = accent;
      ctx.fillRect(x - 15, spec.y + 13, 1, height - 26);
    }
    ctx.fillStyle = accent;
    ctx.font = `800 24px ${fontStack()}`;
    ctx.fillText(item.value, x, spec.y + 35, width - 30);
    ctx.fillStyle = "#193438";
    ctx.font = `500 12px ${fontStack()}`;
    ctx.fillText(item.label, x, spec.y + 58, width - 30);
  }
  markPageBreakAvoid(spec.y,spec.y + height,"highlights");
  return spec.y + height;
}

function editorialSectionTitle(ctx,title,x,y,accent) {
  markTextLineBreakAvoid(y,22,"section-title");
  ctx.fillStyle = accent;
  ctx.font = `750 19px ${FONT_PROFILES.formal.canvas}`;
  ctx.fillText(title,x,y);
  return y + 26;
}

function drawEditorialSection(ctx,title,blocks,x,y,w,d,accent,{featured = false, ruled = false} = {}) {
  return renderWithInkRegion(ctx,title,x,y,w,() => {
    let cy = ruled ? ruleTitle(ctx,title,x,y,w,accent,d.titleSize) : editorialSectionTitle(ctx,title,x,y,accent);
    for (const block of blocks) {
      const start = cy - 13;
      const parts = splitHead(block.head || "");
      const label = parts[0];
      const detail = parts[1];
      const date = parts.slice(2).join(" · ");
      const indent = featured ? 15 : 0;
      const bodyX = x + indent;
      const bodyWidth = w - indent;
      ctx.fillStyle = "#18252a";
      ctx.font = `750 ${d.body+1.2}px ${fontStack()}`;
      const dateWidth = date ? Math.min(w*.29,150) : 0;
      if (date) {
        ctx.save();
        ctx.textAlign = "right";
        ctx.font = `500 ${d.body-.7}px ${fontStack()}`;
        ctx.fillText(date,x+w,cy,dateWidth);
        ctx.restore();
      }
      if (label) cy = drawText(ctx,label,bodyX,cy,bodyWidth-dateWidth-8,d.body*1.38,3);
      ctx.fillStyle = "#324247";
      ctx.font = `400 ${d.body}px ${fontStack()}`;
      if (detail) cy = drawText(ctx,detail,bodyX,cy,bodyWidth,d.body*d.line,3);
      for (const line of block.lines || []) cy = drawText(ctx,line,bodyX,cy,bodyWidth,d.body*d.line,8);
      for (const bullet of block.bullets || []) cy = bulletText(ctx,bullet,bodyX,cy,bodyWidth,d.body,d.body*d.line);
      if (featured) {
        ctx.fillStyle = accent;
        ctx.fillRect(x,start,3,Math.max(18,cy-start-4));
      }
      markPageBreakAvoid(start,cy,featured ? "block:featured" : "block:editorial");
      cy += d.gap*.62;
    }
    return cy + d.gap;
  });
}

function drawTechnicalTimeline(ctx,title,blocks,x,y,w,d,accent) {
  return renderWithInkRegion(ctx,title,x,y,w,() => {
    let cy = ruleTitle(ctx,title,x,y,w,accent,d.titleSize);
    const dateWidth = 138;
    for (const block of blocks) {
      const start = cy - 12;
      const [company,role,...dates] = splitHead(block.head);
      const date = dates.join(" · ");
      ctx.fillStyle = "#415261";
      ctx.font = `500 11px ${fontStack()}`;
      const dateEnd = date ? drawText(ctx,date,x,cy,dateWidth-12,15,3) : cy;
      ctx.fillStyle = accent;
      ctx.fillRect(x+dateWidth-6,start,1,Math.max(18,dateEnd-start));
      const bodyX = x + dateWidth + 10;
      const bodyWidth = w-dateWidth-10;
      ctx.fillStyle = "#16262c";
      ctx.font = `750 ${d.body+1}px ${fontStack()}`;
      cy = drawText(ctx,company || block.head,bodyX,cy,bodyWidth,d.body*1.4,3);
      ctx.font = `400 ${d.body}px ${fontStack()}`;
      if (role) cy = drawText(ctx,role,bodyX,cy,bodyWidth,d.body*d.line,3);
      for (const bullet of block.bullets) cy = bulletText(ctx,bullet,bodyX,cy,bodyWidth,d.body,d.body*d.line);
      cy = Math.max(cy,dateEnd);
      markPageBreakAvoid(start,cy,"block:timeline");
      cy += d.gap*.75;
    }
    return cy + d.gap;
  });
}
