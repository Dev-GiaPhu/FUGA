import "./js/branding.js";
import "./js/events.js";
import "./js/donate.js";
import { load } from "./js/catalog.js";
import { startSeasonClock } from "./js/seasons.js";
import { startVisibleSeasonalCursor } from "./js/cursor-overlay.js";
import { initMicroInteractions } from "./js/motion.js";

initMicroInteractions();
startSeasonClock();
startVisibleSeasonalCursor();
load();
