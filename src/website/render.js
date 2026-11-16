import {CONFIG} from "../config.js";
import {HTML_TEMPLATE} from "./template.js";
export function siteHTML(){
  return HTML_TEMPLATE.replaceAll("__FG_PAGE_ID__", CONFIG.PAGE_ID)
    .replaceAll("__FG_VERSION__", CONFIG.VERSION);
}
