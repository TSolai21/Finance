const fs = require("fs"),
  esbuild = require("esbuild"),
  postcss = require("postcss");
async function build() {
  const mock = process.cwd() + "/demo/mock.jsx";
  const result = await esbuild.build({
    entryPoints: ["demo/index.jsx"],
    bundle: true,
    write: false,
    outdir: "dist",
    alias: {
      "next/link": mock,
      "next/navigation": mock,
      "@/lib/supabase": mock,
    },
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    jsx: "automatic",
  });
  const script = result.outputFiles.find((x) => x.path.endsWith(".js")).text;
  const css = [
    "index",
    "app/workspace",
    "app/interactions",
    "app/steps",
    "app/theme",
    "app/loaders",
    "app/overview",
    "app/experience",
    "app/finish",
  ]
    .map((f) => fs.readFileSync("src/" + f + ".css", "utf8"))
    .join("\n");
  let styles = (
    await postcss([
      require("@tailwindcss/postcss")({ optimize: true }),
    ]).process(css, { from: "src/index.css" })
  ).css;
  styles = styles.replaceAll(
    "/Geist-Variable.woff2",
    "data:font/woff2;base64," +
      fs.readFileSync("public/Geist-Variable.woff2", "base64"),
  );
  fs.writeFileSync(
    process.argv[2] || "RAM-Finance-V2.1.2.html",
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\';img-src data: blob:;font-src data:;form-action \'none\'"><title>RAM Finance · V2.1 Preview</title><style>' +
      styles +
      '.ramBrand:after{content:"DEMO";font-size:9px;letter-spacing:.08em;padding:3px 5px;color:var(--tone21);background:var(--soft21);border-radius:6px}@media(max-width:700px){.ramBrand:after{display:none}.sync21:after{content:"· Demo";color:var(--tone21)}}</style><body><div id="root"></div><script>' +
      script.replace(/<\/script/gi, "<\\/script") +
      "</script></body></html>",
  );
}
build();
