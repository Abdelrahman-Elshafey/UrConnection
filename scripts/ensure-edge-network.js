/**
 * Run by `npm run prod:up` before compose: creates the Docker network "edge-urconnections" if
 * it doesn't exist yet.
 *
 * compose.prod.yml declares it `external: true` because on the server it belongs to nobody's
 * stack: it is created once by hand and shared only by the server's edge and our gateway
 * (docs/SERVER_SETUP.md). Compose never creates an external network, so on your computer this
 * script does it once. A Node script rather than a shell one-liner so it works the same in
 * Windows cmd (where npm runs scripts) and in sh.
 */
import { execFileSync } from "node:child_process";

const NETWORK = "edge-urconnections";

try {
  execFileSync("docker", ["network", "inspect", NETWORK], { stdio: "ignore" });
} catch {
  execFileSync("docker", ["network", "create", NETWORK], { stdio: "inherit" });
  console.log(`Created the Docker network ${NETWORK}.`);
}
