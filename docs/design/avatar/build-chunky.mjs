import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../../../apps/extension/", import.meta.url)));
const path = "entrypoints/avatar/";
const result = await Bun.build({
  entrypoints: [path + "main.tsx"],
  format: "iife",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!result.success) throw result.logs;
const font = Buffer.from(
  await Bun.file(
    "node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2",
  ).arrayBuffer(),
).toString("base64");
const html = (await Bun.file(path + "index.html").text())
  .replace(/<link.*>/, "")
  .replace(
    /<script.*>/,
    () =>
      '<style>@font-face{font-family:"Nunito Variable";font-weight:200 1000;src:url(data:font/woff2;base64,' +
      font +
      ")}CSS</style><script>CODE</script>",
  );
const js = await result.outputs.find((o) => o.path.endsWith(".js")).text();
await Bun.write(
  "../../docs/design/avatar/chunky.html",
  html
    .replace("CSS", () => readFileSync(path + "style.css", "utf8"))
    .replace("CODE", () => js.replaceAll("</script", "<\\/script")),
);

const labDir = "../../docs/design/avatar/";
const lab = await Bun.build({
  entrypoints: [labDir + "lab.js"],
  format: "iife",
  minify: true,
  plugins: [
    {
      name: "avatar-three",
      setup(build) {
        build.onResolve({ filter: /^three$/ }, () => ({
          path: Bun.resolveSync("three", process.cwd() + "/../../packages/avatar"),
        }));
      },
    },
  ],
});
if (!lab.success) throw lab.logs;
const labJs = await lab.outputs[0].text();
await Bun.write(
  labDir + "fit-lab.html",
  (await Bun.file(labDir + "lab-template.html").text()).replace("CODE", () =>
    labJs.replaceAll("</script", "<\\/script"),
  ),
);
