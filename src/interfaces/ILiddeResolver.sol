// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ILiddeResolver {
    function addr(bytes32 node) external view returns (address);
    function setAddr(bytes32 node, address value) external;
}
