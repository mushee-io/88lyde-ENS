// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

library Namehash {
    // Callers must normalize and validate labels before hashing.
    function labelhash(string memory label) internal pure returns (bytes32) {
        return keccak256(bytes(label));
    }

    function child(bytes32 parent, bytes32 label) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(parent, label));
    }

    function veryRoot() internal pure returns (bytes32) {
        return child(bytes32(0), labelhash("very"));
    }
}
