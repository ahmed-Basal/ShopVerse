const { spawnSync } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");

const checks = [
  {
    name: "Multi-Tenancy Model Check (wa)",
    args: ["check", "run", "multi-tenancy-architecture", "tenant-scope-check", "--", "--model", "architecture/tenancy-model.yaml"],
  },
  {
    name: "Tenant SQL Scope Check (wa)",
    args: ["check", "run", "multi-tenancy-architecture", "tenant-scope-check", "--", "--config", "architecture/tenancy-scope.yaml", "src"],
  },
  {
    name: "Modular Monolith Blueprint Check (wa)",
    args: ["check", "run", "modular-monolith-blueprint", "blueprint-check", "--", "architecture/blueprint.yaml"],
  },
  {
    name: "Clean Architecture Layer Rules Check (wa)",
    args: ["check", "run", "clean-architecture", "layer-rules", "--", "architecture/layer-rules.yaml"],
  },
];

let failed = 0;

for (const check of checks) {
  console.log(`\n▶ ${check.name}`);
  const result = spawnSync("wa", check.args, {
    cwd: root,
    stdio: "inherit",
    shell: true,
  });
  if (result.status !== 0) {
    failed += 1;
    console.error(`✖ FAILED: ${check.name} (exit ${result.status})`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} Well-Architected check(s) failed.`);
  process.exit(1);
}

console.log("\n✔ All 4 Well-Architected (Dr. Hazem Ali) architecture checks PASSED!");
