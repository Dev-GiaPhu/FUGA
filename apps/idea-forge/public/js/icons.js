/* IdeaForge icons: local inline Lucide-style SVGs; no external icon CDN. */
const paths={
 "sparkles":'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 18 .6 1.6L21 20l-1.4.4L19 22l-.6-1.6L17 20l1.4-.4L19 18ZM4 1l.6 1.4L6 3l-1.4.6L4 5l-.6-1.4L2 3l1.4-.6L4 1Z"/>',
 "brain-circuit":'<path d="M12 18V5a3 3 0 0 0-5.8-1A4 4 0 0 0 4 11a4 4 0 0 0 2 7.5"/><path d="M12 18V5a3 3 0 0 1 5.8-1A4 4 0 0 1 20 11a4 4 0 0 1-2 7.5M4 15h3m10 0h3M7 8h2m6 0h2M8 18v3h8v-3"/><path d="M9 12h6"/>',
 "file-text":'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
 "file-plus-2":'<path d="M4 7V4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2h-7"/><path d="M14 2v6h6M3 15h8M7 11v8"/>',
 "file-pen-line":'<path d="M14 2H6a2 2 0 0 0-2 2v7m10-9 6 6v5M14 2v6h6M4 18l8-8 3 3-8 8H4v-3Z"/>',
 "file-check-2":'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 16l2 2 4-4"/>',
 "check":'<path d="m5 12 4 4L19 6"/>',
 "check-circle":'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
 "x":'<path d="M18 6 6 18M6 6l12 12"/>',
 "alert-circle":'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
 "layers-3":'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>',
 "cog":'<path d="m10 2-.5 2.2-2 .9-2-.9-2 3 1.6 1.4-.2 2.2-2 1.2 1.1 3.4 2.2-.1 1.6 1.7-.2 2.2 3.3 1 1.1-1.9 2.3-.1 1.3 1.8 3.3-1.3-.3-2.2 1.6-1.7 2.2-.1.9-3.4-2-1.2-.2-2.2 1.7-1.4-1.8-3-2 .9-2-.9L14 2h-4Z"/><circle cx="12" cy="12" r="3"/>',
 "wand-sparkles":'<path d="m4 20 13-13 3 3L7 23l-3-3ZM16 3l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1ZM4 3l.5 1.5L6 5l-1.5.5L4 7l-.5-1.5L2 5l1.5-.5L4 3Z"/>',
 "lock-open":'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M9 10V7a4 4 0 0 1 7.2-2.4"/>',
 "lock":'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
 "unlock":'<rect x="5" y="10" width="14" height="12" rx="2"/><path d="M9 10V7a4 4 0 0 1 7.2-2.4"/>',
 "refresh-cw":'<path d="M20 11a8 8 0 0 0-13.7-5.7L4 8M4 4v4h4M4 13a8 8 0 0 0 13.7 5.7L20 16m0 4v-4h-4"/>',
 "copy":'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 "bookmark":'<path d="M5 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v18l-7-5-7 5V4Z"/>',
 "download":'<path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 "upload":'<path d="M12 17V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 "save":'<path d="M4 2h14l4 4v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M6 2v7h12V2M6 22v-9h12v9"/>',
 "history":'<path d="M3 12a9 9 0 1 0 3-6.7L3 8V3"/><path d="M12 6v6l4 2"/>',
 "scan-search":'<path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4"/><circle cx="11" cy="11" r="4"/><path d="m14 14 4 4"/>',
 "plus":'<path d="M12 5v14M5 12h14"/>',
 "pencil":'<path d="m16 4 4 4-11 11-5 1 1-5L16 4Z"/>',
 "arrow-up":'<path d="M12 19V5m-6 6 6-6 6 6"/>',
 "arrow-down":'<path d="M12 5v14m-6-6 6 6 6-6"/>',
 "trash-2":'<path d="M4 7h16M10 4h4m-8 3 1 14h10l1-14M10 11v7m4-7v7"/>',
 "minimize-2":'<path d="m8 3 0 5H3m13 13v-5h5M3 8l6 6m12 2-6-6"/>',
 "external-link":'<path d="M13 5h6v6m-7 1 7-7M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/>',
 "dices":'<rect x="3" y="3" width="12" height="12" rx="2"/><path d="M6 6h.01M12 12h.01M18 10h3v11H10v-3M15 18h.01"/>',
 "timer":'<circle cx="12" cy="13" r="9"/><path d="M12 8v5l3 2M9 1h6"/>',
 "info":'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>'
};
export function icon(name,size=18){
 const inner=paths[name]||paths.sparkles;
 return '<svg class="if-icon" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+inner+'</svg>';
}
export function applyIcons(root=document){
 root.querySelectorAll("[data-icon]").forEach(node=>{
  if(node.dataset.iconReady==="true")return;
  node.insertAdjacentHTML("afterbegin",icon(node.dataset.icon));
  node.dataset.iconReady="true";
 });
}
