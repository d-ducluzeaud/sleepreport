const layers = ["app", "composition", "features", "domain", "shared"];
const slicedLayers = ["features", "domain"];
const sourceExtensions = [".ts", ".tsx", ".js", ".jsx", ".json"];
const extensionPattern = sourceExtensions.map((extension) => extension.slice(1)).join("|");
const platform = process.env.SLEEPREPORT_CRUISE_PLATFORM;
const platformSuffixes = { ios: ["ios", "native"], android: ["android", "native"], web: ["web"] };
const activeSuffixes = platformSuffixes[platform] ?? [];
const allSuffixes = ["ios", "android", "native", "web"];
const otherSuffixes = allSuffixes.filter((suffix) => !activeSuffixes.includes(suffix));
const nativeHealthPackages =
  "^node_modules/(?:@kingstinct/react-native-healthkit|react-native-health(?:-connect)?)(?:/|$)";

const testFile = String.raw`\.(?:test|spec)\.[jt]sx?$|/(?:__tests__|__mocks__)/`;
const applicationCode = { path: "^src/", pathNot: testFile };

export default {
  forbidden: [
    { name: "no-cycles", severity: "error", from: {}, to: { circular: true } },
    { name: "no-unresolved", severity: "error", from: {}, to: { couldNotResolve: true } },
    {
      name: "application-imports-use-declared-layers",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "^src/", pathNot: `^src/(?:${layers.join("|")})/` },
    },
    ...layers.slice(1).map((layer, index) => ({
      name: `no-upward-imports-from-${layer}`,
      severity: "error",
      from: { path: `^src/${layer}/` },
      to: { path: `^src/(?:${layers.slice(0, index + 1).join("|")})/` },
    })),
    ...slicedLayers.map((layer) => ({
      name: `no-cross-${layer}-imports`,
      severity: "error",
      from: { path: `^src/${layer}/([^/]+)/` },
      to: { path: `^src/${layer}/`, pathNot: `^src/${layer}/$1/` },
    })),
    ...slicedLayers.map((layer) => ({
      name: `use-${layer}-public-api`,
      severity: "error",
      from: { path: `^src/(?:${layers.slice(0, layers.indexOf(layer)).join("|")})/` },
      to: { path: `^src/${layer}/[^/]+/(?!index\\.[jt]sx?$)` },
    })),
    {
      name: "application-has-no-node-builtins",
      severity: "error",
      from: applicationCode,
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "domain-models-are-platform-independent",
      severity: "error",
      from: { path: "^src/(?:domain/|features/[^/]+/model/)", pathNot: testFile },
      to: {
        path: "^(?:node_modules/|src/(?:shared/(?!pure/)|features/[^/]+/(?!model/)))",
        reachable: true,
      },
    },
    {
      name: "pure-models-have-no-platform-variants",
      severity: "error",
      from: { path: "^src/(?:domain/|features/[^/]+/model/)", pathNot: testFile },
      to: {
        path: String.raw`^src/.*\.(?:${allSuffixes.join("|")})\.(?:${extensionPattern})$`,
        reachable: true,
      },
    },
    {
      name: "native-health-access-via-platform",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/shared/platform/" },
      to: { path: nativeHealthPackages },
    },
    {
      name: "application-has-no-harness-imports",
      severity: "error",
      from: applicationCode,
      to: { path: "^(?:scripts|test|fixtures)/" },
    },
    {
      name: "application-runtime-does-not-import-tests",
      severity: "error",
      from: applicationCode,
      to: { path: testFile },
    },
  ],
  options: {
    ...(platform && {
      exclude: {
        path: String.raw`^src/.*\.(?:${otherSuffixes.join("|")})\.(?:${extensionPattern})$`,
      },
    }),
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: [
        ...(platform === "web" ? ["browser"] : platform ? ["react-native"] : []),
        "import",
        "require",
        "default",
      ],
      extensions: sourceExtensions.flatMap((extension) => [
        ...activeSuffixes.map((suffix) => `.${suffix}${extension}`),
        extension,
      ]),
    },
  },
};
