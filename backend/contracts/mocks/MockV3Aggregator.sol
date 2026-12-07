// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";

/// @title Faux price feed Chainlink, seulement pour les tests en local
/// @notice On choisit nous-mêmes le prix et la date de mise à jour
contract MockV3Aggregator is AggregatorV3Interface {
    uint8 public immutable decimals;

    int256 public latestAnswer;
    uint256 public latestTimestamp;
    uint80 public latestRound;

    constructor(uint8 _decimals, int256 _initialAnswer) {
        decimals = _decimals;
        updateAnswer(_initialAnswer);
    }

    /// @notice Change le prix (et met la date de mise à jour à maintenant)
    function updateAnswer(int256 _answer) public {
        latestAnswer = _answer;
        latestTimestamp = block.timestamp;
        ++latestRound;
    }

    /// @notice Change seulement la date de mise à jour (pour tester un prix trop vieux)
    function setUpdatedAt(uint256 _timestamp) external {
        latestTimestamp = _timestamp;
    }

    function description() external pure returns (string memory) {
        return "Mock EUR / USD";
    }

    function version() external pure returns (uint256) {
        return 4;
    }

    function getRoundData(uint80) external view returns (uint80, int256, uint256, uint256, uint80) {
        return (latestRound, latestAnswer, latestTimestamp, latestTimestamp, latestRound);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (latestRound, latestAnswer, latestTimestamp, latestTimestamp, latestRound);
    }
}
