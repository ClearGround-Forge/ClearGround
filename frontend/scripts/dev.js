import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const port = 5173;

try {
  const response = await fetch(`http://localhost:${port}/@vite/client`, {
    signal: AbortSignal.timeout(1000),
  });

  if (response.ok) {
    console.log(`Development server is already running at http://localhost:${port}`);
    process.exit(0);
  }
} catch {
  // No Vite server is listening on the default port.
}

const viteCli = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const vite = spawn(process.execPath, [viteCli, "--strictPort", ...process.argv.slice(2)], {
  stdio: "inherit",
});

vite.on("error", (error) => {
  console.error(`Failed to start Vite: ${error.message}`);
  process.exitCode = 1;
});

vite.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exitCode = code ?? 1;
  }
});
