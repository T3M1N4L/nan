import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [{
    name: "nan-offline",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const worker = new URL("sw.js", dir);
        const source = await readFile(worker, "utf8");
        const root = fileURLToPath(dir);
        const files = (await readdir(root, { recursive: true, withFileTypes: true }))
          .filter((entry) => entry.isFile())
          .map((entry) => relative(root, join(entry.parentPath, entry.name)))
          .filter((path) => path !== "sw.js")
          .sort();

        const hash = createHash("sha256").update(source);
        for (const file of files) {
          hash.update(file).update(await readFile(join(root, file)));
        }

        const urls = files.map((file) => file === "index.html"
          ? "/"
          : "/" + file.split(sep).map(encodeURIComponent).join("/"));
        await writeFile(worker, source
          .replace("__BUILD_VERSION__", hash.digest("hex").slice(0, 16))
          .replace('["__APP_FILES__"]', JSON.stringify(urls)));
      },
    },
  }],
});
