import { createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { Homepage } from "#/home/page";

import homeCss from "../home/style.css?url";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [
      { rel: "canonical", href: PRODUCT_METADATA.siteUrl },
      { rel: "stylesheet", href: homeCss },
    ],
  }),
  component: Homepage,
});
