import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { JamApp } from "../../components/jam/app";
import { isToolbarPopup } from "../../lib/client";
import "./style.css";

if (!isToolbarPopup()) document.documentElement.classList.add("as-tab");

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <JamApp surface="popup" />
  </StrictMode>,
);
