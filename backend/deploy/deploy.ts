import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

// Price feed Chainlink EUR/USD sur Sepolia (8 décimales)
const SEPOLIA_EUR_USD_FEED = "0x1a81afB8146aeFfCFc5E50e8479e826E7D55b910";
// 30 jours entre deux paies (modifiable ensuite avec setPayPeriod)
const PAY_PERIOD = 30 * 24 * 60 * 60;

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  // 1. l'oracle : le vrai Chainlink sur Sepolia, un faux en local
  let feedAddress = SEPOLIA_EUR_USD_FEED;
  if (hre.network.name !== "sepolia") {
    const mockFeed = await deploy("MockV3Aggregator", {
      from: deployer,
      args: [8, 108_000_000], // 1 € = 1,08 $
      log: true,
    });
    feedAddress = mockFeed.address;
  }

  // 2. le stablecoin public de test
  const usdc = await deploy("MockUSDC", { from: deployer, log: true });

  // 3. le token confidentiel cUSD, adossé aux USDC
  const cusd = await deploy("ConfidentialUSD", { from: deployer, args: [usdc.address], log: true });

  // 4. le contrat de paie
  const payroll = await deploy("ConfidentialPayroll", {
    from: deployer,
    args: [cusd.address, feedAddress, PAY_PERIOD],
    log: true,
  });

  console.log("\nAdresses à mettre dans frontend/.env.local :");
  console.log(`NEXT_PUBLIC_USDC_ADDRESS=${usdc.address}`);
  console.log(`NEXT_PUBLIC_CUSD_ADDRESS=${cusd.address}`);
  console.log(`NEXT_PUBLIC_PAYROLL_ADDRESS=${payroll.address}`);
};

export default func;
func.id = "deploy_confidential_payroll";
func.tags = ["ConfidentialPayroll"];
