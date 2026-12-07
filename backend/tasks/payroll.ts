import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

// Tâches pour tester le projet en ligne de commande, sur Sepolia ou en local.
// Exemples :
//   npx hardhat --network sepolia task:addresses
//   npx hardhat --network sepolia task:price
//   npx hardhat --network sepolia task:fund --amount 10000
//   npx hardhat --network sepolia task:add-employee --employee 0x... --salary 3000
//   npx hardhat --network sepolia task:run-payroll
//   npx hardhat --network sepolia task:my-salary --account 1

// 6 décimales : 3000 -> 3 000 000 000
const toUnits = (amount: string) => BigInt(Math.round(Number(amount) * 1_000_000));
const fromUnits = (amount: bigint) => (Number(amount) / 1_000_000).toFixed(2);

async function getContracts(hre: HardhatRuntimeEnvironment) {
  const { ethers, deployments } = hre;
  const usdc = await deployments.get("MockUSDC");
  const cusd = await deployments.get("ConfidentialUSD");
  const payroll = await deployments.get("ConfidentialPayroll");
  return {
    usdcAddress: usdc.address,
    cusdAddress: cusd.address,
    payrollAddress: payroll.address,
    usdc: await ethers.getContractAt("MockUSDC", usdc.address),
    cusd: await ethers.getContractAt("ConfidentialUSD", cusd.address),
    payroll: await ethers.getContractAt("ConfidentialPayroll", payroll.address),
  };
}

task("task:addresses", "Affiche les adresses des contrats déployés").setAction(async (_args, hre) => {
  const { usdcAddress, cusdAddress, payrollAddress } = await getContracts(hre);
  console.log(`MockUSDC            : ${usdcAddress}`);
  console.log(`ConfidentialUSD     : ${cusdAddress}`);
  console.log(`ConfidentialPayroll : ${payrollAddress}`);
});

task("task:price", "Affiche le cours EUR/USD lu par le contrat de paie").setAction(async (_args, hre) => {
  const { payroll } = await getContracts(hre);
  const [price, updatedAt] = await payroll.getEurUsdPrice();
  console.log(`1 EUR = ${Number(price) / 1e8} USD`);
  console.log(`Mis à jour le ${new Date(Number(updatedAt) * 1000).toLocaleString("fr-FR")}`);
});

task("task:fund", "Crée des USDC de test et les dépose en cUSD dans la trésorerie de la paie")
  .addParam("amount", "Montant en dollars, ex : 10000")
  .setAction(async ({ amount }, hre) => {
    const { usdc, cusd, cusdAddress, payrollAddress } = await getContracts(hre);
    const value = toUnits(amount);

    console.log("1/3 mint des USDC...");
    await (await usdc.mint((await hre.ethers.getSigners())[0].address, value)).wait();
    console.log("2/3 approve...");
    await (await usdc.approve(cusdAddress, value)).wait();
    console.log("3/3 wrap vers la trésorerie...");
    await (await cusd.wrap(payrollAddress, value)).wait();
    console.log(`${amount} cUSD déposés dans la trésorerie`);
  });

task("task:add-employee", "Ajoute un employé avec son salaire mensuel en euros (chiffré)")
  .addParam("employee", "Adresse de l'employé")
  .addParam("salary", "Salaire mensuel en euros, ex : 3000")
  .setAction(async ({ employee, salary }, hre) => {
    await hre.fhevm.initializeCLIApi();
    const { payroll, payrollAddress } = await getContracts(hre);
    const [owner] = await hre.ethers.getSigners();

    const input = await hre.fhevm.createEncryptedInput(payrollAddress, owner.address).add64(toUnits(salary)).encrypt();
    const tx = await payroll.addEmployee(employee, input.handles[0], input.inputProof);
    console.log(`tx : ${tx.hash}`);
    await tx.wait();
    console.log(`${employee} ajouté`);
  });

task("task:run-payroll", "Lance la paie").setAction(async (_args, hre) => {
  const { payroll } = await getContracts(hre);
  const tx = await payroll.runPayroll();
  console.log(`tx : ${tx.hash}`);
  await tx.wait();
  console.log(`Paie n°${await payroll.payrollCount()} faite`);
});

task("task:my-salary", "Déchiffre le salaire, le dernier paiement et le solde cUSD d'un compte")
  .addOptionalParam("account", "Numéro du compte (0 = le premier)", "0")
  .setAction(async ({ account }, hre) => {
    await hre.fhevm.initializeCLIApi();
    const { payroll, payrollAddress, cusd, cusdAddress } = await getContracts(hre);
    const signer = (await hre.ethers.getSigners())[Number(account)];

    const salary = await payroll.getSalary(signer.address);
    const [lastPayment] = await payroll.getLastPayment(signer.address);
    const balance = await cusd.confidentialBalanceOf(signer.address);
    const zero = hre.ethers.ZeroHash;

    console.log(`Compte : ${signer.address}`);
    if (salary !== zero) {
      const clear = await hre.fhevm.userDecryptEuint(FhevmType.euint64, salary, payrollAddress, signer);
      console.log(`Salaire        : ${fromUnits(clear)} EUR`);
    }
    if (lastPayment !== zero) {
      const clear = await hre.fhevm.userDecryptEuint(FhevmType.euint64, lastPayment, payrollAddress, signer);
      console.log(`Dernière paie  : ${fromUnits(clear)} cUSD`);
    }
    if (balance !== zero) {
      const clear = await hre.fhevm.userDecryptEuint(FhevmType.euint64, balance, cusdAddress, signer);
      console.log(`Solde cUSD     : ${fromUnits(clear)} cUSD`);
    }
  });
