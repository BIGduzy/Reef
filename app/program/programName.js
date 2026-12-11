/**
 * Name of the reef program file for a platform, such as reef-linux-x64 or reef-windows-x64.exe
 *
 * @param {string} platform Platform, as process.platform gives it
 * @param {string} arch Processor, as process.arch gives it
 * @returns {string}
 */
export function programName(platform, arch) {
  const os = platform === "win32" ? "windows" : platform;
  return `reef-${os}-${arch}${platform === "win32" ? ".exe" : ""}`;
}
