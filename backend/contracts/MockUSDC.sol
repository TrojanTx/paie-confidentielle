// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title Faux USDC pour le testnet
/// @notice Stablecoin ERC-20 public, 6 décimales comme le vrai USDC.
/// Tout le monde peut en créer avec mint (c'est un faucet de test).
contract MockUSDC is ERC20 {
    /// @notice 1 million d'USDC maximum par appel, pour éviter les bêtises
    uint256 public constant MAX_MINT = 1_000_000 * 10 ** 6;

    error MintTooBig();

    constructor() ERC20("Mock USDC", "USDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Crée des USDC de test pour n'importe quelle adresse
    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT) revert MintTooBig();
        _mint(to, amount);
    }
}
