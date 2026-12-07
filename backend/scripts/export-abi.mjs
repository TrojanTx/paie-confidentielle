// Copie les ABI des contrats dans le front (frontend/lib/abi.ts)
// Lancement : npm run export-abi   (après un npm run compile)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const contracts = {
  PAYROLL_ABI: "ConfidentialPayroll.sol/ConfidentialPayroll.json",
  CUSD_ABI: "ConfidentialUSD.sol/ConfidentialUSD.json",
  USDC_ABI: "MockUSDC.sol/MockUSDC.json",
};

let output = "// Fichier généré par backend/scripts/export-abi.mjs, ne pas modifier à la main\n\n";
for (const [name, file] of Object.entries(contracts)) {
  const artifact = JSON.parse(fs.readFileSync(path.join(dirname, "../artifacts/contracts", file), "utf8"));
  output += `export const ${name} = ${JSON.stringify(artifact.abi, null, 2)} as const;\n\n`;
}

const target = path.join(dirname, "../../frontend/lib/abi.ts");
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, output);
console.log(`ABI écrites dans ${target}`);
