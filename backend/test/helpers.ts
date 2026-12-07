import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { ConfidentialPayroll, ConfidentialUSD, MockUSDC, MockV3Aggregator } from "../types";

// 1 € = 1,08 $ (le feed Chainlink EUR/USD a 8 décimales)
export const PRICE = 108_000_000n;
export const PAY_PERIOD = 30 * 24 * 60 * 60; // 30 jours

// les montants ont 6 décimales : 3 000 € = 3 000 000 000
export const toUnits = (amount: number) => BigInt(amount) * 1_000_000n;

export type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  auditor: HardhatEthersSigner;
  others: HardhatEthersSigner[];
};

export async function getSigners(): Promise<Signers> {
  const [owner, alice, bob, auditor, ...others] = await ethers.getSigners();
  return { owner, alice, bob, auditor, others };
}

// déploie les 4 contrats du projet
export async function deployAll() {
  const usdc = (await ethers.deployContract("MockUSDC")) as unknown as MockUSDC;
  const cusd = (await ethers.deployContract("ConfidentialUSD", [
    await usdc.getAddress(),
  ])) as unknown as ConfidentialUSD;
  const feed = (await ethers.deployContract("MockV3Aggregator", [8, PRICE])) as unknown as MockV3Aggregator;
  const payroll = (await ethers.deployContract("ConfidentialPayroll", [
    await cusd.getAddress(),
    await feed.getAddress(),
    PAY_PERIOD,
  ])) as unknown as ConfidentialPayroll;

  return {
    usdc,
    cusd,
    feed,
    payroll,
    usdcAddress: await usdc.getAddress(),
    cusdAddress: await cusd.getAddress(),
    payrollAddress: await payroll.getAddress(),
  };
}

// chiffre un montant comme le ferait le front avec le SDK Zama
export async function encrypt(contractAddress: string, user: HardhatEthersSigner, amount: bigint) {
  return fhevm.createEncryptedInput(contractAddress, user.address).add64(amount).encrypt();
}

// déchiffre une valeur (seulement si "user" a le droit de la lire)
export async function decrypt(handle: string, contractAddress: string, user: HardhatEthersSigner) {
  return fhevm.userDecryptEuint(FhevmType.euint64, handle, contractAddress, user);
}

// vrai si "user" n'a PAS le droit de déchiffrer la valeur
export async function cannotDecrypt(handle: string, contractAddress: string, user: HardhatEthersSigner) {
  try {
    await decrypt(handle, contractAddress, user);
    return false;
  } catch {
    return true;
  }
}

// l'employeur crée des USDC et les dépose en cUSD dans la trésorerie du contrat de paie
export async function fundTreasury(
  usdc: MockUSDC,
  cusd: ConfidentialUSD,
  payrollAddress: string,
  owner: HardhatEthersSigner,
  amount: bigint,
) {
  await usdc.connect(owner).mint(owner.address, amount);
  await usdc.connect(owner).approve(await cusd.getAddress(), amount);
  await cusd.connect(owner).wrap(payrollAddress, amount);
}
