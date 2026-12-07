import { expect } from "chai";
import { fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { ConfidentialUSD, MockUSDC } from "../types";
import { Signers, cannotDecrypt, decrypt, deployAll, encrypt, getSigners, toUnits } from "./helpers";

describe("ConfidentialUSD et MockUSDC", function () {
  let signers: Signers;
  let usdc: MockUSDC;
  let cusd: ConfidentialUSD;
  let cusdAddress: string;

  before(async function () {
    signers = await getSigners();
  });

  beforeEach(async function () {
    if (!fhevm.isMock) this.skip();
    ({ usdc, cusd, cusdAddress } = await deployAll());

    // alice a 1 000 USDC et en convertit 600 en cUSD
    await usdc.mint(signers.alice.address, toUnits(1000));
    await usdc.connect(signers.alice).approve(cusdAddress, toUnits(600));
    await cusd.connect(signers.alice).wrap(signers.alice.address, toUnits(600));
  });

  it("MockUSDC a 6 décimales et refuse un mint trop gros", async function () {
    expect(await usdc.decimals()).to.equal(6);
    await expect(usdc.mint(signers.bob.address, toUnits(1_000_001))).to.be.revertedWithCustomError(usdc, "MintTooBig");
  });

  it("cUSD a le bon nom, 6 décimales et USDC comme token sous-jacent", async function () {
    expect(await cusd.name()).to.equal("Confidential USD");
    expect(await cusd.symbol()).to.equal("cUSD");
    expect(await cusd.decimals()).to.equal(6);
    expect(await cusd.underlying()).to.equal(await usdc.getAddress());
  });

  it("wrap : les USDC partent et le solde cUSD chiffré augmente", async function () {
    expect(await usdc.balanceOf(signers.alice.address)).to.equal(toUnits(400));
    expect(await usdc.balanceOf(cusdAddress)).to.equal(toUnits(600));

    const balance = await cusd.confidentialBalanceOf(signers.alice.address);
    expect(await decrypt(balance, cusdAddress, signers.alice)).to.equal(toUnits(600));
    expect(await cannotDecrypt(balance, cusdAddress, signers.bob)).to.equal(true);
  });

  it("transfert confidentiel d'alice vers bob", async function () {
    const input = await encrypt(cusdAddress, signers.alice, toUnits(250));
    await cusd
      .connect(signers.alice)
      ["confidentialTransfer(address,bytes32,bytes)"](signers.bob.address, input.handles[0], input.inputProof);

    const aliceBalance = await cusd.confidentialBalanceOf(signers.alice.address);
    const bobBalance = await cusd.confidentialBalanceOf(signers.bob.address);
    expect(await decrypt(aliceBalance, cusdAddress, signers.alice)).to.equal(toUnits(350));
    expect(await decrypt(bobBalance, cusdAddress, signers.bob)).to.equal(toUnits(250));
  });

  it("unwrap puis finalizeUnwrap : alice récupère ses USDC", async function () {
    const input = await encrypt(cusdAddress, signers.alice, toUnits(100));
    const tx = await cusd
      .connect(signers.alice)
      [
        "unwrap(address,address,bytes32,bytes)"
      ](signers.alice.address, signers.alice.address, input.handles[0], input.inputProof);
    const receipt = await tx.wait();

    // l'id de la demande est dans l'event UnwrapRequested
    const event = receipt!.logs
      .map((log) => cusd.interface.parseLog(log))
      .find((parsed) => parsed?.name === "UnwrapRequested");
    const requestId = event!.args.unwrapRequestId as string;

    // déchiffrement public du montant (fait par Zama sur Sepolia, simulé ici)
    const clear = await fhevm.publicDecryptEuint(FhevmType.euint64, requestId);
    expect(clear).to.equal(toUnits(100));
    const result = await fhevm.publicDecrypt([requestId]);

    await cusd.finalizeUnwrap(requestId, clear, result.decryptionProof);
    expect(await usdc.balanceOf(signers.alice.address)).to.equal(toUnits(500));

    const balance = await cusd.confidentialBalanceOf(signers.alice.address);
    expect(await decrypt(balance, cusdAddress, signers.alice)).to.equal(toUnits(500));
  });
});
