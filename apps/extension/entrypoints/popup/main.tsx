import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../../components/popup/app";
import { findStart } from "../../components/popup/start";
import { isToolbarPopup } from "../../lib/client";
import "./style.css";

if (!isToolbarPopup()) document.documentElement.classList.add("as-tab");

// After a click, focus moved by code (closing a menu, going back) should not draw a ring.
const byPointer = (yes: boolean) => () => document.documentElement.classList.toggle("by-pointer", yes);
window.addEventListener("pointerdown", byPointer(true), true);
window.addEventListener("keydown", byPointer(false), true);

// A double click is one click: the second would undo the first, or hit what came up in its place.
window.addEventListener(
  "click",
  (e) => {
    if (e.detail < 2) return;
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

const start = findStart();
createRoot(root).render(
  <StrictMode>
    <App start={start} />
  </StrictMode>,
);
