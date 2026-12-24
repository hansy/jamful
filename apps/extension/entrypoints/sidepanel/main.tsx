import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { JamApp } from "../../components/jam/app";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <JamApp surface="sidepanel" />
  </StrictMode>,
);
