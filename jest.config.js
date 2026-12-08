const path = require("path");
const SuiteCloudJestConfiguration = require("@oracle/suitecloud-unit-testing/jest-configuration/SuiteCloudJestConfiguration");

const config = SuiteCloudJestConfiguration.build({
  projectFolder: "src",
  projectType: SuiteCloudJestConfiguration.ProjectType.ACP,
  rootDir: "."
});

/**
 * Jest 30 resolves moduleNameMapper targets relative to the test file, not the
 * project root, so the Oracle-generated "./node_modules/..." targets break.
 * Rewrite every relative target to an absolute path.
 */
config.moduleNameMapper = Object.fromEntries(
  Object.entries(config.moduleNameMapper).map(([pattern, target]) => [
    pattern,
    target.startsWith("./") ? path.resolve(__dirname, target) : target
  ])
);

module.exports = config;
