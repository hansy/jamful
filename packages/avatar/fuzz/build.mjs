/** Builds the fit lab into one page, `dist/fit-lab.html`, to open in a browser. */
const here = import.meta.dir;
const lab = await Bun.build({ entrypoints: [`${here}/lab.js`], format: "iife", minify: true });
if (!lab.success) throw lab.logs;
const js = (await lab.outputs[0].text()).replaceAll("</script", "<\\/script");
const page = `${here}/dist/fit-lab.html`;
await Bun.write(page, (await Bun.file(`${here}/lab.html`).text()).replace("CODE", () => js));
console.log(page);
