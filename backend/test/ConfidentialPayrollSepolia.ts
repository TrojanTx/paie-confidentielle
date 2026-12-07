import { expect } from "chai";
import { deployments, ethers, fhevm } from "hardhat";

// Tests "en ligne" : ils lisent les contrats déjà déployés sur Sepolia.
// Lancement : npx hardhat test --network sepolia
describe("ConfidentialPayroll sur Sepolia", function () {
  before(async function () {
    // ces tests ne tournent que sur Sepolia, pas en local
    if (fhevm.isMock) this.skip();
  });

  it("le contrat est déployé et relié au vrai feed Chainlink EUR/USD", async function () {
    const deployment = await deployments.get("ConfidentialPayroll");
    const payroll = await ethers.getContractAt("ConfidentialPayroll", deployment.address);

    expect(await payroll.priceFeed()).to.equal("0x1a81afB8146aeFfCFc5E50e8479e826E7D55b910");

    // le cours EUR/USD doit être réaliste (entre 0,5 et 2 dollars)
    const [price] = await payroll.getEurUsdPrice();
    expect(price).to.be.greaterThan(50_000_000n);
    expect(price).to.be.lessThan(200_000_000n);
  });

  it("le token cUSD est bien relié aux USDC de test", async function () {
    const usdc = await deployments.get("MockUSDC");
    const cusd = await ethers.getContractAt("ConfidentialUSD", (await deployments.get("ConfidentialUSD")).address);
    expect(await cusd.underlying()).to.equal(usdc.address);
  });
});
