import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

/**
 * Whether Linux runs inside WSL, where the browser is a Windows program
 *
 * @param {Object} env Environment variables
 * @returns {boolean}
 */
export function isWsl(env = process.env) {
  if (env.WSL_DISTRO_NAME) return true;
  try {
    return /microsoft/i.test(readFileSync("/proc/version", "utf8"));
  } catch {
    return false;
  }
}

/**
 * Commands that open a page in the default browser, in the order to try them
 *
 * Inside WSL the page opens in the Windows browser, through wslview when it is installed and
 * otherwise through Windows' own start command.
 *
 * @param {string} url Address of the page
 * @param {Object} system
 * @param {string} system.platform Platform Reef runs on, as process.platform gives it
 * @param {boolean} system.isWsl Whether Linux runs inside WSL
 * @returns {{command: string, args: string[]}[]}
 */
export function browserCommands(url, { platform, isWsl }) {
  const windowsStart = (shell) => ({
    command: shell,
    args: ["/c", "start", url],
  });
  if (platform === "win32") return [windowsStart("cmd")];
  if (platform === "darwin") return [{ command: "open", args: [url] }];
  if (isWsl)
    return [{ command: "wslview", args: [url] }, windowsStart("cmd.exe")];
  return [{ command: "xdg-open", args: [url] }];
}

/**
 * Opens a page in the default browser, trying each command until one starts
 *
 * Reef keeps running whether the browser opens or not.
 *
 * @param {string} url Address of the page
 * @param {() => void} [onFail] Called when no command could open the page
 */
export function openBrowser(url, onFail = () => {}) {
  const wsl = process.platform === "linux" && isWsl();
  const tryCommand = ([next, ...rest]) => {
    if (!next) {
      onFail();
      return;
    }
    // Windows programs started from WSL complain about a Linux folder as their working folder.
    const cwd = wsl && existsSync("/mnt/c") ? "/mnt/c" : undefined;
    const child = spawn(next.command, next.args, {
      cwd,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", () => tryCommand(rest));
    child.unref();
  };
  tryCommand(browserCommands(url, { platform: process.platform, isWsl: wsl }));
}
