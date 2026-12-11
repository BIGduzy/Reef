/* global __REEF_VERSION__ */

// Version of Reef, which the build of a release sets from REEF_VERSION. Reef run from its source
// says dev.
export const REEF_VERSION =
  typeof __REEF_VERSION__ === "string" ? __REEF_VERSION__ : "dev";
