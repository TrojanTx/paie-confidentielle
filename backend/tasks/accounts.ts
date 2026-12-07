import { task } from "hardhat/config";

// Affiche les adresses des comptes (utile pour savoir quel compte déploie sur Sepolia)
task("accounts", "Affiche les adresses des comptes", async (_taskArgs, hre) => {
  const accounts = await hre.ethers.getSigners();

  for (const account of accounts) {
    console.log(account.address);
  }
});
