import { useEffect, useRef } from "react";

import { createDemo } from "./controller";
import { initialHtml } from "./markup";

import "./demo.css";

// One constant object, so React never rewrites what the demo has changed.
const INITIAL = { __html: initialHtml() };

export function Demo() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => createDemo(ref.current!), []);
  return <div ref={ref} className="demo" dangerouslySetInnerHTML={INITIAL} />;
}
