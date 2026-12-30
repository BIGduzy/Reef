/**
 * File name of a program on a platform, which ends in .exe on Windows
 *
 * @param {string} name Name of the program
 * @param {string} platform Platform, as process.platform gives it
 * @returns {string}
 */
export function programFile(name, platform) {
  return platform === "win32" ? `${name}.exe` : name;
}

/**
 * Name of a platform and its processor, such as linux-x64 or windows-x64
 *
 * @param {string} platform Platform, as process.platform gives it
 * @param {string} arch Processor, as process.arch gives it
 * @returns {string}
 */
export function platformName(platform, arch) {
  return `${platform === "win32" ? "windows" : platform}-${arch}`;
}

/**
 * Name of the reef program file for a platform, such as reef-linux-x64 or reef-windows-x64.exe
 *
 * @param {string} platform Platform, as process.platform gives it
 * @param {string} arch Processor, as process.arch gives it
 * @returns {string}
 */
export function programName(platform, arch) {
  return programFile(`reef-${platformName(platform, arch)}`, platform);
}
